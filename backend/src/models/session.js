import mongoose from "mongoose";
import { createHash, randomBytes } from "node:crypto";
import { type } from "node:os";

const SESSION_DURATION = 7 * 24 * 60 * 60 * 1000;

function generateRefreshToken() {
  // 32 bytes = 256 bits of cryptographically secure randomness
  return randomBytes(32).toString("base64url");
}

function hashRefreshToken(token) {
  // Store a fixed-size digest, not the bearer token itself. An exact hash
  // lookup later proves possession of the raw token sent in the cookie.
  return createHash("sha256").update(token).digest("hex");
}

const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    userAgent: {
      type: String,
      maxlength: 500,
      default: null,
    },
    reauthenticatedAt: {
      type: Date,
      default: null,
    },
    failedReauthAttempts: {
      type: Number,
      default: 0,
    },
    firstFailedReauthAt: { type: Date, default: null },
    reauthLockedUntil: { type: Date, default: null },
  },
  {
    timestamps: true,
  },
);

sessionSchema.statics.createForUser = async function (
  userId,
  userAgent = null,
) {
  const refreshToken = generateRefreshToken();

  const session = await this.create({
    user: userId,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: new Date(Date.now() + SESSION_DURATION),
    userAgent: userAgent?.slice(0, 500) ?? null,
  });

  // Return the raw value exactly once so the router can set the cookie.
  return { refreshToken, sessionId: session._id };
};

sessionSchema.statics.findByToken = function (refreshToken) {
  if (typeof refreshToken !== "string" || refreshToken.length > 512) {
    return null;
  }

  // Both conditions must match: the stored token hash and a future expiry.
  // $gt means "greater than"; populate replaces the user ID with its User doc.
  // Related filters: $gte includes equality, $lt/$lte test earlier dates,
  // $ne excludes a value, and $in matches any value in an array.
  return this.findOne({
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: { $gt: new Date() },
  }).populate("user");
};

sessionSchema.statics.revokeToken = function (refreshToken) {
  if (typeof refreshToken !== "string" || refreshToken.length > 512) {
    return null;
  }

  // Remove the one session with this exact token hash; no raw token is stored.
  return this.deleteOne({
    tokenHash: hashRefreshToken(refreshToken),
  });
};

sessionSchema.statics.revokeAllForUser = function (userId) {
  // deleteMany removes all of this user's sessions, for example on sign-out-all.
  return this.deleteMany({ user: userId });
};

// TTL removes expired documents eventually, not necessarily at the exact
// expiry moment; findByToken also checks $gt so stale tokens cannot be used.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Session = mongoose.model("Session", sessionSchema);

export default Session;
