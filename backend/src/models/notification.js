import mongoose from "mongoose";

import "./user.js";
import "./follow.js";
import "./comment.js";
import "./post.js";

const typesArr = [
  "new_follower",
  "started_following",
  "follow_request",
  "mention",
  "new_post",
  "new_comment",
  "comment_like",
  "comment_reply",
];

const notificationSchema = new mongoose.Schema(
  {
    // The user who clicked Follow.
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    follow: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Follow",
      default: null,
    },
    post: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Post",
      default: null,
    },
    comment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Comment",
      default: null,
    },
    type: {
      type: String,
      enum: typesArr,
      required: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    lastOccurredAt: {
      type: Date,
      default: Date.now,
    },
    // Email delivery is separate from readAt: opening the bell never changes
    // whether the recipient opted in to an email or whether one was sent.
    emailStatus: {
      type: String,
      enum: ["not_queued", "pending", "sending", "sent", "skipped", "failed"],
      default: "not_queued",
    },
    emailAttempts: { type: Number, default: 0 },
    emailNextAttemptAt: { type: Date, default: null },
    emailLockUntil: { type: Date, default: null },
    emailSentAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  },
);

// A notification belongs to one recipient; actor is the user who caused it.
notificationSchema.statics.createInAppNotification = async function ({
  recipientId,
  actorId,
  type,
  followId,
  postId,
  commentId,
}) {
  if (type === "new_follower") {
    // The filter identifies this actor/recipient/type combination. upsert
    // inserts if absent; otherwise $set refreshes only lastOccurredAt.
    return this.findOneAndUpdate(
      { recipient: recipientId, actor: actorId, type: "new_follower" },
      { $set: { lastOccurredAt: new Date() } },
      { upsert: true, returnDocument: "after", runValidators: true },
    );
  }

  if (type === "started_following") {
    // Reuse this activity entry when the same pair follows again.
    return this.findOneAndUpdate(
      { recipient: recipientId, actor: actorId, type: "started_following" },
      { $set: { lastOccurredAt: new Date() } },
      { upsert: true, returnDocument: "after", runValidators: true },
    );
  }

  if (type === "follow_request" && followId) {
    return this.create({
      recipient: recipientId,
      actor: actorId,
      type,
      follow: followId,
    });
  }

  if (type === "new_post" && postId) {
    return this.create({
      recipient: recipientId,
      actor: actorId,
      type,
      post: postId,
    });
  }

  if (["new_comment", "comment_reply"].includes(type)) {
    if (!commentId) {
      throw new Error("Comment is required.");
    }

    return this.create({
      recipient: recipientId,
      actor: actorId,
      type,
      comment: commentId,
    });
  }

  if (type === "comment_like") {
    if (!commentId) {
      throw new Error("Comment is required.");
    }

    // Matching includes the comment ID, so re-liking this comment refreshes
    // its activity timestamp without changing createdAt or readAt.
    return this.findOneAndUpdate(
      {
        recipient: recipientId,
        actor: actorId,
        type: "comment_like",
        comment: commentId,
      },
      { $set: { lastOccurredAt: new Date() } },
      {
        upsert: true,
        returnDocument: "after",
        runValidators: true,
      },
    );
  }

  if (type === "mention") {
    if (!commentId) {
      throw new Error("Comment is required.");
    }

    // One mention activity per actor, recipient, and comment.
    return this.findOneAndUpdate(
      {
        recipient: recipientId,
        actor: actorId,
        type: "mention",
        comment: commentId,
      },
      { $set: { lastOccurredAt: new Date() } },
      {
        upsert: true,
        returnDocument: "after",
        runValidators: true,
      },
    );
  }
};

notificationSchema.statics.createForUser = async function (details) {
  // Keep every existing notification type's creation behavior in the method
  // above. This wrapper adds optional email without changing its return value.
  const notification = await this.createInAppNotification(details);
  if (!notification) return notification;

  try {
    // Capture the preference when the activity happens. Turning email on later
    // must not send old notifications, and self-activity needs no email.
    const recipient = await this.db.model("User")
      .findById(details.recipientId)
      .select("settings.emailNotifications emailVerificationRequired emailVerifiedAt");
    // Match login policy: old accounts are grandfathered until backfill runs.
    const optedIn =
      recipient?.settings?.emailNotifications === true &&
      recipient.isEmailVerified() &&
      details.type !== "started_following" &&
      String(details.actorId) !== String(details.recipientId);

    // Only the first event for a reused like/follow notification can change
    // not_queued to pending/skipped. The $in also matches older documents that
    // predate these email fields; it will not reset a sent email to pending.
    await this.updateOne(
      { _id: notification._id, emailStatus: { $in: ["not_queued", null] } },
      {
        $set: {
          emailStatus: optedIn ? "pending" : "skipped",
          emailNextAttemptAt: optedIn ? new Date() : null,
        },
      },
    );
  } catch {
    // A mail-queue problem must not turn a successful follow/comment into 500.
    console.error("Could not schedule activity email.");
  }

  return notification;
};

notificationSchema.statics.readNotification = function ({
  notificationId,
  userId,
}) {
  // recipient scopes the write to the signed-in user; readAt: null avoids
  // overwriting the first read time. updateOne returns a write result, not a doc.
  return this.updateOne(
    { _id: notificationId, recipient: userId, readAt: null },
    { $set: { readAt: new Date() } },
  );
};

notificationSchema.statics.readAllNotifications = function ({ userId }) {
  // updateMany marks every unread notification for this recipient in one write.
  return this.updateMany(
    { recipient: userId, readAt: null },
    { $set: { readAt: new Date() } },
  );
};

notificationSchema.statics.getActivityNotifications = function ({
  userId,
  page = 1,
  limit = 10,
}) {
  // $ne means "not equal": activity excludes follow requests, which have
  // their own panel. Compare with $in when including several known types.
  return this.find({
    recipient: userId,
    type: { $ne: "follow_request" },
  })
    // -1 sorts newest first; later fields break ties for stable pagination.
    .sort({ lastOccurredAt: -1, createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .select("actor type readAt createdAt")
    .populate("actor", "publicId username avatar settings.avatarColor -_id")
    // Nested populate resolves notification.comment, then that comment's post
    // so the UI can link to the post's stable ID without a separate lookup.
    .populate({
      path: "comment",
      select: "previewText post",
      populate: { path: "post", select: "_id" },
    })
    .lean();
};

notificationSchema.statics.getTypeNotifications = async function ({
  userId,
  type,
  page = 1,
  limit = 20,
}) {
  if (!typesArr.includes(type))
    throw new Error("need a valid notification type");

  const skip = (page - 1) * limit;

  let notifications;

  if (type === "follow_request") {
    notifications = await this.find({
      recipient: userId,
      type,
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .select("actor follow type readAt createdAt")
      .limit(limit)
      .populate("actor", "publicId username avatar settings.avatarColor -_id")
      // The transform hides the follow ID after it stops being actionable.
      .populate({
        path: "follow",
        select: "status",
        transform: (follow) => {
          if (!follow) return null;

          return follow.status === "pending"
            ? { _id: follow._id, status: follow.status }
            : { status: follow.status };
        },
      })
      .lean();
  }

  if (type === "new_follower") {
    notifications = await this.find({
      recipient: userId,
      type,
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .select("actor follow type readAt createdAt -_id")
      .limit(limit)
      .populate("actor", "publicId username avatar settings.avatarColor -_id")
      .lean();
  }

  if (type === "started_following") {
    notifications = await this.find({
      recipient: userId,
      type,
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .select("actor follow type readAt createdAt -_id")
      .limit(limit)
      .populate("actor", "publicId username avatar settings.avatarColor -_id")
      .lean();
  }

  return notifications;
};

// Helps queries scoped by recipient and ordered by creation time.
notificationSchema.index({
  recipient: 1,
  createdAt: -1,
});

// Allows the worker to find due emails without scanning every notification.
notificationSchema.index({ emailStatus: 1, emailNextAttemptAt: 1 });

const Notification = mongoose.model("Notification", notificationSchema);

export default Notification;
