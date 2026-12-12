import express from "express";

import User from "../models/user.js";
import Session from "../models/session.js";
import { emailVerificationReady, sendVerificationEmail } from "../util/email.js";

import { checkAuth, clearCookies, requireRecentReauth } from "../util/auth.js";
import {
  validateLogin,
  validateReauth,
  validateSignup,
  validateVerificationToken,
  validateResendVerification,
} from "../util/validation.js";

const isProduction = process.env.NODE_ENV === "production";

const secureCookieConfig = {
  httpOnly: true,
  secure: isProduction,
  sameSite: "strict",
  path: `/api/auth`,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

const hasSessionCookieConfig = {
  httpOnly: false, // Accessible via JavaScript document.cookie
  path: "/",
  secure: isProduction,
  sameSite: "strict",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export const router = express.Router();

router.get("/refresh", async (req, res) => {
  const refreshToken = req.cookies.refreshToken;
  const session = await Session.findByToken(refreshToken);

  res.set("Cache-Control", "no-store");

  if (!session || !session.user || !session.user.isEmailVerified()) {
    // A stale session must not bypass email verification.
    clearCookies({ res });
    return res.status(401).json({ message: "Invalid session" });
  }

  try {
    const accessToken = session.user.generateAccessToken(session._id);
    return res.json({ user: session.user.getGlobalData(), accessToken });
  } catch (err) {
    clearCookies({ res });
    return res
      .status(401)
      .json({ message: "Invalid or expired refresh token" });
  }
});

router.post("/signup", validateSignup, async (req, res, next) => {
  const hasRefreshToken = req.cookies?.refreshToken;
  res.set("Cache-Control", "no-store");

  try {
    if (!emailVerificationReady()) {
      return res.status(503).json({ message: "Email verification is temporarily unavailable." });
    }

    if (hasRefreshToken) {
      const session = await Session.findByToken(hasRefreshToken);

      if (session?.user) {
        return res.status(409).json({
          message:
            "You are already signed in. Log out before creating another account.",
        });
      }

      clearCookies({ res });
    }

    const user = new User(req.validatedBody);
    // The raw token goes only into the email; MongoDB stores its hash.
    const verificationToken = user.prepareEmailVerification();
    await user.save();

    try {
      await sendVerificationEmail({
        email: user.email,
        username: user.username,
        token: verificationToken,
      });
    } catch {
      // Keep the unverified account so a later resend can complete signup.
      return res.status(503).json({
        message: "Account created, but we could not send the email. Please try again later.",
        verificationRequired: true,
      });
    }

    // No session, access token, or auth cookie exists until verification.
    return res.status(201).json({
      message: "Check your email to verify your account before logging in.",
      verificationRequired: true,
    });
  } catch (err) {
    return next(err);
  }
});

router.post("/verify-email", validateVerificationToken, async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  try {
    const user = await User.verifyEmailToken(req.validatedBody.token);
    if (user) {
      return res.json({
        kind: "signup",
        message: "Email verified. You can log in now.",
      });
    }

    // The same template/link also confirms a pending email change. The model
    // swaps addresses only after this one-use token has been presented.
    const changedUser = await User.confirmEmailChangeToken(req.validatedBody.token);
    if (changedUser) {
      return res.json({
        kind: "email-change",
        message: "Your new email address is confirmed and saved.",
      });
    }

    return res.status(400).json({
      message: "This verification link is invalid or has expired.",
    });
  } catch (err) {
    return next(err);
  }
});

router.post("/resend-verification", validateResendVerification, async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!emailVerificationReady()) {
    return res.status(503).json({ message: "Email verification is temporarily unavailable." });
  }

  try {
    const issued = await User.issueEmailVerificationAgain(req.validatedBody.email);
    if (issued) {
      try {
        await sendVerificationEmail({
          email: issued.user.email,
          username: issued.user.username,
          token: issued.token,
        });
      } catch {
        // Do not reveal whether this address has an account; delivery can be
        // retried after the database-enforced cooldown.
        console.error("Verification email delivery failed.");
      }
    }

    // Use the same response body for unknown, verified, and rate-limited
    // addresses so the API does not directly disclose account existence.
    return res.status(202).json({
      message: "If this account needs verification, check your email shortly.",
    });
  } catch (err) {
    return next(err);
  }
});

router.post("/login", validateLogin, async (req, res, next) => {
  const { email, password } = req.validatedBody;
  res.set("Cache-Control", "no-store");

  try {
    const user = await User.findByCredentials(email, password);

    if (!user.isEmailVerified()) {
      return res.status(403).json({
        code: "EMAIL_NOT_VERIFIED",
        message: "Verify your email before logging in.",
      });
    }

    const previousRefreshToken = req.cookies?.refreshToken;

    if (previousRefreshToken) {
      await Session.revokeToken(previousRefreshToken);
    }

    const { refreshToken, sessionId } = await Session.createForUser(
      user._id,
      req.get("user-agent"),
    );

    const accessToken = user.generateAccessToken(sessionId);

    res.cookie("refreshToken", refreshToken, secureCookieConfig);
    res.cookie("has_session", "true", hasSessionCookieConfig);

    return res.status(200).send({ user: user.getGlobalData(), accessToken });
  } catch (err) {
    return next(err);
  }
});

const REAUTH_WINDOW_MS = 15 * 60 * 1000;
const REAUTH_MAX_ATTEMPTS = 5;

// Reserve one attempt using the current database values, not req.session.

async function reserveReauthAttempt(sessionId, userId) {
  for (let retry = 0; retry < 5; retry++) {
    const now = new Date();
    const session = await Session.findOne({
      _id: sessionId,
      user: userId,
      expiresAt: { $gt: now },
    });

    if (!session) return { status: "invalid" };

    const lockedUntil = session.reauthLockedUntil?.getTime();

    if (lockedUntil && lockedUntil > now.getTime()) {
      return {
        status: "locked",
        retryAfter: Math.ceil((lockedUntil - now.getTime()) / 1000),
      };
    }

    const firstFailure = session.firstFailedReauthAt?.getTime();
    const startNewWindow =
      !firstFailure ||
      now.getTime() - firstFailure >= REAUTH_WINDOW_MS ||
      Boolean(lockedUntil); // An expired lock starts a new window.

    if (
      !startNewWindow &&
      session.failedReauthAttempts >= REAUTH_MAX_ATTEMPTS
    ) {
      return { status: "locked", retryAfter: 1 };
    }

    // These expected values make the update fail if another request changed
    // this session between our read and write. We then retry with fresh data.
    const filter = {
      _id: session._id,
      user: userId,
      expiresAt: { $gt: now },
      failedReauthAttempts:
        (session.failedReauthAttempts ?? 0) === 0
          ? { $in: [0, null] }
          : session.failedReauthAttempts,
      firstFailedReauthAt: session.firstFailedReauthAt ?? null,
      reauthLockedUntil: session.reauthLockedUntil ?? null,
    };

    const update = startNewWindow
      ? {
          $set: {
            failedReauthAttempts: 1,
            firstFailedReauthAt: now,
            reauthLockedUntil: null,
          },
        }
      : { $inc: { failedReauthAttempts: 1 } };

    const reserved = await Session.findOneAndUpdate(filter, update, {
      returnDocument: "after",
    });

    if (reserved) return { status: "reserved", session: reserved };
  }

  // Heavy concurrent activity: do not check a password without a reservation.
  return { status: "locked", retryAfter: 1 };
}

router.post("/reauth", validateReauth, checkAuth, async (req, res, next) => {
  const { password } = req.validatedBody;

  try {
    const cookieSession = await Session.findByToken(req.cookies?.refreshToken);

    if (
      !cookieSession ||
      String(cookieSession._id) !== req.token.sid ||
      String(cookieSession?.user?._id) !== String(req.user._id)
    ) {
      return res.status(401).json({ message: "Invalid session." });
    }

    const attempt = await reserveReauthAttempt(cookieSession._id, req.user._id);

    if (attempt.status === "invalid") {
      return res.status(401).json({ message: "Invalid session." });
    }

    if (attempt.status === "locked") {
      res.set("Retry-After", String(attempt.retryAfter));
      return res.status(429).json({
        message: "Too many attempts. Try again later.",
      });
    }

    const reserved = attempt.session;
    const isMatch = await req.user.reauthenticateUser(password);

    if (!isMatch) {
      if (reserved.failedReauthAttempts >= REAUTH_MAX_ATTEMPTS) {
        const locked = await Session.updateOne(
          {
            _id: reserved._id,
            user: req.user._id,
            expiresAt: { $gt: new Date() },
            firstFailedReauthAt: reserved.firstFailedReauthAt,
            failedReauthAttempts: { $gte: REAUTH_MAX_ATTEMPTS },
          },
          {
            $set: {
              reauthLockedUntil: new Date(Date.now() + REAUTH_WINDOW_MS),
            },
          },
        );

        if (locked.matchedCount) {
          res.set("Retry-After", String(REAUTH_WINDOW_MS / 1000));
          return res.status(429).json({
            message: "Too many attempts. Try again later.",
          });
        }
      }

      return res.status(401).json({ message: "Invalid password." });
    }

    const updated = await Session.updateOne(
      {
        _id: reserved._id,
        user: req.user._id,
        expiresAt: { $gt: new Date() },
        firstFailedReauthAt: reserved.firstFailedReauthAt,
      },
      {
        $set: {
          failedReauthAttempts: 0,
          firstFailedReauthAt: null,
          reauthLockedUntil: null,
          reauthenticatedAt: new Date(),
        },
      },
    );

    if (!updated.matchedCount) {
      return res.status(401).json({ message: "Invalid session." });
    }

    return res.status(200).json({ message: "Reauthenticated successfully" });
  } catch (err) {
    return next(err);
  }
});

router.post("/logout", async (req, res) => {
  try {
    // 1. Extract refresh token from HttpOnly cookies (requires cookie-parser)
    const refreshToken = req.cookies?.refreshToken;

    // 2. If a token exists, remove it from the database
    if (refreshToken) {
      await Session.revokeToken(refreshToken);
      clearCookies({ res });
    }
  } catch (error) {
    console.error("Database error during logout token cleanup:", error);
    // Log the error, but DO NOT block cookie clearance
  } finally {
    // 3. ALWAYS clear browser cookies and return 200
    clearCookies({ res });
    return res.status(200).json({ message: "Logged out successfully" });
  }
});

router.post("/logoutAll", checkAuth, requireRecentReauth, async (req, res, next) => {
  try {
    await Session.revokeAllForUser(req.user._id);
    clearCookies({ res });
    res
      .status(200)
      .json({ message: "Logged out successfully", isCurrentSession: true });
  } catch (err) {
    return next(err);
  }
});
