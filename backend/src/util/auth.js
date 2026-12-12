import jwt from "jsonwebtoken";

import { NotAuthError } from "./errors.js";

import User from "../models/user.js";
import Session from "../models/session.js";

const isProduction = process.env.NODE_ENV === "production";
const SUDO_TOKEN_SECRET = process.env.SUDO_TOKEN_SECRET;

export const generateSudoToken = (userId) => {
  return jwt.sign({ userId, isSudo: true }, SUDO_TOKEN_SECRET, {
    expiresIn: "5m",
  });
};

export function validateJSONAccessToken(token) {
  if (!token) {
    throw new Error("no json token was included");
  }

  return jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
}

export const clearCookies = ({ res }) => {
  if (!res) {
    throw new Error("No response object was included");
  }

  res.clearCookie("refreshToken", {
    path: "/api/auth",
    httpOnly: true,
    secure: isProduction,
    sameSite: "strict",
  });

  res.clearCookie("has_session", {
    path: "/", // Matches default root path used when setting has_session
    httpOnly: false,
    secure: isProduction,
    sameSite: "strict",
  });
};

export const optionalAuth = async (req, res, next) => {
  const authorization = req.get("Authorization");

  // ADDED: Guests may view public profiles.
  if (!authorization) {
    return next();
  }

  const [scheme, token] = authorization.split(" ");

  if (scheme !== "Bearer" || !token) {
    return next(new NotAuthError("Not authenticated."));
  }

  try {
    const validatedToken = validateJSONAccessToken(token);

    const session = await Session.findOne({
      _id: validatedToken.sid,
      user: validatedToken._id,
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      return next(new NotAuthError("Not authenticated."));
    }

    const user = await User.findById(validatedToken._id);

    // Existing access tokens are not enough if verification is still pending.
    if (!user || !user.isEmailVerified()) {
      return next(new NotAuthError("Not authenticated."));
    }

    // ADDED: This is the trusted viewer identity.
    req.user = user;

    return next();
  } catch {
    return next(new NotAuthError("Not authenticated."));
  }
};

const checkAuthMiddleware = async (req, res, next) => {
  res.set("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    return next();
  }

  if (!req.headers.authorization) {
    return next(new NotAuthError("Not authenticated."));
  }

  const authFragments = req.headers.authorization.split(" ");
  if (authFragments.length !== 2) {
    return next(new NotAuthError("Not authenticated."));
  }

  const accessToken = authFragments[1];

  try {
    const validatedToken = validateJSONAccessToken(accessToken);

    const session = await Session.findOne({
      _id: validatedToken.sid,
      user: validatedToken._id,
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      return next(new NotAuthError("Not authenticated."));
    }

    const user = await User.findById(validatedToken._id);

    // Recheck database state on every protected request, not just at login.
    if (!user || !user.isEmailVerified()) {
      return next(new NotAuthError("Not authenticated."));
    }

    req.session = session;
    req.token = validatedToken;
    req.user = user;
    return next();
  } catch (error) {
    return next(new NotAuthError("Not authenticated."));
  }
  next();
};

export function requireRecentReauthMiddleware(req, res, next) {
  const reauthenticatedAt = req.session.reauthenticatedAt?.getTime();
  const now = Date.now();

  if (
    !reauthenticatedAt ||
    reauthenticatedAt > now ||
    now - reauthenticatedAt > 5 * 60 * 1000
  ) {
    return res.status(403).json({
      code: "REAUTH_REQUIRED",
      message: "Please reauthenticate to continue.",
    });
  }

  next();
}

export {
  checkAuthMiddleware as checkAuth,
  requireRecentReauthMiddleware as requireRecentReauth,
};
