import Notification from "../models/notification.js";
import {
  activityEmailUrls,
  emailVerificationReady,
  sendActivityEmail,
} from "../util/email.js";

const POLL_MS = 10_000;
const LOCK_MS = 2 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_PER_POLL = 10;

const actionByType = {
  follow_request: "requested to follow you",
  new_follower: "started following you",
  mention: "mentioned you in a comment",
  new_comment: "commented on your post",
  comment_reply: "replied to your comment",
  comment_like: "liked your comment",
  new_post: "published a new post",
};

function safeUsername(user, fallback) {
  // Existing username validation permits symbols. Use only plain handle
  // characters in an HTML template variable; unusual names get a safe label.
  return /^[\p{L}\p{M}\p{N}._-]{1,40}$/u.test(user?.username ?? "")
    ? user.username
    : fallback;
}

function activityPath(notification) {
  const { type, actor, comment, post, follow } = notification;

  if (type === "follow_request") {
    // A request may have been accepted or denied while waiting to send.
    return follow?.status === "pending" ? "/notifications" : null;
  }

  if (type === "new_follower") {
    return actor?.publicId
      ? `/profile/${encodeURIComponent(String(actor.publicId))}`
      : null;
  }

  if (type === "new_post") {
    if (!post?._id) return null;
    return post.author?.settings?.profileVisibility === "public"
      ? `/post/${encodeURIComponent(String(post._id))}`
      : "/notifications";
  }

  if (["mention", "new_comment", "comment_reply", "comment_like"].includes(type)) {
    if (!comment || comment.deletedAt || !comment.post?._id) return null;

    // Until post-detail authorization covers private profiles, avoid putting
    // private post links into an email that could be forwarded.
    if (comment.post.author?.settings?.profileVisibility !== "public") {
      return "/notifications";
    }

    return `/post/${encodeURIComponent(String(comment.post._id))}?comment=${encodeURIComponent(String(comment._id))}`;
  }

  // started_following is the recipient's own action and is never emailed.
  return null;
}

async function finishClaim(notification, update) {
  // Match this exact lock so a slow worker cannot overwrite a later retry's
  // result after its lease expires and another process claims the same email.
  await Notification.updateOne(
    {
      _id: notification._id,
      emailStatus: "sending",
      emailLockUntil: notification.emailLockUntil,
    },
    { $set: { ...update, emailLockUntil: null } },
  );
}

async function processOne() {
  const now = new Date();
  const notification = await Notification.findOneAndUpdate(
    {
      $or: [
        { emailStatus: "pending", emailNextAttemptAt: { $lte: now } },
        // A crashed worker leaves a lease; a later run can reclaim it.
        { emailStatus: "sending", emailLockUntil: { $lte: now } },
      ],
    },
    {
      $set: {
        emailStatus: "sending",
        emailLockUntil: new Date(now.getTime() + LOCK_MS),
      },
      $inc: { emailAttempts: 1 },
    },
    { sort: { createdAt: 1 }, returnDocument: "after" },
  );
  if (!notification) return false;

  try {
    await notification.populate([
      {
        path: "recipient",
        select: "email username emailVerificationRequired emailVerifiedAt settings.emailNotifications",
      },
      { path: "actor", select: "username publicId" },
      { path: "follow", select: "status" },
      {
        path: "comment",
        select: "post deletedAt",
        populate: {
          path: "post",
          select: "_id author",
          populate: { path: "author", select: "settings.profileVisibility" },
        },
      },
      {
        path: "post",
        select: "_id author",
        populate: { path: "author", select: "settings.profileVisibility" },
      },
    ]);

    const recipient = notification.recipient;
    // The user may have disabled email after the notification was queued.
    // A deleted, unverified, or opted-out recipient must never be emailed.
    if (
      !recipient?.email ||
      !recipient.isEmailVerified() ||
      recipient.settings?.emailNotifications !== true
    ) {
      await finishClaim(notification, { emailStatus: "skipped" });
      return true;
    }

    const path = activityPath(notification);
    const action = actionByType[notification.type];
    if (!path || !action || !notification.actor) {
      await finishClaim(notification, { emailStatus: "skipped" });
      return true;
    }

    const { activityUrl, preferencesUrl } = activityEmailUrls(path);
    // The greeting addresses the recipient; the activity sentence names the actor.
    await sendActivityEmail({
      to: recipient.email,
      username: safeUsername(recipient, "there"),
      activityMessage: `${safeUsername(notification.actor, "Someone")} ${action}.`,
      activityUrl,
      preferencesUrl,
      notificationId: String(notification._id),
    });

    await finishClaim(notification, {
      emailStatus: "sent",
      emailSentAt: new Date(),
    });
  } catch (error) {
    // Validation/auth errors are permanent; retry provider 429/5xx and network
    // errors with bounded backoff. Never include addresses or payloads in logs.
    const permanent =
      error.providerName === "invalid_idempotent_request" ||
      (error.status >= 400 &&
        error.status < 500 &&
        error.status !== 409 &&
        error.status !== 429);
    const exhausted = notification.emailAttempts >= MAX_ATTEMPTS;
    const delayMs = Math.min(15 * 60_000, 30_000 * 2 ** (notification.emailAttempts - 1));

    await finishClaim(notification, {
      emailStatus: permanent || exhausted ? "failed" : "pending",
      emailNextAttemptAt:
        permanent || exhausted ? null : new Date(Date.now() + delayMs),
    });
    console.error("Activity email delivery failed.");
  }

  return true;
}

export function startActivityEmailWorker() {
  let running = false;

  const poll = async () => {
    if (running || !emailVerificationReady()) return;
    running = true;
    try {
      for (let count = 0; count < MAX_PER_POLL; count++) {
        if (!(await processOne())) break;
      }
    } catch {
      console.error("Activity email worker could not process notifications.");
    } finally {
      running = false;
    }
  };

  // Check at startup as well as periodically. On a free host, pending records
  // remain in MongoDB while the web process sleeps and resume on its next boot.
  void poll();
  return setInterval(poll, POLL_MS);
}
