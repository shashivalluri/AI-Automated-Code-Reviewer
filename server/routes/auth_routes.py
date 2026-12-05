"""
Authentication routes — Python/Flask port of server/src/routes/authRoutes.js

Blueprint: /api/auth/*
Endpoints:
  POST /register
  POST /login
  POST /demo
  POST /forgot
  POST /reset
  GET  /verify-email
  GET  /me  (protected)

Maintains identical API behaviour, request/response formats,
in-memory fallback, and error handling as the Node.js version.
"""
import logging
import os
import re
import secrets
from datetime import datetime, timezone

from bson import ObjectId
from flask import Blueprint, g, jsonify, request

from config.db import is_db_connected
from middleware.auth import require_auth
from models.user import (
    compare_password,
    create_user,
    find_user_by_email,
    find_user_by_id,
    generate_reset_token,
    hash_password,
)
from services.email_service import send_password_reset_email, send_welcome_email
from utils.helpers import sanitize_user, sign_token

logger = logging.getLogger(__name__)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


# ─── Validation helpers ───────────────────────────────────────────────────────

_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _validate_register(data: dict) -> tuple[dict | None, str | None]:
    """Returns (payload, error_message). Mirrors Zod registerSchema."""
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not name or len(name) < 2:
        return None, "Name is required."
    if len(name) > 80:
        return None, "Name is too long."
    if not email or not _EMAIL_RE.match(email):
        return None, "Valid email is required."
    if not password or len(password) < 8:
        return None, "Password must be at least 8 characters."

    return {"name": name, "email": email, "password": password}, None


def _validate_login(data: dict) -> tuple[dict | None, str | None]:
    """Returns (payload, error_message). Mirrors Zod loginSchema."""
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not _EMAIL_RE.match(email):
        return None, "Valid email is required."
    if not password:
        return None, "Password is required."

    return {"email": email, "password": password}, None


def _use_database() -> bool:
    return is_db_connected()


# ─── In-memory storage accessors ─────────────────────────────────────────────

def _get_memory_stores():
    """Return the module-level in-memory dicts from app.py."""
    from app import memory_users, memory_reset_tokens  # lazy import
    return memory_users, memory_reset_tokens


# ─── REGISTER ─────────────────────────────────────────────────────────────────

@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    payload, err = _validate_register(data)
    if err:
        return jsonify({"message": err}), 400

    email_lower = payload["email"]

    try:
        if _use_database():
            # ── MongoDB path ──
            existing = find_user_by_email(email_lower)
            if existing:
                return jsonify({"message": "An account with this email already exists."}), 409

            user = create_user(
                name=payload["name"],
                email=email_lower,
                password=payload["password"],
            )
            logger.info("[AUTH] User registered via MongoDB: %s", email_lower)

            # Fire-and-forget welcome email
            try:
                send_welcome_email(name=user["name"], email=user["email"])
            except Exception as e:
                logger.error("[AUTH] Welcome email error: %s", e)

            return jsonify({"token": sign_token(user), "user": sanitize_user(user)}), 201

        else:
            # ── In-memory fallback ──
            memory_users, _ = _get_memory_stores()
            existing = next((u for u in memory_users.values() if u["email"] == email_lower), None)
            if existing:
                return jsonify({"message": "An account with this email already exists."}), 409

            user_id = "mem_" + secrets.token_hex(4)
            user = {
                "_id": user_id,
                "name": payload["name"],
                "email": email_lower,
                "passwordHash": hash_password(payload["password"]),
            }
            memory_users[user_id] = user

            logger.info("[AUTH] User registered via in-memory: %s", email_lower)
            try:
                send_welcome_email(name=payload["name"], email=email_lower)
            except Exception as e:
                logger.error("[AUTH] Welcome email error: %s", e)

            return jsonify({"token": sign_token(user), "user": sanitize_user(user)}), 201

    except Exception as exc:
        logger.error("[AUTH] Registration error: %s", exc)
        return jsonify({"message": "Server error during registration. Please try again."}), 500


# ─── LOGIN ────────────────────────────────────────────────────────────────────

@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    payload, err = _validate_login(data)
    if err:
        return jsonify({"message": err}), 400

    email_lower = payload["email"]
    logger.info("[AUTH] Login attempt for: %s", email_lower)

    try:
        if _use_database():
            # ── MongoDB path ──
            user = find_user_by_email(email_lower)
            if not user:
                logger.info("[AUTH] Login failed - email not found in MongoDB: %s", email_lower)
                return jsonify({"message": "Email not registered"}), 401

            logger.info(
                "[AUTH] User found in MongoDB: %s, has passwordHash: %s",
                user["email"],
                bool(user.get("passwordHash")),
            )

            if not compare_password(payload["password"], user.get("passwordHash", "")):
                logger.info("[AUTH] Login failed - incorrect password for: %s", email_lower)
                return jsonify({"message": "Incorrect password"}), 401

            logger.info("[AUTH] Login successful via MongoDB: %s", email_lower)
            return jsonify({"token": sign_token(user), "user": sanitize_user(user)}), 200

        else:
            # ── In-memory fallback ──
            memory_users, _ = _get_memory_stores()
            user = next((u for u in memory_users.values() if u["email"] == email_lower), None)

            if not user:
                logger.info("[AUTH] Login failed - email not found in memory: %s", email_lower)
                return jsonify({"message": "Email not registered"}), 401

            if not compare_password(payload["password"], user.get("passwordHash", "")):
                logger.info("[AUTH] Login failed - incorrect password (memory): %s", email_lower)
                return jsonify({"message": "Incorrect password"}), 401

            logger.info("[AUTH] Login successful via in-memory: %s", email_lower)
            return jsonify({"token": sign_token(user), "user": sanitize_user(user)}), 200

    except Exception as exc:
        logger.error("[AUTH] Login error: %s", exc)
        return jsonify({"message": "Server error during login. Please try again."}), 500


# ─── DEMO GUEST SIGN-IN ───────────────────────────────────────────────────────

@auth_bp.route("/demo", methods=["POST"])
def demo():
    demo_email = "demo@local.dev"
    try:
        if _use_database():
            from config.db import get_db
            db = get_db()
            user = db["users"].find_one({"email": demo_email})
            if not user:
                random_pw = secrets.token_hex(8)
                user = {
                    "name": "Demo User",
                    "email": demo_email,
                    "passwordHash": hash_password(random_pw),
                    "emailVerified": True,
                    "createdAt": datetime.now(tz=timezone.utc),
                }
                result = db["users"].insert_one(user)
                user["_id"] = result.inserted_id
            return jsonify({"token": sign_token(user), "user": sanitize_user(user)})
        else:
            memory_users, _ = _get_memory_stores()
            user = next((u for u in memory_users.values() if u["email"] == demo_email), None)
            if not user:
                user = {
                    "_id": "mem_demo",
                    "name": "Demo User",
                    "email": demo_email,
                    "passwordHash": hash_password("demopassword"),
                }
                memory_users["mem_demo"] = user
            return jsonify({"token": sign_token(user), "user": sanitize_user(user)})
    except Exception as exc:
        logger.error("[AUTH] Demo sign-in error: %s", exc)
        return jsonify({"message": "Server error during demo sign-in."}), 500


# ─── FORGOT PASSWORD ──────────────────────────────────────────────────────────

@auth_bp.route("/forgot", methods=["POST"])
def forgot():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip()
    if not email:
        return jsonify({"message": "If that account exists, a reset link was sent."}), 200

    email_lower = email.lower()
    client_origin = os.getenv("CLIENT_ORIGIN") or request.host_url.rstrip("/")

    try:
        if _use_database():
            user = find_user_by_email(email_lower)
            if user:
                token, expires = generate_reset_token()
                from config.db import get_db
                db = get_db()
                db["users"].update_one(
                    {"_id": user["_id"]},
                    {"$set": {"resetToken": token, "resetTokenExpires": expires}},
                )
                reset_link = f"{client_origin}/reset-password?token={token}&email={email_lower}"
                try:
                    send_password_reset_email(email=email_lower, reset_link=reset_link)
                except Exception as e:
                    logger.error("[AUTH] Reset email error: %s", e)
        else:
            memory_users, memory_reset_tokens = _get_memory_stores()
            user = next((u for u in memory_users.values() if u["email"] == email_lower), None)
            if user:
                token = secrets.token_hex(20)
                memory_reset_tokens[token] = {
                    "userId": user["_id"],
                    "expires": datetime.now(tz=timezone.utc).timestamp() + 3600,
                }
                reset_link = f"{client_origin}/reset-password?token={token}&email={email_lower}"
                try:
                    send_password_reset_email(email=email_lower, reset_link=reset_link)
                except Exception as e:
                    logger.error("[AUTH] Reset email error: %s", e)

        return jsonify({"message": "If that account exists, a reset link was sent."}), 200
    except Exception as exc:
        logger.error("[AUTH] Forgot password error: %s", exc)
        return jsonify({"message": "Server error. Please try again."}), 500


# ─── RESET PASSWORD ───────────────────────────────────────────────────────────

@auth_bp.route("/reset", methods=["POST"])
def reset_password():
    data = request.get_json(silent=True) or {}
    token = (data.get("token") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not token or not email or not password:
        return jsonify({"message": "Missing token or new password."}), 400
    if len(password) < 8:
        return jsonify({"message": "Password must be at least 8 characters."}), 400

    try:
        if _use_database():
            from config.db import get_db
            db = get_db()
            now = datetime.now(tz=timezone.utc)
            user = db["users"].find_one(
                {"email": email, "resetToken": token, "resetTokenExpires": {"$gt": now}}
            )
            if not user:
                return jsonify({"message": "Invalid or expired reset token."}), 400
            db["users"].update_one(
                {"_id": user["_id"]},
                {"$set": {"passwordHash": hash_password(password)}, "$unset": {"resetToken": "", "resetTokenExpires": ""}},
            )
            return jsonify({"message": "Password has been reset successfully."})
        else:
            memory_users, memory_reset_tokens = _get_memory_stores()
            reset_info = memory_reset_tokens.get(token)
            if not reset_info or reset_info["expires"] < datetime.now(tz=timezone.utc).timestamp():
                return jsonify({"message": "Invalid or expired reset token."}), 400

            user = memory_users.get(reset_info["userId"])
            if not user or user["email"] != email:
                return jsonify({"message": "Invalid or expired reset token."}), 400

            user["passwordHash"] = hash_password(password)
            del memory_reset_tokens[token]
            return jsonify({"message": "Password has been reset successfully."})

    except Exception as exc:
        logger.error("[AUTH] Reset password error: %s", exc)
        return jsonify({"message": "Server error. Please try again."}), 500


# ─── EMAIL VERIFICATION ───────────────────────────────────────────────────────

@auth_bp.route("/verify-email", methods=["GET"])
def verify_email():
    token = request.args.get("token", "").strip()
    email = request.args.get("email", "").strip()

    if not token or not email:
        return jsonify({"message": "Missing token."}), 400

    try:
        if not _use_database():
            return jsonify({"message": "Email verification requires database."}), 503

        from config.db import get_db
        db = get_db()
        user = db["users"].find_one({"email": email, "verifyToken": token})
        if not user:
            return jsonify({"message": "Invalid token."}), 400

        db["users"].update_one(
            {"_id": user["_id"]},
            {"$set": {"emailVerified": True}, "$unset": {"verifyToken": ""}},
        )
        return jsonify({"message": "Email verified."})
    except Exception as exc:
        logger.error("[AUTH] Verify email error: %s", exc)
        return jsonify({"message": "Server error. Please try again."}), 500


# ─── GET CURRENT USER ─────────────────────────────────────────────────────────

@auth_bp.route("/me", methods=["GET"])
@require_auth
def get_me():
    return jsonify({"user": sanitize_user(g.user)})
