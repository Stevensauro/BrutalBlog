import mongoose from "mongoose";

import "./comment.js";

import { createExcerpt } from "../util/markdownParser.js";

import Follow from "./follow.js";

export const POST_TYPES = ["essay", "tutorial", "rant", "showcase"];

export function createSlug(title) {
  return title
    .normalize("NFKD")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const postImageSchema = new mongoose.Schema(
  {
    publicId: { type: String, required: true },
    url: { type: String, required: true },
  },
  { _id: false },
);

const postSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      lowercase: true,
      trim: true,
      required: [function () { return this.status !== "draft"; }, "Post should have a title."],
      minlength: [3, "Post title must be at least 3 characters."],
      maxlength: [50, "Post title cannot exceed 50 characters."],
    },
    content: {
      type: String,
      trim: true,
      required: [function () { return this.status !== "draft"; }, "Post content is required."],
      maxlength: [10000, "Post content is too long."],
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
          maxlength: 30,
        },
      ],
      default: [],
      validate: {
        validator(tags) {
          return tags.length <= 5;
        },
        message: "A post cannot have more than 5 tags.",
      },
    },
    type: {
      type: String,
      enum: POST_TYPES,
      required: [function () { return this.status !== "draft"; }, "Post type is required."],
      trim: true,
      lowercase: true,
    },
    excerpt: {
      type: String,
      trim: true,
      maxlength: 100,
      required: function () { return this.status !== "draft"; },
    },
    slug: {
      type: String,
      required: true,
      index: true,
      unique: true,
    },
    // Old posts without this field remain public; new posts default to published.
    status: {
      type: String,
      enum: ["draft", "published"],
      default: "published",
      index: true,
    },
    // Cloudinary stores the files; MongoDB stores only the references we own.
    images: { type: [postImageSchema], default: [] },
  },
  {
    timestamps: true,
  },
);

postSchema.virtual("comments", {
  ref: "Comment",

  // Match this post ID...
  localField: "_id",

  // ...against the post field in Comment documents (not stored on Post).
  foreignField: "post",
});

postSchema.pre("validate", function () {
  // Give empty drafts a unique slug without changing the existing unique index.
  if (this.isNew && !this.slug) this.slug = `draft-${this._id.toString()}`;

  // Keep an existing published slug as a legacy alias, even when its title changes.
  const canUpdateSlug = this.isNew || this.status === "draft" || this.isModified("status") || !this.slug;
  if (canUpdateSlug && this.title && (this.isModified("title") || !this.slug)) {
    const titleSlug = createSlug(this.title) || "post";

    // The ObjectId remains the same throughout the post's lifetime.
    this.slug = `${titleSlug}-${this._id.toString()}`;
  }

  if (this.isModified("content") || (this.status === "published" && !this.excerpt)) {
    // Image-only posts can use their title as the card excerpt.
    this.excerpt = createExcerpt(this.content, 100) || (this.status === "published" ? this.title?.slice(0, 100) : "");
  }
});

postSchema.statics.getPostsAll = async function ({
  pageNumber,
  nPosts,
  searchTerm,
  requestedSort,
  viewerId,
  types,
  tags,
  following,
}) {
  const page = Math.max(1, Number.parseInt(pageNumber, 10) || 1);
  const pageSize = Math.min(25, Math.max(1, Number.parseInt(nPosts, 10) || 10));

  const skip = (page - 1) * pageSize;

  const sortOptions = {
    newest: { createdAt: -1, _id: -1 },
    oldest: { createdAt: 1, _id: 1 },
    titleAsc: { title: 1, _id: 1, createdAt: -1 },
    titleDesc: { title: -1, _id: 1, createdAt: -1 },
  };

  const sort = sortOptions[requestedSort] ?? sortOptions.newest;

  const normalizedSearch =
    typeof searchTerm === "string" ? searchTerm.trim() : "";
  // $ne also includes legacy posts that predate the status field.
  const filter = { status: { $ne: "draft" } };

  if (normalizedSearch) {
    const escapedSearch = normalizedSearch.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&",
    );
    const textMatch = { $regex: escapedSearch, $options: "i" };

    // Find users first; posts store their IDs, not their names.
    const matchingAuthorIds = await this.db.model("User").distinct("_id", {
      $or: [{ username: textMatch }, { name: textMatch }],
    });

    // A post can match any one of these fields.
    filter.$or = [
      { title: textMatch },
      { content: textMatch },
      { author: { $in: matchingAuthorIds } },
    ];
  }

  if (following !== null) filter.author = { $in: following };
  if (types.length > 0) filter.type = { $in: types };
  if (tags.length) filter.tags = { $in: tags };
  // Count and fetch use the same filter; these independent reads run together.
  const [totalPosts, posts] = await Promise.all([
    this.countDocuments(filter),
    this.find(filter)
      // The selected sort order includes _id to break ties between posts.
      .sort(sort)
      .skip(skip)
      .limit(pageSize)
      .select("title excerpt tags type author createdAt")
      .populate("author", "name publicId username avatar settings.avatarColor")
      .lean(),
  ]);

  const totalPages = Math.ceil(totalPosts / pageSize);

  // Map keys deduplicate author IDs so $in checks each page author once.
  const authorIds = [
    ...new Map(
      posts.map(({ author }) => [author._id.toString(), author._id]),
    ).values(),
  ];

  // $in matches any author ID on this page in one relationship query.
  const relationships = viewerId
    ? await Follow.find({
        follower: viewerId,
        followed: { $in: authorIds },
      })
        .select("-_id followed status")
        .lean()
    : [];

  // Map makes each post's follow status a direct lookup by author ID.
  const statusByAuthorId = new Map(
    relationships.map(({ followed, status }) => [followed.toString(), status]),
  );

  const reformattedPosts = posts.map((post) => {
    // Build a public author object without changing the populated author data.
    const { _id: authorId, settings, ...publicAuthor } = post.author;

    return {
      ...post,

      // CHANGED: This is an entirely new author object.
      author: {
        ...publicAuthor,
        avatarColor: settings.avatarColor,

        // CHANGED: Always returns a string or null, never undefined.
        followStatus: statusByAuthorId.get(authorId.toString()) ?? null,
      },
    };
  });

  return {
    posts: reformattedPosts,
    pagination: {
      page,
      pageSize,
      totalPosts,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
};

postSchema.statics.tagCountUser = async (userId) => {
  // Aggregation stages process documents in order: filter this author, expand
  // each tags array, count equal tags, shape the output, then sort by count.
  const tagCounts = await Post.aggregate([
    // Only inspect posts belonging to this user
    {
      $match: {
        author: new mongoose.Types.ObjectId(userId),
        status: { $ne: "draft" },
      },
    },

    // Turn each tag array into separate aggregation entries
    {
      $unwind: "$tags",
    },

    // Group matching tag strings and count their occurrences
    {
      $group: {
        _id: "$tags",
        postCount: {
          $sum: 1,
        },
      },
    },

    // Return "name" instead of MongoDB's grouping field "_id"
    {
      $project: {
        _id: 0,
        name: "$_id",
        postCount: 1,
      },
    },

    // Most-used tags first
    {
      $sort: {
        postCount: -1,
      },
    },
  ]);

  return tagCounts;
};

postSchema.statics.tagCountGlobal = async () => {
  // No $match author stage here: $unwind/$group count tags across all posts.
  const globalTags = await Post.aggregate([
    { $match: { status: { $ne: "draft" } } },
    { $unwind: "$tags" },

    {
      $group: {
        _id: "$tags",
        postCount: { $sum: 1 },
      },
    },

    {
      $project: {
        _id: 0,
        name: "$_id",
        postCount: 1,
      },
    },

    { $sort: { postCount: -1 } },
  ]);

  return globalTags;
};

// Compound index for queries that filter by author and tag.
postSchema.index({
  author: 1,
  tags: 1,
});

postSchema.index({ author: 1, status: 1, updatedAt: -1 });

const Post = mongoose.model("Post", postSchema);
export default Post;
