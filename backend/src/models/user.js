import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import validator from "validator";
import { createHash, randomBytes } from "node:crypto";

import { NotAuthError } from "../util/errors.js";

import Post from "./post.js";
import Comment, { makeDeletedCommentBody } from "./comment.js";
import CommentLike from "./commentLike.js";
import Notification from "./notification.js";
import Follow from "./follow.js";
import Session from "./session.js";

const VERIFICATION_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const VERIFICATION_RESEND_COOLDOWN_MS = 15 * 60 * 1000;

function hashVerificationToken(token) {
  // The emailed bearer token is never stored; only its SHA-256 digest is.
  return createHash("sha256").update(token).digest("hex");
}

function makeVerificationToken() {
  // 32 random bytes are unguessable; base64url makes the token URL-safe.
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashVerificationToken(token) };
}

// CHANGED: letters and spaces only; supports accented letters.
const PROFILE_TERM_PATTERN =
  /^[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?: [\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*$/u;

// ADDED: Reusable configuration avoids duplicating validation.
function createProfileStringArray({
  maximumItems = 10,
  maximumLength = 30,
} = {}) {
  return {
    type: [
      {
        type: String,
        trim: true,
        maxlength: [
          maximumLength,
          `Each value cannot exceed ${maximumLength} characters.`,
        ],
        match: [
          PROFILE_TERM_PATTERN,
          "Each hobby or topic must contain only letters, numbers, and spaces.",
        ],
        set(value) {
          return typeof value === "string"
            ? value.trim().replace(/\s+/g, " ")
            : value;
        },
      },
    ],
    default: [],
    validate: [
      {
        // ADDED: Prevent very large arrays.
        validator(values) {
          return values.length <= maximumItems;
        },
        message: `You cannot add more than ${maximumItems} values.`,
      },
      {
        // ADDED: Prevent duplicates while ignoring capitalization.
        validator(values) {
          const normalizedValues = values.map((value) => {
            return value.toLocaleLowerCase();
          });

          // Set removes duplicates; equal sizes mean no values repeated after
          // case normalization (for example, "3D" and "3d").
          return new Set(normalizedValues).size === normalizedValues.length;
        },
        message: "Duplicate values are not allowed.",
      },
    ],
  };
}

const avatarSchema = new mongoose.Schema(
  {
    publicId: {
      type: String,
      required: true,
    },
    url: {
      type: String,
      required: true,
    },
  },
  {
    _id: false, // The avatar doesn't need its own MongoDB ObjectId
  },
);

const userSettingsSchema = new mongoose.Schema(
  {
    theme: {
      type: String,
      enum: ["light", "dark"],
      default: "light",
    },
    emailNotifications: {
      type: Boolean,
      default: false,
    },
    profileVisibility: {
      type: String,
      enum: ["public", "private"],
      default: "private",
    },
    avatarColor: {
      type: String,
      enum: [
        "black",
        "pink",
        "light-blue",
        "dark-blue",
        "yellow",
        "purple",
        "green",
        "orange",
      ],
      default: "black",
    },
  },
  {
    _id: false,
  },
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      minlength: [2, "Name must be at least 2 characters long."],
      trim: true,
      default: null,
      match: [
        /^\p{L}[\p{L}\p{M}]*(?: \p{L}[\p{L}\p{M}]*)*$/u,
        "Name must contain only letters and spaces.",
      ],
    },
    username: {
      type: String,
      required: [true, "Username is required."],
      minlength: [3, "Username must be at least 3 characters."],
      maxlength: [20, "Username cannot exceed 20 characters."],
      unique: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      validate: {
        validator: function (value) {
          return validator.isEmail(value);
        },
        message: "Please enter a valid email address.",
      },
    },
    // Only signup opts new users into verification. Existing users have no
    // verification state yet; their policy can be migrated separately.
    emailVerificationRequired: { type: Boolean, default: false },
    emailVerifiedAt: { type: Date, default: null },
    verificationTokenHash: { type: String, select: false },
    verificationTokenExpiresAt: { type: Date, select: false },
    verificationSentAt: { type: Date, select: false },
    // Keep the current login address until the new address proves ownership.
    pendingEmail: {
      type: String,
      trim: true,
      lowercase: true,
      validate: {
        validator: (value) => validator.isEmail(value),
        message: "Please enter a valid email address.",
      },
    },
    emailChangeTokenHash: { type: String, select: false },
    emailChangeTokenExpiresAt: { type: Date, select: false },
    emailChangeSentAt: { type: Date, select: false },
    password: {
      type: String,
      required: [true, "Password is required."],
      minlength: [6, "Password must be at least 6 characters."],
      validate: {
        validator: function (value) {
          return !validator.matches(value, /password/gi);
        },
        message: 'Password cannot contain the word "password".',
      },
    },
    avatar: {
      type: avatarSchema,
      default: null,
    },
    birthdate: {
      type: Date,
      trim: true,
    },
    bio: {
      type: String,
      default: null,
    },
    hobbies: createProfileStringArray({
      maximumItems: 10,
      maximumLength: 30,
    }),
    favouriteTopics: createProfileStringArray({
      maximumItems: 10,
      maximumLength: 30,
    }),
    settings: {
      type: userSettingsSchema,
      default: () => ({}),
    },
    publicId: {
      type: mongoose.Schema.Types.ObjectId,
      default: () => new mongoose.Types.ObjectId(),
      required: true,
      unique: true,
      immutable: true,
    },
  },
  {
    timestamps: true,
  },
);

// A getter virtual calculates age when read; age is not stored in MongoDB.
userSchema.virtual("age").get(function () {
  if (!this.birthdate) return null;

  const today = new Date();
  let age = today.getFullYear() - this.birthdate.getFullYear();

  const birthdayHasPassed =
    today.getMonth() > this.birthdate.getMonth() ||
    (today.getMonth() === this.birthdate.getMonth() &&
      today.getDate() >= this.birthdate.getDate());

  if (!birthdayHasPassed) age--;

  return age;
});

// Virtual populate counts accepted Follow documents without an ID array on User.
userSchema.virtual("followingCount", {
  ref: "Follow",

  // Match this user's ID...
  localField: "_id",

  // ...against the follower field in Follow documents.
  foreignField: "follower",

  // Return a number instead of the documents.
  count: true,

  // OPTIONAL: Don't count pending follow requests.
  match: {
    status: "accepted",
  },
});

userSchema.methods.generateAccessToken = function (sessionId) {
  const user = this;

  // Generate access token
  const token = jwt.sign(
    { _id: user._id.toString(), sid: sessionId.toString() },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: "15m" },
  );

  return token;
};

userSchema.methods.isEmailVerified = function () {
  // Legacy accounts stay usable until the one-time backfill marks them verified.
  return !this.emailVerificationRequired || Boolean(this.emailVerifiedAt);
};

userSchema.methods.prepareEmailVerification = function () {
  const { token, hash } = makeVerificationToken();
  this.emailVerificationRequired = true;
  this.emailVerifiedAt = null;
  this.verificationTokenHash = hash;
  this.verificationTokenExpiresAt = new Date(Date.now() + VERIFICATION_LIFETIME_MS);
  this.verificationSentAt = new Date();
  // Return the raw token only to the caller that sends the email.
  return token;
};

userSchema.statics.verifyEmailToken = function (token) {
  const now = new Date();
  // findOneAndUpdate is atomic: exactly one request can consume this token.
  // $gt rejects expired tokens. $set records the confirmation time, while
  // $unset removes the hash/expiry so the same link cannot work twice.
  return this.findOneAndUpdate(
    {
      emailVerificationRequired: true,
      emailVerifiedAt: null,
      verificationTokenHash: hashVerificationToken(token),
      verificationTokenExpiresAt: { $gt: now },
    },
    {
      $set: { emailVerifiedAt: now },
      $unset: { verificationTokenHash: "", verificationTokenExpiresAt: "" },
    },
    { returnDocument: "after" },
  );
};

userSchema.statics.issueEmailVerificationAgain = async function (email) {
  const now = new Date();
  const { token, hash } = makeVerificationToken();
  // The cooldown is enforced by MongoDB, even if requests hit two servers.
  // $or permits a first resend when the timestamp is missing; $lt requires
  // any previous send to be older than the cooldown.
  const user = await this.findOneAndUpdate(
    {
      email,
      emailVerificationRequired: true,
      emailVerifiedAt: null,
      $or: [
        { verificationSentAt: { $exists: false } },
        { verificationSentAt: { $lt: new Date(now - VERIFICATION_RESEND_COOLDOWN_MS) } },
      ],
    },
    {
      $set: {
        verificationTokenHash: hash,
        verificationTokenExpiresAt: new Date(now.getTime() + VERIFICATION_LIFETIME_MS),
        verificationSentAt: now,
      },
    },
    { returnDocument: "after" },
  );

  return user ? { user, token } : null;
};

userSchema.statics.beginEmailChange = async function (userId, email) {
  const now = new Date();
  const { token, hash } = makeVerificationToken();

  // A conditional database update reserves the cooldown atomically, even if
  // two requests arrive together. A later request rotates the old link.
  const user = await this.findOneAndUpdate(
    {
      _id: userId,
      $or: [
        { emailChangeSentAt: { $exists: false } },
        {
          emailChangeSentAt: {
            $lt: new Date(now.getTime() - VERIFICATION_RESEND_COOLDOWN_MS),
          },
        },
      ],
    },
    {
      $set: {
        pendingEmail: email,
        emailChangeTokenHash: hash,
        emailChangeTokenExpiresAt: new Date(now.getTime() + VERIFICATION_LIFETIME_MS),
        emailChangeSentAt: now,
      },
    },
    { returnDocument: "after", runValidators: true },
  );

  return user ? { user, token } : null;
};

userSchema.statics.confirmEmailChangeToken = async function (token) {
  const now = new Date();
  const hash = hashVerificationToken(token);
  const tokenFilter = {
    emailChangeTokenHash: hash,
    emailChangeTokenExpiresAt: { $gt: now },
  };
  const pending = await this.findOne(tokenFilter).select("pendingEmail");
  if (!pending?.pendingEmail) return null;

  // The first read supplies the pending address. The second query still
  // matches the unexpired token, so only one confirmation can consume it.
  // MongoDB's unique email index rejects an address claimed in the meantime.
  return this.findOneAndUpdate(
    { _id: pending._id, pendingEmail: pending.pendingEmail, ...tokenFilter },
    {
      $set: {
        email: pending.pendingEmail,
        emailVerificationRequired: true,
        emailVerifiedAt: now,
      },
      $unset: {
        pendingEmail: "",
        emailChangeTokenHash: "",
        emailChangeTokenExpiresAt: "",
        emailChangeSentAt: "",
      },
    },
    { returnDocument: "after", runValidators: true },
  );
};

userSchema.methods.getProfileData = function () {
  const { bio, name, hobbies, favouriteTopics } = this;

  return { bio, name, hobbies, favouriteTopics };
};

userSchema.methods.getGlobalData = function () {
  const { publicId, username, avatar, settings } = this;
  const { avatarColor } = settings;

  // CHANGED: Public routes use a stable ID while the username remains display data.
  return { publicId, username, avatar, avatarColor };
};

userSchema.methods.getPosts = async function ({ page = 1, limit = 10 }) {
  // Use the same author filter for the page of posts and its total count.
  const filter = {
    author: this._id,
    // $ne includes older published posts that have no status field yet.
    status: { $ne: "draft" },
  };

  // These reads are independent, so run them together instead of sequentially.
  const [posts, totalPosts] = await Promise.all([
    Post.find(filter)
      // Cloudinary management IDs belong only in the private draft API.
      .select("-images")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),

    Post.countDocuments(filter),
  ]);

  return { posts, totalPosts };
};

userSchema.methods.getPrivacySettings = async function () {
  const { emailNotifications, profileVisibility } = this.settings;

  return { emailNotifications, profileVisibility };
};

userSchema.methods.getProfileSettings = async function () {
  const settings = { ...this.getProfileData(), ...this.getGlobalData() };
  settings.email = this.email;
  settings.pendingEmail = this.pendingEmail ?? null;

  return settings;
};

userSchema.methods.getSecuritySettings = async function () {
  const settings = {};
  settings.sessions = await Session.find({ user: this._id })
    .select("_id userAgent createdAt expiresAt")
    .sort({ createdAt: -1, _id: -1 });

  return settings;
};

userSchema.methods.updateSettings = async function (updates, settingsType) {
  if (settingsType === "privacy") {
    if (Object.hasOwn(updates, "profileVisibility")) {
      this.settings.profileVisibility = updates.profileVisibility;
    }

    if (Object.hasOwn(updates, "emailNotifications")) {
      this.settings.emailNotifications = updates.emailNotifications;
    }

    // Mongoose determines whether either assignment actually changed the value.
    const changed =
      this.isModified("settings.profileVisibility") ||
      this.isModified("settings.emailNotifications");

    // Avoid an unnecessary database write when the values are unchanged.
    if (changed) {
      await this.save();
    }

    return {
      changed,
      settings: await this.getPrivacySettings(),
    };
  }

  if (settingsType === "profile") {
    if (Object.hasOwn(updates, "avatarColor")) {
      this.settings.avatarColor = updates.avatarColor;
    }

    if (Object.hasOwn(updates, "name") && updates.name.length >= 2) {
      this.name = updates.name;
    }

    if (Object.hasOwn(updates, "username")) {
      this.username = updates.username;
    }

    if (Object.hasOwn(updates, "hobbies")) {
      this.hobbies = updates.hobbies;
    }

    if (Object.hasOwn(updates, "favouriteTopics")) {
      this.favouriteTopics = updates.favouriteTopics;
    }

    if (Object.hasOwn(updates, "bio")) {
      this.bio = updates.bio;
    }
    // Mongoose determines whether either assignment actually changed the value.
    const changed =
      this.isModified("name") ||
      this.isModified("username") ||
      this.isModified("hobbies") ||
      this.isModified("favouriteTopics") ||
      this.isModified("bio") ||
      this.isModified("settings.avatarColor");

    // Avoid an unnecessary database write when the values are unchanged.
    if (changed) {
      await this.save();
    }

    return {
      changed,
      settings: await this.getProfileSettings(),
    };
  }
};

userSchema.methods.reauthenticateUser = async function (password) {
  const isMatch = await bcrypt.compare(password, this.password);

  if (!isMatch) {
    return false;
  }

  return true;
};

userSchema.methods.deleteAccount = async function () {
  const userId = this._id;
  let postImagePublicIds = [];
  const deletedBody = makeDeletedCommentBody();

  // Keep every MongoDB change together. Cloudinary cleanup happens in the route
  // after this transaction commits because it cannot join a DB transaction.
  // dbSession is MongoDB's transaction handle, not an authentication Session.
  // Pass it to every query so all database changes commit or roll back together.
  await mongoose.connection.transaction(async (dbSession) => {
    // distinct(field, filter) returns matching field values as an array, not
    // whole documents. Here we collect IDs needed to find related records.
    const postIds = await Post.distinct("_id", { author: userId }).session(
      dbSession,
    );
    // Collect the Cloudinary IDs before the post documents are removed.
    // Return them only after the transaction commits; Cloudinary cannot roll back.
    postImagePublicIds = await Post.distinct("images.publicId", {
      author: userId,
    }).session(dbSession);
    
    // $in matches any ID in postIds; $nin excludes those IDs so comments on
    // other people's posts can be preserved as deleted-comment placeholders.
    const postCommentIds = await Comment.distinct("_id", {
      post: { $in: postIds },
    }).session(dbSession);
    const ownCommentIds = await Comment.distinct("_id", {
      author: userId,
      post: { $nin: postIds },
    }).session(dbSession);
    const affectedCommentIds = [...postCommentIds, ...ownCommentIds];
    // $or matches follows where this user is either the follower or followed.
    const followIds = await Follow.distinct("_id", {
      $or: [{ follower: userId }, { followed: userId }],
    }).session(dbSession);

    // Remove likes and notifications connected to this user or affected
    // content before removing the comments, posts, and follows they reference.
    // $or matches any listed condition; $in matches any collected ID.
    await CommentLike.deleteMany(
      {
        $or: [
          { user: userId },
          { comment: { $in: affectedCommentIds } },
        ],
      },
      { session: dbSession },
    );
    await Notification.deleteMany(
      {
        $or: [
          { recipient: userId },
          { actor: userId },
          { post: { $in: postIds } },
          { comment: { $in: affectedCommentIds } },
          { follow: { $in: followIds } },
        ],
      },
      { session: dbSession },
    );
    await Follow.deleteMany(
      { $or: [{ follower: userId }, { followed: userId }] },
      { session: dbSession },
    );

    // Delete comments with the user's posts, but only redact their comments on
    // other posts so replies written by other users keep their parent IDs.
    await Comment.deleteMany({ post: { $in: postIds } }, { session: dbSession });
    await Comment.updateMany(
      { author: userId },
      {
        $set: {
          author: null,
          body: deletedBody,
          previewText: "",
          deletedAt: new Date(),
        },
      },
      { session: dbSession },
    );
    // Keep other people's comments, but turn mentions of this public ID into
    // non-linking text before removing the account they would point to.
    await Comment.redactMentionsOfDeletedUser({
      publicId: this.publicId,
      dbSession,
    });
    await Post.deleteMany({ author: userId }, { session: dbSession });
    // These are login/refresh sessions; deleting them logs out every device.
    await Session.deleteMany({ user: userId }, { session: dbSession });

    const result = await this.constructor.deleteOne(
      { _id: userId },
      { session: dbSession },
    );
    // Throwing aborts the transaction if the account was not actually removed.
    if (result.deletedCount !== 1) {
      throw new Error("Account could not be deleted.");
    }
  });

  return postImagePublicIds.filter(Boolean);
};

// Static method to find user by email and password
userSchema.statics.findByCredentials = async function (email, password) {
  const user = await this.findOne({ email });

  if (!user) {
    throw new NotAuthError("Invalid email or password.");
  }

  const isMatch = await bcrypt.compare(password, user.password);

  if (!isMatch) {
    throw new NotAuthError("Invalid email or password.");
  }

  return user;
};

userSchema.statics.findProfile = async function (profilePublicId) {
  // publicId is the public lookup key; select limits the fields loaded, and
  // populate calculates the accepted-follow count virtual defined above.
  const user = await this.findOne({ publicId: profilePublicId })
    .select(
      "publicId username name bio avatar hobbies favouriteTopics settings.avatarColor settings.profileVisibility",
    )
    .populate(["followingCount"]);

  // A missing profile is not an authentication failure; let the route send 404.
  if (!user) return null;

  const posts = await user.getPosts({ page: 1, limit: 10 });

  const { username, name, bio, avatar, hobbies, favouriteTopics, settings } =
    user;

  const userObject = {
    _id: user._id,
    publicId: user.publicId,
    username,
    hobbies,
    favouriteTopics,
    name,
    bio,
    avatar,
    profileVisibility: settings.profileVisibility,
    avatarColor: settings.avatarColor,
    followingCount: user.followingCount ?? 0,
    unreadNotifications: user.unreadNotifications,
    ...posts,
  };

  return userObject;
};

userSchema.statics.searchProfiles = async function (term, cursor) {
  const pageSize = 8;
  // Escape typed text before building regexes; username and each name word
  // must start with the search term. Never return email or internal Mongo IDs.
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = await this.find({
    // $gt starts strictly after the cursor in the same username sort order.
    ...(cursor !== undefined ? { username: { $gt: cursor } } : {}),
    $or: [
      { username: { $regex: "^" + escaped, $options: "i" } },
      { name: { $regex: "(?:^| )" + escaped, $options: "i" } },
    ],
  })
    .select("-_id publicId username name avatar settings.avatarColor")
    .sort({ username: 1 })
    .limit(pageSize + 1)
    .lean();

  // The extra match confirms there is another page without a separate count.
  // Only send the page itself, with the public avatar color flattened.
  const users = matches.slice(0, pageSize).map(({ settings, ...user }) => ({
    ...user,
    avatarColor: settings?.avatarColor ?? "black",
  }));
  return {
    users,
    nextCursor: matches.length > pageSize ? users.at(-1).username : null,
  };
};

userSchema.statics.getAt = async function ({ at, viewerId, limit = 5 }) {
  // Escape user input before using it in a prefix regex; otherwise characters
  // such as "." would act as regex operators instead of literal username text.
  const escaped = at.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const followsCollection = mongoose.model("Follow").collection.name;

  return this.aggregate([
    // $match filters candidates; $ne excludes the viewer, and $regex matches
    // usernames starting with the typed text ($options: "i" ignores case).
    {
      $match: {
        _id: { $ne: viewerId },
        ...(escaped && {
          username: { $regex: `^${escaped}`, $options: "i" },
        }),
      },
    },
    // $lookup joins accepted follows in each direction into temporary arrays.
    {
      $lookup: {
        from: followsCollection,
        localField: "_id",
        foreignField: "follower",
        pipeline: [{ $match: { followed: viewerId, status: "accepted" } }],
        as: "followsMe",
      },
    },
    {
      $lookup: {
        from: followsCollection,
        localField: "_id",
        foreignField: "followed",
        pipeline: [{ $match: { follower: viewerId, status: "accepted" } }],
        as: "iFollow",
      },
    },
    // Here $set is an aggregation stage adding a computed ranking field.
    // $switch gives followers priority, then followed users, then public users.
    {
      $set: {
        priority: {
          $switch: {
            branches: [
              { case: { $gt: [{ $size: "$followsMe" }, 0] }, then: 0 },
              { case: { $gt: [{ $size: "$iFollow" }, 0] }, then: 1 },
              {
                case: { $eq: ["$settings.profileVisibility", "public"] },
                then: 2,
              },
            ],
            default: 3,
          },
        },
      },
    },
    // Sort by rank, then name; _id breaks ties consistently before limiting.
    { $sort: { priority: 1, username: 1, _id: 1 } },
    { $limit: limit },
    // $project shapes the response for Tiptap: omit Mongo _id and expose
    // the stable publicId as the mention's id string.
    {
      $project: {
        _id: 0,
        id: { $toString: "$publicId" },
        label: "$username",
      },
    },
  ]);
};

// Hash password before saving
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  // Hash the password
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Optional: Delete user posts when user is removed (future use)
// userSchema.pre('remove', async function (next) {
//   const user = this;
//   await Post.deleteMany({ author: user._id });
//   next();
// });

const User = mongoose.model("User", userSchema);

User.createIndexes();

export default User;
