import mongoose from "mongoose";

const commentLikeSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  comment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Comment",
    required: true,
  },
});

// This compound unique index allows at most one like per user/comment pair;
// it also helps queries that start by filtering on comment.
commentLikeSchema.index({ comment: 1, user: 1 }, { unique: true });

const CommentLike = mongoose.model("CommentLike", commentLikeSchema);

export default CommentLike;
