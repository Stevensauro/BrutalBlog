import multer from "multer";
import express from "express";
import mongoose from "mongoose";

import User, { VERIFICATION_RESEND_COOLDOWN_MS } from "../models/user.js";
import Follow from "../models/follow.js";

import {
  checkAuth,
  clearCookies,
  optionalAuth,
  requireRecentReauth,
} from "../util/auth.js";

import { uploadAvatar, deleteAvatar, deleteBlogImage } from "../util/user.js";
import { emailVerificationReady, sendVerificationEmail } from "../util/email.js";

import {
  validateNewPassword,
  validateEmailChange,
  validatePrivacySettings,
  validateProfileSettings,
} from "../util/validation.js";

import Notification from "../models/notification.js";
import Session from "../models/session.js";

export const router = express.Router();

// Private connection lists are visible only to their owner or an accepted follower.
// Check this on the API, not just in the profile page's query settings.
async function canViewConnections(user, viewer) {
  if (user.settings?.profileVisibility === "public") return true;
  if (!viewer) return false;
  if (viewer._id.equals(user._id)) return true;

  return Boolean(
    await Follow.exists({
      follower: viewer._id,
      followed: user._id,
      status: "accepted",
    }),
  );
}

// CHANGED: Reject malformed public IDs before Mongoose tries to cast them.
router.param("publicId", (req, res, next, publicId) => {
  if (!mongoose.isObjectIdOrHexString(publicId)) {
    return res.status(404).json({ message: "User not found." });
  }

  return next();
});

const upload = multer({
  limits: {
    fileSize: 5 * 1024 * 1024, //size in bytes -> 1mb
  },
  fileFilter(req, file, cb) {
    if (!file.originalname.match(/\.(jpg|jpeg|png|webp|jfif)$/)) {
      return cb(new Error("Please upload a supported image file")); //Error
    }

    cb(undefined, true); //File accepted
    //cb(undefined, false) //File silently not accepted
  },
});

router.get("/search", async (req, res, next) => {
  try {
    const { q: term, cursor } = req.query;

    // Bound public searches and reject query objects/arrays before regex use.
    if (
      typeof term !== "string" ||
      term.trim().length < 2 ||
      term.trim().length > 40
    ) {
      return res.status(400).json({ message: "Search 2 to 40 characters." });
    }

    // A cursor is the last displayed username, never an object or array.
    if (
      cursor !== undefined &&
      (typeof cursor !== "string" || cursor.length < 1 || cursor.length > 20)
    ) {
      return res.status(400).json({ message: "Invalid search cursor." });
    }

    const page = await User.searchProfiles(term.trim(), cursor);
    return res.status(200).json(page);
  } catch (error) {
    return next(error);
  }
});

router.get("/profile/:publicId", optionalAuth, async (req, res, next) => {
  try {
    const user = await User.findProfile(req.params.publicId);

    if (!user) {
      // 404 keeps a missing account out of the frontend's 401 refresh flow.
      return res.status(404).json({ message: "User not found." });
    }

    const viewer = req.user || null;

    const isOwner = Boolean(viewer && viewer._id.equals(user._id));

    if (isOwner) {
      user.canViewProfile = isOwner;
      delete user._id;
      return res.status(200).json({ user });
    }

    const relationship = viewer
      ? await Follow.getRelationship({
          viewerId: viewer._id,
          profileUserId: user._id,
        })
      : {
          followStatus: null,
          followsYou: false,
        };

    const canViewProfile =
      user.profileVisibility === "public" ||
      relationship.followStatus === "accepted";

    // The model has no viewer context; hide private fields only after authorization.
    if (!canViewProfile) {
      delete user.hobbies;
      delete user.favouriteTopics;
    }

    delete user._id;
    Object.assign(user, relationship, { canViewProfile });

    return res.status(200).json({ user });
  } catch (error) {
    return next(error);
  }
});

router.get("/:publicId/following", optionalAuth, async (req, res, next) => {
  try {
    const user = await User.findOne({ publicId: req.params.publicId })
      .select("_id settings.profileVisibility")
      .lean();

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    if (!(await canViewConnections(user, req.user))) {
      return res.status(403).json({ message: "Profile is private." });
    }

    const { page, limit } = req.query;

    const users = await Follow.getFollowing({ userId: user._id, page, limit });

    return res.status(200).json({ users });
  } catch (error) {
    return next(error);
  }
});

router.get("/:publicId/followers", optionalAuth, async (req, res, next) => {
  try {
    const user = await User.findOne({ publicId: req.params.publicId })
      .select("_id settings.profileVisibility")
      .lean();

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    if (!(await canViewConnections(user, req.user))) {
      return res.status(403).json({ message: "Profile is private." });
    }

    const { page, limit } = req.query;

    const users = await Follow.getFollowers({ userId: user._id, page, limit });

    return res.status(200).json({ users });
  } catch (error) {
    return next(error);
  }
});

router.get("/comment/mentions", checkAuth, async (req, res, next) => {
  try {
    const at = req.query.q ?? "";

    if (typeof at !== "string" || at.length > 20) {
      return res.status(400).json({ message: "Invalid mention search." });
    }

    const usersAt = await User.getAt({
      at: at.trim(),
      viewerId: req.user._id,
      limit: 5,
    });

    return res.status(200).json({ usersAt });
  } catch (error) {
    return next(error);
  }
});

// The header refreshes this small snapshot when a tab regains focus, so
// profile changes made in another browser reach its local UI state.
router.get("/me/global", checkAuth, (req, res) => {
  return res.status(200).json({ user: req.user.getGlobalData() });
});

router.get("/me", checkAuth, async (req, res, next) => {
  try {
    const profileData = req.user.getProfileData();
    const posts = await req.user.getPosts({ page: 1, limit: 10 });

    const user = { ...profileData, ...posts };

    return res.status(200).json({ user });
  } catch (error) {
    return next(error);
  }
});

router.get("/me/settings/privacy", checkAuth, async (req, res, next) => {
  try {
    const settings = await req.user.getPrivacySettings();

    return res.status(200).json({ settings });
  } catch (error) {
    return next(error);
  }
});

router.get("/me/settings/profile", checkAuth, async (req, res, next) => {
  try {
    const settings = await req.user.getProfileSettings();

    return res.status(200).json({ settings });
  } catch (error) {
    return next(error);
  }
});

router.get(
  "/me/settings/security",
  checkAuth,
  requireRecentReauth,
  async (req, res, next) => {
    try {
      const settings = await req.user.getSecuritySettings();

      return res.status(200).json({ settings });
    } catch (error) {
      return next(error);
    }
  },
);

router.get("/me/posts", checkAuth, async (req, res, next) => {
  try {
    const posts = await req.user.getPosts({ page: 1, limit: 10 });

    return res.status(200).json({ user: { posts } });
  } catch (error) {
    return next(error);
  }
});

router.get("/me/notifications/activity", checkAuth, async (req, res, next) => {
  const { page, limit } = req.query;
  try {
    const notifications = await Notification.getActivityNotifications({
      userId: req.user._id,
      page,
      limit,
    });

    return res.status(200).json({ notifications });
  } catch (error) {
    return next(error);
  }
});

router.get("/me/notifications/requests", checkAuth, async (req, res, next) => {
  const { page, limit } = req.query;
  try {
    const notifications = await Notification.getTypeNotifications({
      userId: req.user._id,
      type: "follow_request",
      page,
      limit,
    });

    return res.status(200).json({ notifications });
  } catch (error) {
    return next(error);
  }
});

router.get(
  "/me/notifications/unread-count",
  checkAuth,
  async (req, res, next) => {
    try {
      // Count all unread notifications and unread follow requests independently.
      // The request count powers the Requests tab without loading its list.
      const unreadFilter = { recipient: req.user._id, readAt: null };
      const [unread, unreadRequests] = await Promise.all([
        Notification.countDocuments(unreadFilter),
        Notification.countDocuments({ ...unreadFilter, type: "follow_request" }),
      ]);

      return res.status(200).json({ unread, unreadRequests });
    } catch (error) {
      return next(error);
    }
  },
);

router.get("/me/avatar", async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user || !user.avatar) throw new Error();

    res.set("Content-Type", "image/webp");
    res.send(user.avatar);
  } catch (error) {
    res.status(404).send();
  }
});

router.post("/:publicId/follow", checkAuth, async (req, res, next) => {
  try {
    const followedUser = await User.findOne({
      publicId: req.params.publicId,
    }).select("_id settings.profileVisibility");

    if (!followedUser) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    if (req.user._id.equals(followedUser._id)) {
      return res.status(400).json({
        message: "You cannot follow yourself.",
      });
    }

    // ADDED: The target user's settings determine the status.
    const status =
      followedUser.settings.profileVisibility === "private"
        ? "pending"
        : "accepted";

    const follow = await Follow.followUser({
      followerId: req.user._id,
      followedId: followedUser._id,
      status,
    });

    if (follow.status === "pending") {
      await Notification.createForUser({
        recipientId: follow.followed,
        actorId: follow.follower,
        type: "follow_request",
        followId: follow._id,
      });
    }

    if (follow.status === "accepted") {
      await Notification.createForUser({
        recipientId: follow.followed,
        actorId: follow.follower,
        type: "new_follower",
      });

      await Notification.createForUser({
        recipientId: follow.follower,
        actorId: follow.followed,
        type: "started_following",
      });
    }

    return res.status(201).json({
      status: follow.status,
      isFollowing: follow.status === "accepted",
      isPending: follow.status === "pending",
    });
  } catch (error) {
    return next(error);
  }
});

router.patch(
  "/me/avatar",
  checkAuth,
  upload.single("avatar"),
  uploadAvatar,
  async (req, res, next) => {
    try {
      const { public_id, secure_url } = req.uploadResponse;
      const previousPublicId = req.user.avatar?.publicId;

      // Keep the old Cloudinary image until MongoDB points to the new one.
      req.user.avatar = { publicId: public_id, url: secure_url };
      await req.user.save();

      if (previousPublicId && previousPublicId !== public_id) {
        try {
          const result = await deleteAvatar(previousPublicId);

          if (!["ok", "not found"].includes(result.result)) {
            console.warn(
              "Old avatar deletion was not confirmed:",
              result.result,
            );
          }
        } catch (cleanupError) {
          // The new avatar is already saved, so cleanup failure must not
          // turn a successful upload into a failed response.
          console.error("Could not delete old avatar:", cleanupError);
        }
      }

      return res.status(200).json({ avatar: req.user.avatar });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/me/notifications/:notificationId/read",
  checkAuth,
  async (req, res, next) => {
    const notificationId = req.params.notificationId;
    const userId = req.user._id;

    try {
      await Notification.readNotification({
        notificationId,
        userId,
      });

      return res.status(201).json({ read: "notification has been read" });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch("/me/notifications/readAll", checkAuth, async (req, res, next) => {
  const userId = req.user._id;

  try {
    await Notification.readAllNotifications({
      userId,
    });

    return res.status(201).json({ read: "All notifications have been read" });
  } catch (error) {
    return next(error);
  }
});

router.patch(
  "/follow-requests/:requestId/accept",
  checkAuth,
  async (req, res, next) => {
    try {
      const follow = await Follow.acceptRequest({
        requestId: req.params.requestId,
        followedUserId: req.user._id,
      });

      if (!follow) {
        return res.status(404).json({
          message: "Pending follow request not found.",
        });
      }

      return res.status(200).json({
        status: follow.status,
      });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/follow-requests/:requestId/deny",
  checkAuth,
  async (req, res, next) => {
    try {
      if (!mongoose.isObjectIdOrHexString(req.params.requestId)) {
        return res.status(404).json({ message: "Pending follow request not found." });
      }

      // All fields must match, so a user can only deny a pending request
      // addressed to them. deleteOne removes at most one matching document.
      const { deletedCount } = await Follow.deleteOne({
        _id: req.params.requestId,
        followed: req.user._id,
        status: "pending",
      });

      // A non-recipient must not delete the request's notification by knowing its ID.
      if (!deletedCount) {
        return res.status(404).json({ message: "Pending follow request not found." });
      }

      // Delete only this recipient's notification for the denied request.
      await Notification.deleteOne({
        type: "follow_request",
        follow: req.params.requestId,
        recipient: req.user._id,
      });

      return res.status(200).json({
        message: "request denied successfully",
      });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/me/settings/privacy",
  checkAuth,
  validatePrivacySettings,
  async (req, res, next) => {
    try {
      // Reject an empty PATCH or a body containing only unsupported fields.
      if (Object.keys(req.validatedBody).length === 0) {
        return res.status(400).json({
          message: "Provide at least one privacy setting.",
        });
      }

      const { settings, changed } = await req.user.updateSettings(
        req.validatedBody,
        "privacy",
      );

      return res.status(200).json({
        message: changed
          ? "Privacy settings updated successfully."
          : "Privacy settings were already up to date.",
        settings,
        changed,
      });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/me/settings/profile",
  checkAuth,
  validateProfileSettings,
  async (req, res, next) => {
    try {
      // Reject an empty PATCH or a body containing only unsupported fields.
      if (Object.keys(req.validatedBody).length === 0) {
        return res.status(400).json({
          message: "Provide at least one profile setting.",
        });
      }

      const { settings, changed } = await req.user.updateSettings(
        req.validatedBody,
        "profile",
      );

      return res.status(200).json({
        message: changed
          ? "Profile settings updated successfully."
          : "Profile settings were already up to date.",
        settings,
        changed,
      });
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/me/email-change",
  checkAuth,
  requireRecentReauth,
  validateEmailChange,
  async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    try {
      const email = req.validatedBody.email;
      if (email === req.user.email) {
        return res.status(422).json({
          message: "This is already your current email address.",
          errors: [
            {
              field: "email",
              message: "This is already your current email address.",
            },
          ],
        });
      }

      // Check early for useful feedback; the unique index checks again when
      // the confirmation link actually moves the address onto this account.
      if (await User.exists({ email })) {
        return res.status(409).json({
          message: "Email is already in use.",
          errors: [{ field: "email", message: "Email is already in use." }],
        });
      }

      if (!emailVerificationReady()) {
        return res.status(503).json({
          message: "Email confirmation is temporarily unavailable.",
        });
      }

      const issued = await User.beginEmailChange(req.user._id, email);
      if (!issued) {
        const latest = await User.findById(req.user._id).select(
          "+emailChangeSentAt",
        );
        const retryAt =
          (latest?.emailChangeSentAt?.getTime() ?? Date.now()) +
          VERIFICATION_RESEND_COOLDOWN_MS;
        const retryAfter = Math.max(1, Math.ceil((retryAt - Date.now()) / 1000));
        res.set("Retry-After", String(retryAfter));
        return res.status(429).json({
          message: "Please wait before requesting another email change.",
        });
      }

      try {
        await sendVerificationEmail({
          email,
          username: issued.user.username,
          token: issued.token,
        });
      } catch {
        // The old email still works. Keep the cooldown in case delivery timed
        // out after the provider accepted the message; a later retry rotates it.
        return res.status(503).json({
          message: "Could not send the confirmation email. Your current email still works; try again later.",
        });
      }

      return res.status(202).json({
        message: "Check the new address for a confirmation link. Your current email still works until you confirm.",
        pendingEmail: email,
      });
    } catch (error) {
      return next(error);
    }
  },
);

router.patch(
  "/me/password",
  checkAuth,
  requireRecentReauth,
  validateNewPassword,
  async (req, res, next) => {
    const { currentPassword, newPassword, confirmNewPassword } =
      req.validatedBody;
    try {
      if (newPassword !== confirmNewPassword)
        return res.status(401).json({
          message: "Make sure new password matches confirm new password",
        });

      // Reject an empty PATCH or a body containing only unsupported fields.
      const isMatch = await req.user.reauthenticateUser(currentPassword);

      if (!isMatch) {
        return res.status(401).json({ message: "Invalid current password." });
      }

      req.user.password = newPassword;
      await req.user.save();

      return res.status(200).json({
        message: "Password updated successfully",
      });
    } catch (error) {
      return next(error);
    }
  },
);

router.delete("/:publicId/follow", checkAuth, async (req, res, next) => {
  try {
    // Convert the public profile ID into the user's internal _id for Follow.
    const targetUser = await User.findOne({
      publicId: req.params.publicId,
    }).select("_id");

    if (!targetUser) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    // Only the signed-in follower's relationship with this target can match.
    // findOneAndDelete returns the removed document (or null) so its ID can
    // be used for linked notification cleanup.
    const removedFollow = await Follow.findOneAndDelete({
      follower: req.user._id,
      followed: targetUser._id,
    });

    if (removedFollow) {
      // Delete any pending-request notifications tied to the removed follow.
      await Notification.deleteMany({
        type: "follow_request",
        follow: removedFollow._id,
      });
    }

    return res.status(200).json({
      followStatus: null,
      removed: Boolean(removedFollow),
    });
  } catch (error) {
    return next(error);
  }
});

router.delete("/me/avatar", checkAuth, async (req, res, next) => {
  try {
    // Use the authenticated user's stored ID, never a browser-provided ID.
    const previousPublicId = req.user.avatar?.publicId;

    // Save first so a database failure cannot leave a deleted image
    // referenced by the user document.
    if (previousPublicId) {
      req.user.avatar = null;
      await req.user.save();

      try {
        const result = await deleteAvatar(previousPublicId);
        if (!["ok", "not found"].includes(result.result)) {
          console.warn("Avatar deletion was not confirmed:", result.result);
        }
      } catch (cleanupError) {
        // The profile no longer references the image; log cleanup failure.
        console.error("Could not delete avatar from Cloudinary:", cleanupError);
      }
    }

    return res.status(200).json({ avatar: null });
  } catch (error) {
    return next(error);
  }
});

router.delete("/me", checkAuth, requireRecentReauth, async (req, res, next) => {
  try {
    // Capture Cloudinary's public ID before deleting the user document.
    const avatarPublicId = req.user.avatar?.publicId;
    const postImagePublicIds = await req.user.deleteAccount();
    clearCookies({ res });

    // Cloudinary is outside the MongoDB transaction. A failed asset cleanup
    // must not turn a committed account deletion into a misleading 500.
    let avatarCleanupPending = false;
    if (avatarPublicId) {
      try {
        const result = await deleteAvatar(avatarPublicId);
        if (!["ok", "not found"].includes(result.result)) {
          avatarCleanupPending = true;
          console.error("Avatar cleanup was not confirmed:", avatarPublicId);
        }
      } catch (cleanupError) {
        avatarCleanupPending = true;
        console.error("Avatar cleanup failed:", avatarPublicId, cleanupError);
      }
    }

    // Post images were collected inside the committed MongoDB transaction.
    // Delete only those recorded Cloudinary IDs, not URLs supplied by a client.
    let postImageCleanupPending = false;
    for (const publicId of postImagePublicIds) {
      try {
        const result = await deleteBlogImage(publicId);
        if (!["ok", "not found"].includes(result.result)) {
          postImageCleanupPending = true;
          console.error("Post image cleanup was not confirmed:", publicId);
        }
      } catch (cleanupError) {
        postImageCleanupPending = true;
        console.error("Post image cleanup failed:", publicId, cleanupError);
      }
    }

    return res.status(200).json({
      message: "Account deleted.",
      isCurrentSession: true,
      avatarCleanupPending,
      postImageCleanupPending,
    });
  } catch (error) {
    return next(error);
  }
});

router.delete(
  "/me/session/:sessionId",
  checkAuth,
  requireRecentReauth,
  async (req, res, next) => {
    const sessionId = req.params.sessionId;

    if (!mongoose.isObjectIdOrHexString(sessionId)) {
      return res.status(404).json({ message: "Session not found." });
    }

    try {
      const session = await Session.findOneAndDelete({
        _id: sessionId,
        user: req.user._id,
      });

      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }

      const isCurrentSession = session._id.equals(req.session._id);

      if (isCurrentSession) {
        clearCookies({ res });
        return res.status(200).json({
          message: "session deleted successfully",
          isCurrentSession,
        });
      }

      return res.status(200).json({ message: "session deleted successfully" });
    } catch (error) {
      return next(error);
    }
  },
);
