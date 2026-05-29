import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import { isDbConnected } from "../config/db.js";

// Initialize global storage fallbacks
global.memoryUsers = global.memoryUsers || new Map();
global.memoryReviews = global.memoryReviews || [];
global.memoryResetTokens = global.memoryResetTokens || new Map();

export const requireAuth = async (req, _res, next) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";

    if (!token) {
      const error = new Error("Authentication required.");
      error.statusCode = 401;
      throw error;
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET || "dev-only-secret-change-me");

    if (isDbConnected()) {
      // MongoDB path
      const user = await User.findById(payload.userId).select("_id name email");
      if (!user) {
        const error = new Error("Invalid session. Please log in again.");
        error.statusCode = 401;
        throw error;
      }
      req.user = user;
    } else {
      // In-memory fallback
      const user = global.memoryUsers.get(payload.userId);
      if (!user) {
        const error = new Error("Invalid session. Please log in again.");
        error.statusCode = 401;
        throw error;
      }
      req.user = user;
    }

    return next();
  } catch (error) {
    if (!error.statusCode) error.statusCode = 401;
    next(error);
  }
};

export const optionalAuth = async (req, _res, next) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";

    if (!token) {
      return next();
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET || "dev-only-secret-change-me");

    if (isDbConnected()) {
      const user = await User.findById(payload.userId).select("_id name email");
      if (user) {
        req.user = user;
      }
    } else {
      const user = global.memoryUsers.get(payload.userId);
      if (user) {
        req.user = user;
      }
    }
    next();
  } catch {
    // Silently proceed as unauthenticated/anonymous if verification fails
    next();
  }
};
