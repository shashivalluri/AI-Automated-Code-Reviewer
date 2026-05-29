import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import crypto from "crypto";
import { requireAuth } from "../middleware/auth.js";
import { User } from "../models/User.js";
import { isDbConnected } from "../config/db.js";
import { sendWelcomeEmail, sendPasswordResetEmail } from "../services/emailService.js";

const router = express.Router();

// Initialize global storage fallbacks
global.memoryUsers = global.memoryUsers || new Map();
global.memoryResetTokens = global.memoryResetTokens || new Map();

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name is required.").max(80),
  email: z.string().trim().toLowerCase().email("Valid email is required."),
  password: z.string().min(8, "Password must be at least 8 characters.")
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email is required."),
  password: z.string().min(1, "Password is required.")
});

const sanitizeUser = (user) => ({
  id: user._id || user.id,
  name: user.name,
  email: user.email
});

const signToken = (user) =>
  jwt.sign(
    { userId: String(user._id || user.id) },
    process.env.JWT_SECRET || "dev-only-secret-change-me",
    { expiresIn: "7d" }
  );

/**
 * Determine if we should use MongoDB or in-memory fallback.
 * Uses ACTUAL connection state, not just whether the env var is set.
 */
const useDatabase = () => isDbConnected();

// ─── REGISTER ─────────────────────────────────────────────────────────────────
router.post("/register", async (req, res) => {
  try {
    // Validate input
    const payload = registerSchema.parse(req.body);
    const emailLower = payload.email.toLowerCase().trim();

    if (useDatabase()) {
      // ── MongoDB path ──
      const existing = await User.findOne({ email: emailLower });
      if (existing) {
        return res.status(409).json({ message: "An account with this email already exists." });
      }

      // Hash password explicitly before saving
      const salt = await bcrypt.genSalt(12);
      const hashedPassword = await bcrypt.hash(payload.password, salt);

      const user = new User({
        name: payload.name,
        email: emailLower,
        passwordHash: hashedPassword
      });

      // Generate email verification token
      const verifyToken = user.generateVerifyToken();
      await user.save();

      console.log(`[AUTH] User registered via MongoDB: ${emailLower}`);
      sendWelcomeEmail({ name: user.name, email: user.email }).catch(console.error);
      console.log(`Email verify link (dev): /verify-email?token=${verifyToken}&email=${encodeURIComponent(user.email)}`);

      return res.status(201).json({ token: signToken(user), user: sanitizeUser(user) });
    } else {
      // ── In-memory fallback ──
      let existing = null;
      for (const u of global.memoryUsers.values()) {
        if (u.email.toLowerCase() === emailLower) {
          existing = u;
          break;
        }
      }

      if (existing) {
        return res.status(409).json({ message: "An account with this email already exists." });
      }

      const userId = "mem_" + Math.random().toString(36).slice(2, 11);
      const salt = await bcrypt.genSalt(12);
      const hashedPassword = await bcrypt.hash(payload.password, salt);
      const user = { _id: userId, name: payload.name, email: emailLower, passwordHash: hashedPassword };
      global.memoryUsers.set(userId, user);

      console.log(`[AUTH] User registered via in-memory: ${emailLower}`);
      sendWelcomeEmail({ name: payload.name, email: emailLower }).catch(console.error);

      return res.status(201).json({ token: signToken(user), user: sanitizeUser(user) });
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || "Invalid registration details." });
    }
    console.error("[AUTH] Registration error:", error.message);
    return res.status(500).json({ message: "Server error during registration. Please try again." });
  }
});

// ─── LOGIN ────────────────────────────────────────────────────────────────────
router.post("/login", async (req, res) => {
  try {
    // Validate input
    const payload = loginSchema.parse(req.body);
    const emailLower = payload.email.toLowerCase().trim();

    console.log(`[AUTH] Login attempt for: ${emailLower}`);

    if (useDatabase()) {
      // ── MongoDB path ──
      const user = await User.findOne({ email: emailLower });

      if (!user) {
        console.log(`[AUTH] Login failed - email not found in MongoDB: ${emailLower}`);
        return res.status(401).json({ message: "Email not registered" });
      }

      console.log(`[AUTH] User found in MongoDB: ${user.email}, has passwordHash: ${Boolean(user.passwordHash)}`);

      // Compare password using bcrypt directly
      const isMatch = await bcrypt.compare(payload.password, user.passwordHash);

      if (!isMatch) {
        console.log(`[AUTH] Login failed - incorrect password for: ${emailLower}`);
        return res.status(401).json({ message: "Incorrect password" });
      }

      console.log(`[AUTH] Login successful via MongoDB: ${emailLower}`);
      return res.status(200).json({ token: signToken(user), user: sanitizeUser(user) });
    } else {
      // ── In-memory fallback ──
      let user = null;
      for (const u of global.memoryUsers.values()) {
        if (u.email.toLowerCase() === emailLower) {
          user = u;
          break;
        }
      }

      if (!user) {
        console.log(`[AUTH] Login failed - email not found in memory: ${emailLower}`);
        return res.status(401).json({ message: "Email not registered" });
      }

      const isMatch = await bcrypt.compare(payload.password, user.passwordHash);

      if (!isMatch) {
        console.log(`[AUTH] Login failed - incorrect password for (memory): ${emailLower}`);
        return res.status(401).json({ message: "Incorrect password" });
      }

      console.log(`[AUTH] Login successful via in-memory: ${emailLower}`);
      return res.status(200).json({ token: signToken(user), user: sanitizeUser(user) });
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || "Invalid login details." });
    }
    console.error("[AUTH] Login error:", error.message, error.stack);
    return res.status(500).json({ message: "Server error during login. Please try again." });
  }
});

// ─── DEMO GUEST SIGN-IN ──────────────────────────────────────────────────────
router.post("/demo", async (req, res) => {
  try {
    const demoEmail = "demo@local.dev";

    if (useDatabase()) {
      let user = await User.findOne({ email: demoEmail });
      if (!user) {
        const salt = await bcrypt.genSalt(12);
        const hashedPassword = await bcrypt.hash(crypto.randomBytes(8).toString("hex"), salt);
        user = new User({ name: "Demo User", email: demoEmail, passwordHash: hashedPassword, emailVerified: true });
        await user.save();
      }
      return res.json({ token: signToken(user), user: sanitizeUser(user) });
    } else {
      let user = null;
      for (const u of global.memoryUsers.values()) {
        if (u.email.toLowerCase() === demoEmail) {
          user = u;
          break;
        }
      }
      if (!user) {
        const userId = "mem_demo";
        const salt = await bcrypt.genSalt(12);
        const hashedPassword = await bcrypt.hash("demopassword", salt);
        user = { _id: userId, name: "Demo User", email: demoEmail, passwordHash: hashedPassword };
        global.memoryUsers.set(userId, user);
      }
      return res.json({ token: signToken(user), user: sanitizeUser(user) });
    }
  } catch (error) {
    console.error("[AUTH] Demo sign-in error:", error.message);
    return res.status(500).json({ message: "Server error during demo sign-in." });
  }
});

// ─── FORGOT PASSWORD ─────────────────────────────────────────────────────────
router.post("/forgot", async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(200).json({ message: "If that account exists, a reset link was sent." });
    const emailLower = email.toLowerCase().trim();
    const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";

    if (useDatabase()) {
      const user = await User.findOne({ email: emailLower });
      if (user) {
        const token = user.generateResetToken();
        await user.save();
        const resetLink = `${clientOrigin}/reset-password?token=${token}&email=${encodeURIComponent(emailLower)}`;
        sendPasswordResetEmail({ email: emailLower, resetLink }).catch(console.error);
        console.log(`Password reset link (dev): ${resetLink}`);
      }
    } else {
      let user = null;
      for (const u of global.memoryUsers.values()) {
        if (u.email.toLowerCase() === emailLower) {
          user = u;
          break;
        }
      }
      if (user) {
        const token = crypto.randomBytes(20).toString("hex");
        global.memoryResetTokens.set(token, { userId: user._id, expires: Date.now() + 1000 * 60 * 60 });
        const resetLink = `${clientOrigin}/reset-password?token=${token}&email=${encodeURIComponent(emailLower)}`;
        sendPasswordResetEmail({ email: emailLower, resetLink }).catch(console.error);
        console.log(`Password reset link (dev-mem): ${resetLink}`);
      }
    }

    return res.status(200).json({ message: "If that account exists, a reset link was sent." });
  } catch (error) {
    console.error("[AUTH] Forgot password error:", error.message);
    return res.status(500).json({ message: "Server error. Please try again." });
  }
});

// ─── RESET PASSWORD ──────────────────────────────────────────────────────────
router.post("/reset", async (req, res) => {
  try {
    const { token, email, password } = req.body || {};
    if (!token || !email || !password) return res.status(400).json({ message: "Missing token or new password." });
    const emailLower = email.toLowerCase().trim();

    if (useDatabase()) {
      const user = await User.findOne({ email: emailLower, resetToken: token, resetTokenExpires: { $gt: Date.now() } });
      if (!user) return res.status(400).json({ message: "Invalid or expired reset token." });
      const salt = await bcrypt.genSalt(12);
      user.passwordHash = await bcrypt.hash(password, salt);
      user.resetToken = undefined;
      user.resetTokenExpires = undefined;
      await user.save();
      return res.json({ message: "Password has been reset successfully." });
    } else {
      const resetInfo = global.memoryResetTokens.get(token);
      if (!resetInfo || resetInfo.expires < Date.now()) {
        return res.status(400).json({ message: "Invalid or expired reset token." });
      }
      const user = global.memoryUsers.get(resetInfo.userId);
      if (!user || user.email.toLowerCase() !== emailLower) {
        return res.status(400).json({ message: "Invalid or expired reset token." });
      }
      const salt = await bcrypt.genSalt(12);
      user.passwordHash = await bcrypt.hash(password, salt);
      global.memoryResetTokens.delete(token);
      return res.json({ message: "Password has been reset successfully." });
    }
  } catch (error) {
    console.error("[AUTH] Reset password error:", error.message);
    return res.status(500).json({ message: "Server error. Please try again." });
  }
});

// ─── EMAIL VERIFICATION ──────────────────────────────────────────────────────
router.get("/verify-email", async (req, res) => {
  try {
    const { token, email } = req.query || {};
    if (!token || !email) return res.status(400).json({ message: "Missing token." });
    const user = await User.findOne({ email, verifyToken: token });
    if (!user) return res.status(400).json({ message: "Invalid token." });
    user.emailVerified = true;
    user.verifyToken = undefined;
    await user.save();
    res.json({ message: "Email verified." });
  } catch (error) {
    console.error("[AUTH] Verify email error:", error.message);
    return res.status(500).json({ message: "Server error. Please try again." });
  }
});

// ─── GET CURRENT USER ────────────────────────────────────────────────────────
router.get("/me", requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

export default router;
