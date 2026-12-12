import mongoose from "mongoose";

import "./commentLike.js";
import CommentLike from "./commentLike.js";

// Keep a deleted comment's ID in its thread without retaining its original text.
// Account deletion and individual comment deletion use the same replacement body.
export function makeDeletedCommentBody() {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "This comment was deleted." }],
      },
    ],
  };
}

// Match the small Tiptap schema used by CommentEditor; never trust client limits.
function isValidCommentBody(body) {
  if (body?.type !== "doc" || !Array.isArray(body.content)) return false;

  let characters = 0;
  let hasVisibleContent = false;

  for (const [index, paragraph] of body.content.entries()) {
    if (paragraph?.type !== "paragraph") return false;
    const nodes = paragraph.content === undefined ? [] : paragraph.content;
    if (!Array.isArray(nodes)) return false;

    // Count paragraph breaks as well as visible text and mention labels.
    if (index > 0) characters += 1;
    for (const node of nodes) {
      if (node?.type === "text" && typeof node.text === "string") {
        characters += Array.from(node.text).length;
        hasVisibleContent ||= node.text.trim().length > 0;
      } else if (
        node?.type === "mention" &&
        typeof node.attrs?.id === "string" &&
        /^[a-f0-9]{24}$/i.test(node.attrs.id) &&
        typeof node.attrs?.label === "string" &&
        node.attrs.label.length > 0 &&
        node.attrs.label.length <= 20
      ) {
        characters += 1 + Array.from(node.attrs.label).length;
        hasVisibleContent = true;
      } else {
        return false;
      }

      if (characters > 2000) return false;
    }
  }

  return hasVisibleContent && characters <= 2000;
}

// Walk the nested Tiptap JSON and keep only readable text for notifications.
function makeCommentPreview(body, max = 40) {
  const parts = [];

  function visit(node) {
    if (!node || typeof node !== "object") return;
    if (node.type === "text" && typeof node.text === "string")
      parts.push(node.text);
    if (node.type === "mention" && typeof node.attrs?.label === "string")
      parts.push(`@${node.attrs.label}`);
    if (Array.isArray(node.content)) node.content.forEach(visit);
    if (node.type === "paragraph") parts.push(" ");
  }

  visit(body);
  const characters = Array.from(parts.join("").replace(/\s+/g, " ").trim());
  return characters.length > max
    ? `${characters.slice(0, max).join("").trimEnd()}…`
    : characters.join("");
}

// Replace only structured mentions of the deleted public ID. Plain text that
// happens to contain an @username belongs to the comment author and stays.
function replaceDeletedUserMentions(node, publicId, counts) {
  if (!node || typeof node !== "object") return node;

  if (node.type === "mention" && String(node.attrs?.id) === publicId) {
    counts.mentionsUpdated += 1;
    return { type: "text", text: "@deleted-user" };
  }

  if (!Array.isArray(node.content)) return node;
  return {
    ...node,
    content: node.content.map((child) =>
      replaceDeletedUserMentions(child, publicId, counts),
    ),
  };
}

const commentSchema = new mongoose.Schema(
  {
    post: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Post",
      required: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      // A redacted comment keeps its thread position after its author leaves.
      required() {
        return !this.deletedAt;
      },
      default: null,
    },
    // All replies in a thread point to its root comment.
    parentComment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Comment",
      default: null,
    },
    // A reply to another reply also records the exact comment being answered.
    replyToComment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Comment",
      default: null,
    }, // or the comment being replied to
    body: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      validate: {
        validator: isValidCommentBody,
        message: "Invalid comment body.",
      },
    },
    previewText: { type: String, default: "" },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  },
);

// Both comment routes use the same shape check before extracting mentions.
commentSchema.statics.isValidBody = isValidCommentBody;

// Keep the derived preview in sync when a comment body is created or changed.
commentSchema.pre("validate", function () {
  if (this.isModified("body")) {
    this.previewText = makeCommentPreview(this.body, 40);
  }
});

commentSchema.statics.redactMentionsOfDeletedUser = async function ({
  publicId,
  dbSession,
}) {
  const mentionId = String(publicId);
  const counts = { commentsUpdated: 0, mentionsUpdated: 0 };

  // Match the saved public ID, not the username label, which can change.
  // The query narrows the work to comments containing that mention ID.
  const comments = await this.find({
    "body.content.content.attrs.id": mentionId,
  }).session(dbSession);

  for (const comment of comments) {
    const before = counts.mentionsUpdated;
    const updatedBody = replaceDeletedUserMentions(
      comment.body,
      mentionId,
      counts,
    );
    if (counts.mentionsUpdated === before) continue;

    comment.body = updatedBody;
    // body is Mixed, so mark its nested changes for Mongoose to save.
    // save() runs validation and refreshes previewText from the new body.
    comment.markModified("body");
    await comment.save({ session: dbSession });
    counts.commentsUpdated += 1;
  }

  return counts;
};

// Virtual counts are calculated when populated; no count is stored on Comment.
// Match Comment._id against CommentLike.comment, then return the number of matches.
commentSchema.virtual("likeCount", {
  ref: "CommentLike",
  localField: "_id",
  foreignField: "comment",
  count: true,
});

// Count replies whose parentComment points to this root comment.
commentSchema.virtual("replyCount", {
  ref: "Comment",
  localField: "_id",
  foreignField: "parentComment",
  count: true,
});

commentSchema.statics.getComments = async function ({
  postId,
  parentCommentId,
  viewerId,
  page = 1,
  limit = 3,
  isParentComment = false,
}) {
  // Offset pagination: skip earlier pages, then take at most limit comments.
  const skip = (page - 1) * limit;

  // The filter chooses roots (null parent) or one root's replies on this post.
  // select projects fields; populate resolves references/virtuals; lean returns
  // plain objects because these results are only being read and formatted.
  const comments = await this.find(
    isParentComment
      ? { post: postId, parentComment: null }
      : { post: postId, parentComment: parentCommentId },
  )
    .sort(isParentComment ? { createdAt: -1 } : { createdAt: 1 })
    .skip(skip)
    .limit(limit)
    .select("author body createdAt parentComment replyToComment")
    .populate(["likeCount", "replyCount"])
    .populate("author", "-_id username publicId avatar settings.avatarColor")
    .lean();

  // $in matches any comment ID on this page in one query, not one query per card.
  const likes = viewerId
    ? await CommentLike.find({
        user: viewerId,
        comment: { $in: comments.map((comment) => comment._id) },
      })
        .select("comment -_id")
        .lean()
    : [];

  // Set keeps unique IDs and supports fast .has() checks. Convert ObjectIds
  // to strings so two equivalent IDs compare by value, not object identity.
  const likedIds = new Set(likes.map((like) => String(like.comment)));

  return comments.map((comment) => ({
    ...comment,
    viewerHasLiked: likedIds.has(String(comment._id)),
  }));
};

commentSchema.statics.getFocusedComments = async function ({
  postId,
  commentId,
  viewerId,
}) {
  // The post filter prevents a focused comment ID from loading another post's comment.
  const loadComment = (id) =>
    this.findOne({ _id: id, post: postId })
      .select("author body createdAt parentComment replyToComment")
      .populate(["likeCount", "replyCount"])
      .populate("author", "-_id username publicId avatar settings.avatarColor")
      .lean();

  const focusedComment = await loadComment(commentId);
  if (!focusedComment) return null;

  const rootComment = focusedComment.parentComment
    ? await loadComment(focusedComment.parentComment)
    : focusedComment;

  // A reply needs its root and, when applicable, the specific reply it answered.
  const focusedReply = focusedComment.parentComment ? focusedComment : null;
  const replyToId = focusedReply?.replyToComment;

  const replyToComment =
    replyToId &&
    String(replyToId) !== String(rootComment._id) &&
    String(replyToId) !== String(focusedComment._id)
      ? await loadComment(replyToId)
      : null;

  const displayed = [rootComment, focusedReply, replyToComment].filter(Boolean);

  // Check likes for every displayed comment with a single $in lookup.
  const likes = viewerId
    ? await CommentLike.find({
        user: viewerId,
        comment: { $in: displayed.map((comment) => comment._id) },
      })
        .select("comment -_id")
        .lean()
    : [];

  // Set avoids scanning the likes array for each displayed comment.
  const likedIds = new Set(likes.map((like) => String(like.comment)));
  const withLiked = (comment) =>
    comment
      ? { ...comment, viewerHasLiked: likedIds.has(String(comment._id)) }
      : null;

  return {
    rootComment: withLiked(rootComment),
    focusedReply: withLiked(focusedReply),
    replyToComment: withLiked(replyToComment),
  };
};

// Supports filtering comments by post/thread and sorting within that thread.
commentSchema.index({
  post: 1,
  parentComment: 1,
  createdAt: -1,
});

const Comment = mongoose.model("Comment", commentSchema);

export default Comment;
