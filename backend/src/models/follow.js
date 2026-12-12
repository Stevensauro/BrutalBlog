import mongoose from "mongoose";
import "./user.js";
const followSchema = new mongoose.Schema(
  {
    // The user who clicked Follow.
    follower: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // The user receiving the follow.
    followed: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,

      // Prevent users from following themselves.
      validate: {
        validator(value) {
          return !value.equals(this.follower);
        },
        message: "A user cannot follow themselves.",
      },
    },

    // OPTIONAL: Useful if private profiles require approval.
    status: {
      type: String,
      enum: ["pending", "accepted"],
      default: "pending",
    },
  },
  {
    timestamps: true,
  },
);

followSchema.statics.followUser = async function ({
  followerId,
  followedId,
  status = "pending",
}) {
  // Prevent following yourself.
  if (followerId.equals(followedId)) {
    throw new Error("A user cannot follow themselves.");
  }

  try {
    return await this.create({
      follower: followerId,
      followed: followedId,
      status,
    });
  } catch (error) {
    // MongoDB code 11000 means the unique follower/followed index rejected a
    // duplicate; return the relationship another request already created.
    if (error?.code === 11000) {
      return this.findOne({
        follower: followerId,
        followed: followedId,
      });
    }

    throw error;
  }
};

followSchema.statics.unfollowUser = function ({ followerId, followedId }) {
  // Both equality conditions must match; deleteOne removes at most one pair.
  return this.deleteOne({
    follower: followerId,
    followed: followedId,
  });
};

followSchema.statics.getFollowers = async function ({
  userId,
  page = 1,
  limit = 20,
}) {
  const skip = (page - 1) * limit;

  // Only accepted relationships count as followers. sort/skip/limit page them;
  // populate loads the follower profile, and lean returns plain read-only data.
  const followers = await this.find({
    followed: userId,
    status: "accepted",
  })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .select("-_id followed")
    .populate("follower", "-_id publicId username name avatar settings.avatarColor")
    .lean();

  const mappedFollowers = followers.map(({ follower }) => {
    const { avatarColor } = follower.settings;

    delete follower.settings;
    return { ...follower, avatarColor };
  });

  return mappedFollowers;
};

followSchema.statics.getFollowing = async function ({
  userId,
  page = 1,
  limit = 20,
}) {
  const skip = (page - 1) * limit;

  // Reverse the direction: this user is the follower of accepted profiles.
  const following = await this.find({
    follower: userId,
    status: "accepted",
  })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .select("-_id followed")
    .populate("followed", "-_id publicId username name avatar settings.avatarColor")
    .lean();

  const mappedFollowing = following.map(({ followed }) => {
    const { avatarColor } = followed.settings;

    delete followed.settings;
    return { ...followed, avatarColor };
  });

  return mappedFollowing;
};

followSchema.statics.acceptRequest = function ({ requestId, followedUserId }) {
  // ID + recipient + pending status must all match. $set changes only status;
  // returnDocument: "after" returns the accepted record, and runValidators
  // checks the updated value against the schema enum.
  return this.findOneAndUpdate(
    {
      _id: requestId,

      // SECURITY: Only the recipient can accept it.
      followed: followedUserId,

      status: "pending",
    },
    {
      $set: {
        status: "accepted",
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );
};


followSchema.statics.getRelationship = async function ({
  viewerId,
  profileUserId,
}) {
  if (!viewerId || viewerId.equals(profileUserId)) {
    return {
      followStatus: null,
      followsYou: false,
    };
  }

  // $or matches either direction in one query: viewer -> profile or reverse.
  // Each object inside $or still requires both of its fields to match.
  const relationships = await this.find({
    $or: [
      {
        follower: viewerId,
        followed: profileUserId,
      },
      {
        follower: profileUserId,
        followed: viewerId,
      },
    ],
  })
    .select("follower followed status")
    .lean();

  const outgoing = relationships.find(
    (relationship) =>
      relationship.follower.equals(viewerId) &&
      relationship.followed.equals(profileUserId),
  );

  const incoming = relationships.find(
    (relationship) =>
      relationship.follower.equals(profileUserId) &&
      relationship.followed.equals(viewerId),
  );

  return {
    followStatus: outgoing?.status ?? null,
    followsYou: incoming?.status === "accepted",
  };
};

// The compound unique index rejects duplicate follower/followed pairs.
followSchema.index(
  {
    follower: 1,
    followed: 1,
  },
  {
    unique: true,
  },
);

// Supports accepted-follower queries ordered by creation time.
followSchema.index({
  followed: 1,
  status: 1,
  createdAt: -1,
});

const Follow = mongoose.model("Follow", followSchema);

export default Follow;
