import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import crypto from "crypto";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    emailVerified: { type: Boolean, default: false },
    verifyToken: { type: String },
    resetToken: { type: String },
    resetTokenExpires: { type: Date }
  },
  { timestamps: true }
);

userSchema.methods.comparePassword = function comparePassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.methods.setPassword = async function setPassword(password) {
  this.passwordHash = await bcrypt.hash(password, 12);
};

userSchema.methods.generateResetToken = function generateResetToken() {
  const token = crypto.randomBytes(20).toString("hex");
  this.resetToken = token;
  this.resetTokenExpires = Date.now() + 1000 * 60 * 60; // 1 hour
  return token;
};

userSchema.methods.generateVerifyToken = function generateVerifyToken() {
  const token = crypto.randomBytes(20).toString("hex");
  this.verifyToken = token;
  return token;
};

export const User = mongoose.model("User", userSchema);
