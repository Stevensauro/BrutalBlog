import express from "express";
import multer from "multer";
import mongoose from "mongoose";

import { checkAuth, optionalAuth } from "../util/auth.js";
import { uploadBlogImages, deleteBlogImage } from "../util/user.js";

import CommentLike from "../models/commentLike.js";
import User from "../models/user.js";
import Post from "../models/post.js";
import Comment, { makeDeletedCommentBody } from "../models/comment.js";
import Notification from "../models/notification.js";
import Follow from "../models/follow.js";

export const router = express.Router();

// Keep each in-memory batch bounded; Sharp validates the decoded image format.
const receiveBlogImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
}).array("images", 5);

function receiveBlogImagesMiddleware(req, res, next) {
  receiveBlogImages(req, res, (error) => {
    if (error?.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ message: "Each image must be 5 MB or smaller." });
    }
    if (["LIMIT_FILE_COUNT", "LIMIT_UNEXPECTED_FILE"].includes(error?.code)) {
      return res.status(400).json({ message: "Upload no more than five images at once." });
    }
    if (error) return next(error);
    return next();
  });
}

function imageReferences(uploadResponses) {
  return uploadResponses.map(({ public_id, secure_url }) => ({
    publicId: public_id,
    url: secure_url,
  }));
}

async function cleanupUploadedImages(images) {
  const results = await Promise.allSettled(
    images.map(({ publicId }) =>
      deleteBlogImage(publicId),
    ),
  );
  let imageCleanupFailed = false;
  for (const result of results) {
    if (result.status === "rejected" || !["ok", "not found"].includes(result.value?.result)) {
      imageCleanupFailed = true;
      console.error("Could not confirm blog image cleanup:", result);
    }
  }
  return imageCleanupFailed;
}

// Draft IDs are never trusted on their own: the author and draft status must match.
async function loadOwnedDraft(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.params.draftId)) {
    return res.status(404).json({ message: "Draft not found." });
  }
  try {
    const draft = await Post.findOne({
      _id: req.params.draftId,
      author: req.user._id,
      status: "draft",
    });
    if (!draft) return res.status(404).json({ message: "Draft not found." });
    req.draft = draft;
    return next();
  } catch (error) {
    return next(error);
  }
}

function applyEditorChanges(post, body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw Object.assign(new Error("Invalid post data."), { status: 422 });
  }

  // Assign only editable fields; clients cannot change author, status, or images.
  if (Object.hasOwn(body, "title")) {
    if (typeof body.title !== "string") {
      throw Object.assign(new Error("Invalid title."), { status: 422 });
    }
    post.title = body.title.trim() || undefined;
  }
  if (Object.hasOwn(body, "content")) {
    if (typeof body.content !== "string") {
      throw Object.assign(new Error("Invalid content."), { status: 422 });
    }
    post.content = body.content.trim() || undefined;
  }
  if (Object.hasOwn(body, "type")) {
    if (typeof body.type !== "string") {
      throw Object.assign(new Error("Invalid post type."), { status: 422 });
    }
    post.type = body.type.trim() || undefined;
  }
  if (Object.hasOwn(body, "tags")) {
    if (!Array.isArray(body.tags) || body.tags.some((tag) => typeof tag !== "string")) {
      throw Object.assign(new Error("Invalid tags."), { status: 422 });
    }
    post.tags = body.tags;
  }
}

function editorResponse(post) {
  const { _id, title, content, type, tags, images, createdAt, updatedAt } = post;
  return { _id, title: title ?? "", content: content ?? "", type: type ?? "essay", tags, images, createdAt, updatedAt };
}

function ownedPostFilter(req) {
  return {
    _id: (req.draft ?? req.editablePost)._id,
    author: req.user._id,
    status: req.draft ? "draft" : { $ne: "draft" },
  };
}

async function deleteOwnedPost(req, res, next) {
  try {
    const deletedPost = await mongoose.connection.transaction(async (dbSession) => {
      // Recheck ownership and status in the delete itself, in case the draft was just published.
      const post = await Post.findOneAndDelete(ownedPostFilter(req), { session: dbSession });
      if (!post) return null;

      if (!req.draft) {
        // $in matches likes and notifications for any comment or reply on this post.
        const commentIds = await Comment.distinct("_id", { post: post._id }).session(dbSession);
        await CommentLike.deleteMany({ comment: { $in: commentIds } }, { session: dbSession });
        await Notification.deleteMany({
          $or: [{ post: post._id }, { comment: { $in: commentIds } }],
        }, { session: dbSession });
        await Comment.deleteMany({ post: post._id }, { session: dbSession });
      }
      return post;
    });
    if (!deletedPost) {
      return res.status(404).json({ message: req.draft ? "Draft not found." : "Post not found." });
    }

    // Cloudinary cannot join the MongoDB transaction, so clean up only after commit.
    const imageCleanupFailed = await cleanupUploadedImages(deletedPost.images ?? []);
    return res.status(200).json({ imageCleanupFailed });
  } catch (error) {
    return next(error);
  }
}

async function deleteOwnedPostImage(req, res, next) {
  try {
    const { publicId } = req.body ?? {};
    if (typeof publicId !== "string" || publicId.length === 0 || publicId.length > 255) {
      return res.status(422).json({ message: "Invalid image ID." });
    }

    const post = req.draft ?? req.editablePost;
    const image = post.images?.find((item) => item.publicId === publicId);
    if (!image) return res.status(404).json({ message: "Image not found on this post." });
    if (post.content?.includes(image.url)) {
      return res.status(409).json({ message: "Remove this image from the Markdown and save before deleting it." });
    }

    // Match the checked content as well as the stored image. $pull removes only that entry.
    const result = await Post.updateOne({
      ...ownedPostFilter(req),
      content: post.content ?? null,
      "images.publicId": image.publicId,
    }, { $pull: { images: { publicId: image.publicId } } });
    if (result.modifiedCount === 0) {
      return res.status(409).json({ message: "This post changed. Reload it and try again." });
    }

    const imageCleanupFailed = await cleanupUploadedImages([image]);
    return res.status(200).json({ imageCleanupFailed });
  } catch (error) {
    return next(error);
  }
}

function getMentionsId(commentBody) {
  const mentions = [];

  for (const value of Object.values(commentBody.content)) {
    if (value?.content) {
      for (const content of Object.values(value?.content)) {
        if (content.type === "mention") {
          if (!mentions.includes(content.attrs.id))
            mentions.push(content.attrs.id);
        }
      }
    }
  }

  return mentions;
}

router.get("/all", optionalAuth, async (req, res, next) => {
  try {
    const feed = req.query.feed;

    if (!["all", "following"].includes(feed)) {
      return res.status(400).json({ message: "Invalid feed." });
    }
    if (feed === "following" && !req.user) {
      return res.status(401).json({ message: "Please log in." });
    }

    const rawTypes = req.query.type ?? "";
    const rawTags = req.query.tag ?? "";

    if (typeof rawTypes !== "string") {
      return res.status(400).json({ message: "Invalid post types." });
    }

    if (typeof rawTags !== "string") {
      return res.status(400).json({ message: "Invalid post tags." });
    }

    const types = rawTypes ? rawTypes.split(",") : [];
    const tags = rawTags ? rawTags.split(",") : [];
    
    const allowedTypes = new Set(["essay", "tutorial", "rant"]);

    if (types.some((type) => !allowedTypes.has(type))) {
      return res.status(400).json({ message: "Invalid post types." });
    }

    const following =
      feed === "following"
        ? await Follow.distinct("followed", {
            follower: req.user._id,
            status: "accepted",
          })
        : null;

    const result = await Post.getPostsAll({
      pageNumber: req.query.page,
      nPosts: req.query.limit,
      searchTerm: req.query.search,
      requestedSort: req.query.sort,
      types,
      tags,
      viewerId: req.user?._id,
      following,
    });

    return res.status(200).send({ result });
  } catch (error) {
    return next(error);
  }
});

router.post("/drafts", checkAuth, async (req, res, next) => {
  try {
    // Empty fields are allowed while status is draft; publishing validates them.
    const draft = await Post.create({ author: req.user._id, status: "draft" });
    return res.status(201).json({ draft: editorResponse(draft) });
  } catch (error) {
    return next(error);
  }
});

router.get("/drafts", checkAuth, async (req, res, next) => {
  try {
    const drafts = await Post.find({ author: req.user._id, status: "draft" })
      .sort({ updatedAt: -1, _id: -1 })
      .select("title type tags updatedAt createdAt")
      .lean();
    return res.status(200).json({ drafts });
  } catch (error) {
    return next(error);
  }
});

router.get("/drafts/:draftId", checkAuth, loadOwnedDraft, (req, res) => {
  return res.status(200).json({ draft: editorResponse(req.draft) });
});

router.delete("/drafts/:draftId", checkAuth, loadOwnedDraft, deleteOwnedPost);
router.delete("/drafts/:draftId/images", checkAuth, loadOwnedDraft, deleteOwnedPostImage);

router.patch("/drafts/:draftId", checkAuth, loadOwnedDraft, async (req, res, next) => {
  try {
    applyEditorChanges(req.draft, req.body);
    await req.draft.save(); // Runs title-slug and excerpt hooks, plus validators.
    return res.status(200).json({ draft: editorResponse(req.draft) });
  } catch (error) {
    return next(error);
  }
});

router.post("/drafts/:draftId/publish", checkAuth, loadOwnedDraft, async (req, res, next) => {
  try {
    applyEditorChanges(req.draft, req.body);
    req.draft.status = "published";
    await req.draft.save(); // Required title/content/type apply only now.
    return res.status(200).json({ post: { _id: req.draft._id } });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/drafts/:draftId/images",
  checkAuth,
  loadOwnedDraft,
  receiveBlogImagesMiddleware,
  (req, res, next) => {
    if (req.draft.images.length + (req.files?.length ?? 0) > 25) {
      return res.status(422).json({ message: "A draft can hold up to 25 images." });
    }
    return next();
  },
  uploadBlogImages,
  async (req, res, next) => {
    const images = imageReferences(req.uploadResponses);
    try {
      // The status/owner filter prevents attaching to a published or foreign post.
      // $expr checks the current count atomically before $push adds the batch.
      const updatedDraft = await Post.findOneAndUpdate(
        {
          _id: req.draft._id,
          author: req.user._id,
          status: "draft",
          $expr: { $lte: [{ $size: "$images" }, 25 - images.length] },
        },
        { $push: { images: { $each: images } } },
        { returnDocument: "after", runValidators: true },
      );
      if (!updatedDraft) {
        await cleanupUploadedImages(images);
        return res.status(409).json({ message: "Draft changed during upload. Please try again." });
      }
      return res.status(201).json({ images });
    } catch (error) {
      await cleanupUploadedImages(images);
      return next(error);
    }
  },
);

function requirePostId(req, res, next) {
  // Check the route parameter before Mongoose tries to cast it to an ObjectId.
  if (!mongoose.isObjectIdOrHexString(req.params.postId)) {
    return res.status(404).json({ message: "Post not found." });
  }
  return next();
}

async function loadOwnedPublishedPost(req, res, next) {
  try {
    // Match the signed-in author and exclude drafts. $ne also allows older published posts without a status.
    const post = await Post.findOne({
      _id: req.params.postId,
      author: req.user._id,
      status: { $ne: "draft" },
    });
    if (!post) return res.status(404).json({ message: "Post not found." });
    req.editablePost = post;
    return next();
  } catch (error) {
    return next(error);
  }
}

router.get("/:postId/edit", checkAuth, requirePostId, loadOwnedPublishedPost, (req, res) => {
  res.set("Cache-Control", "private, no-store");
  return res.status(200).json({ post: editorResponse(req.editablePost) });
});

router.delete("/:postId", checkAuth, requirePostId, loadOwnedPublishedPost, deleteOwnedPost);
router.delete("/:postId/images", checkAuth, requirePostId, loadOwnedPublishedPost, deleteOwnedPostImage);

router.patch("/:postId", checkAuth, requirePostId, loadOwnedPublishedPost, async (req, res, next) => {
  try {
    const post = req.editablePost;
    applyEditorChanges(post, req.body);
    // Saving the same document keeps the comments attached and refreshes the excerpt.
    await post.save();
    return res.status(200).json({ post: { _id: post._id } });
  } catch (error) {
    return next(error);
  }
});

router.get("/:postId", optionalAuth, async (req, res, next) => {
  try {
    const { postId } = req.params;
    // Only the public detail route accepts legacy slugs. The UI replaces them with the ID URL.
    const lookup = mongoose.isObjectIdOrHexString(postId)
      ? { _id: postId }
      : { slug: postId };
    const post = await Post.findOne({
      ...lookup,
      status: { $ne: "draft" },
    })
      .select("-images")
      .populate(
        "author",
        "publicId name username bio avatar settings.avatarColor",
      )
      .populate("comments", "author parentComment body likes");

    if (!post) {
      return res.status(404).json({
        message: "Post not found.",
      });
    }

    const postResponse = post.toObject();
    // Keep the populated MongoDB ID server-side; only the public author ID is sent.
    const { _id: authorId, ...publicAuthor } = postResponse.author;

    // A follow is viewer-specific, so guests have no relationship status.
    const follow = req.user
      ? await Follow.findOne({
          follower: req.user._id,
          followed: authorId,
        })
          .select("status")
          .lean()
      : null;

    postResponse.author = {
      ...publicAuthor,
      followStatus: follow?.status ?? null,
    };

    return res.status(200).json({ post: postResponse });
  } catch (error) {
    return next(error);
  }
});

router.get("/:postId/comments", optionalAuth, requirePostId, async (req, res, next) => {
  try {
    const { page, limit } = req.query;

    const foundPost = await Post.findOne({
      _id: req.params.postId,
      status: { $ne: "draft" },
    });

    if (!foundPost) {
      return res.status(404).json({
        message: "Post not found.",
      });
    }

    const comments = await Comment.getComments({
      postId: foundPost._id,
      page,
      limit,
      isParentComment: true,
      viewerId: req.user ? req.user._id : null,
    });

    return res.status(200).json({ comments });
  } catch (error) {
    return next(error);
  }
});

router.get(
  "/:postId/comments/:commentId",
  optionalAuth,
  requirePostId,
  async (req, res, next) => {
    try {
      const foundPost = await Post.findOne({
        _id: req.params.postId,
        status: { $ne: "draft" },
      });

      if (!foundPost) {
        return res.status(404).json({
          message: "Post not found.",
        });
      }

      const comments = await Comment.getFocusedComments({
        postId: foundPost._id,
        commentId: req.params.commentId,
        viewerId: req.user ? req.user._id : null,
      });

      return res.status(200).json({ comments });
    } catch (error) {
      return next(error);
    }
  },
);

router.get(
  "/:postId/comments/:commentId/replies",
  optionalAuth,
  requirePostId,
  async (req, res, next) => {
    try {
      const { page } = req.query;
      const limit = 3;

      const foundPost = await Post.findOne({
        _id: req.params.postId,
        status: { $ne: "draft" },
      });

      if (!foundPost) {
        return res.status(404).json({
          message: "Post not found.",
        });
      }

      const parent = await Comment.findOne({
        _id: req.params.commentId,
        post: foundPost._id,
      });

      if (!parent) {
        return res
          .status(404)
          .json({ message: "Parent comment not found on this post." });
      }

      const replies = await Comment.getComments({
        postId: foundPost._id,
        parentCommentId: req.params.commentId,
        page,
        limit,
        viewerId: req.user ? req.user._id : null,
      });

      return res.status(200).json({ replies });
    } catch (error) {
      return next(error);
    }
  },
);

router.post("/new", checkAuth, async (req, res, next) => {
  try {
    const post = await Post.create({
      // ADDED: The authenticated user determines ownership.
      author: req.user._id,
      title: req.body.title,
      content: req.body.content,
      tags: req.body.tags,
      type: req.body.type,
    });

    return res.status(201).send({ post });
  } catch (error) {
    return next(error);
  }
});

router.post("/:postId/comment/new", checkAuth, requirePostId, async (req, res, next) => {
  try {
    const comment = req.body?.comment;
    // Validate before traversing nested Tiptap content or writing the comment.
    if (!Comment.isValidBody(comment?.body)) {
      return res.status(422).json({ message: "Invalid comment." });
    }

    const mentions = getMentionsId(comment.body);
    const foundPost = await Post.findOne({
      _id: req.params.postId,
      status: { $ne: "draft" },
    }).populate("author", "_id publicId");

    if (!foundPost) {
      return res.status(404).json({
        message: "Post not found.",
      });
    }

    const newComment = await Comment.create({
      post: foundPost._id,
      author: req.user._id,
      body: comment.body,
    });

    if (newComment && !foundPost.author._id.equals(req.user._id)) {
      await Notification.createForUser({
        recipientId: foundPost.author._id,
        actorId: req.user._id,
        type: "new_comment",
        commentId: newComment._id,
      });
    }

    if (mentions.length !== 0) {
      for (const mention of mentions) {
        const foundUser = await User.findOne({ publicId: mention }).select(
          "_id",
        );

        if (
          !foundUser ||
          foundUser._id.equals(req.user._id) ||
          foundUser._id.equals(foundPost.author._id)
        ) {
          continue;
        }
        await Notification.createForUser({
          recipientId: foundUser._id,
          actorId: req.user._id,
          type: "mention",
          commentId: newComment._id,
        });
      }
    }

    return res.status(201).json({ message: "comment submited" });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/:postId/comment/:commentId/like",
  checkAuth,
  requirePostId,
  async (req, res, next) => {
    try {
      // Match the ID and exclude drafts before looking up the comment.
      const foundPost = await Post.findOne({
        _id: req.params.postId,
        status: { $ne: "draft" },
      });

      if (!foundPost) {
        return res.status(404).json({
          message: "Post not found.",
        });
      }

      // Filter fields are implicitly ANDed: the comment ID must belong to this post.
      // populate below loads its author for the self-like notification check.
      const comment = await Comment.findOne({
        _id: req.params.commentId,
        post: foundPost._id,
      }).populate("author", "_id");

      if (!comment) {
        return res.status(404).json({
          message: "Comment not found.",
        });
      }

      // Redacted comments stay only to preserve other users' reply threads.
      if (!comment.author) {
        return res.status(410).json({ message: "Comment was deleted." });
      }

      // Find this user's like for this comment; findOne returns a document or null.
      // Other filters when needed: $in matches any listed value, $ne excludes
      // a value, and $or matches alternative conditions. None is needed here.
      const foundLike = await CommentLike.findOne({
        user: req.user._id,
        comment: comment._id,
      });

      if (foundLike) {
        // Delete by the matched like's _id: deleteOne removes at most one document.
        await CommentLike.deleteOne({ _id: foundLike._id });
        return res.status(201).json({ message: "like removed" });
      }

      // No existing like: create one and notify the comment author (not self).
      await CommentLike.create({ user: req.user._id, comment: comment._id });

      if (!comment.author._id.equals(req.user._id))
        await Notification.createForUser({
          recipientId: comment.author._id,
          actorId: req.user._id,
          type: "comment_like",
          commentId: comment._id,
        });

      return res.status(201).json({ message: "comment has been liked" });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete(
  "/:postId/comments/:commentId",
  checkAuth,
  requirePostId,
  async (req, res, next) => {
    // A malformed ID is not a comment and should not reach Mongoose casting.
    if (!mongoose.isObjectIdOrHexString(req.params.commentId)) {
      return res.status(404).json({ message: "Comment not found." });
    }

    try {
      const deleted = await mongoose.connection.transaction(async (dbSession) => {
        const post = await Post.findOne({
          _id: req.params.postId,
          status: { $ne: "draft" },
        })
          .select("author")
          .session(dbSession);

        if (!post) return false;

        // All filter fields must match. A post owner may moderate its comments;
        // otherwise author must equal the signed-in user. The update is atomic.
        const filter = {
          _id: req.params.commentId,
          post: post._id,
          deletedAt: null,
          ...(post.author.equals(req.user._id) ? {} : { author: req.user._id }),
        };
        const comment = await Comment.findOneAndUpdate(
          filter,
          {
            $set: {
              author: null,
              body: makeDeletedCommentBody(),
              previewText: "",
              deletedAt: new Date(),
            },
          },
          { session: dbSession, returnDocument: "after" },
        );

        if (!comment) return false;

        // Keep the comment ID for reply links, but remove its likes and activity.
        await CommentLike.deleteMany(
          { comment: comment._id },
          { session: dbSession },
        );
        await Notification.deleteMany(
          { comment: comment._id },
          { session: dbSession },
        );
        return true;
      });

      if (!deleted) {
        return res.status(404).json({ message: "Comment not found." });
      }

      return res.status(200).json({ message: "Comment deleted." });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/:postId/comment/:commentId/reply/new",
  checkAuth,
  requirePostId,
  async (req, res, next) => {
    try {
      const reply = req.body?.comment;
      // Mongo ObjectId references sent by the client must be 24 hex characters.
      const isId = (value) =>
        typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);

      if (
        !Comment.isValidBody(reply?.body) ||
        !isId(req.params.commentId) ||
        reply.parentComment !== req.params.commentId ||
        (reply.replyToComment != null && !isId(reply.replyToComment))
      ) {
        return res.status(422).json({ message: "Invalid reply." });
      }

      const mentions = getMentionsId(reply.body);
      const foundPost = await Post.findOne({
        _id: req.params.postId,
        status: { $ne: "draft" },
      });

      if (!foundPost) {
        return res.status(404).json({ message: "Post not found." });
      }

      // All filter fields must match: ID, post, and null parent (a root comment).
      // select("author") keeps the author and the _id, which Mongoose includes by default.
      const parentComment = await Comment.findOne({
        _id: req.params.commentId,
        post: foundPost._id,
        parentComment: null,
      }).select("author");

      if (!parentComment) {
        return res.status(404).json({ message: "Parent comment not found." });
      }

      // A direct reply targets the parent. A reply to a reply targets
      // that specific comment, provided it belongs to this thread.
      // The nested query also requires the same post and root thread, so a
      // client cannot point the notification at an unrelated comment.
      const repliedToComment = reply.replyToComment
        ? await Comment.findOne({
            _id: reply.replyToComment,
            post: foundPost._id,
            parentComment: parentComment._id,
          }).select("author")
        : parentComment;

      if (!repliedToComment) {
        return res
          .status(404)
          .json({ message: "Replied-to comment not found." });
      }

      // A redacted reply target has no author to notify or mention.
      if (!repliedToComment.author) {
        return res.status(410).json({ message: "Comment was deleted." });
      }

      // Every reply stays under the root; replyToComment records the exact target.
      const newComment = await Comment.create({
        post: foundPost._id,
        author: req.user._id,
        body: reply.body,
        parentComment: parentComment._id,
        replyToComment: reply.replyToComment ? repliedToComment._id : null,
      });

      const replyRecipientId = repliedToComment.author;

      // The person being answered gets one reply notification, even when @mentioned.
      if (!replyRecipientId.equals(req.user._id)) {
        await Notification.createForUser({
          recipientId: replyRecipientId,
          actorId: req.user._id,
          type: "comment_reply",
          commentId: newComment._id,
        });
      }

      // $in matches any listed publicId in one query; select returns only _id.
      // Invalid mention IDs are ignored before Mongoose tries to cast them.
      const mentionedUsers = await User.find({
        publicId: { $in: mentions.filter(isId) },
      }).select("_id");

      for (const user of mentionedUsers) {
        // Avoid self-notifications and a duplicate mention for the reply target.
        if (
          user._id.equals(req.user._id) ||
          user._id.equals(replyRecipientId)
        ) {
          continue;
        }

        await Notification.createForUser({
          recipientId: user._id,
          actorId: req.user._id,
          type: "mention",
          commentId: newComment._id,
        });
      }

      return res.status(201).json({ message: "Reply submitted." });
    } catch (error) {
      return next(error);
    }
  },
);
