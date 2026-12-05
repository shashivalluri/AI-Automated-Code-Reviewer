"""
User model helpers using PyMongo.
Equivalent of server/src/models/User.js (Mongoose model).

No ODM — plain dicts and pymongo collections.
"""
import os
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
from bson import ObjectId

from config.db import get_db


# ─── Collection accessor ──────────────────────────────────────────────────────

def _users_col():
    db = get_db()
    if db is None:
        return None
    return db["users"]


# ─── Password helpers ─────────────────────────────────────────────────────────

def hash_password(password: str) -> str:
    """Hash a plain-text password with bcrypt (12 rounds)."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode(), salt).decode()


def compare_password(password: str, password_hash: str) -> bool:
    """Verify a plain-text password against a bcrypt hash."""
    return bcrypt.checkpw(password.encode(), password_hash.encode())


# ─── Token helpers ────────────────────────────────────────────────────────────

def generate_reset_token() -> tuple[str, datetime]:
    """Generate a hex reset token and its 1-hour expiry timestamp."""
    token = secrets.token_hex(20)
    expires = datetime.now(tz=timezone.utc) + timedelta(hours=1)
    return token, expires


def generate_verify_token() -> str:
    """Generate a hex email-verification token."""
    return secrets.token_hex(20)


# ─── CRUD operations ──────────────────────────────────────────────────────────

def find_user_by_email(email: str) -> dict | None:
    col = _users_col()
    if col is None:
        return None
    return col.find_one({"email": email.lower().strip()})


def find_user_by_id(user_id: str) -> dict | None:
    col = _users_col()
    if col is None:
        return None
    try:
        return col.find_one(
            {"_id": ObjectId(user_id)},
            {"_id": 1, "name": 1, "email": 1}
        )
    except Exception:
        return None


def create_user(name: str, email: str, password: str, email_verified: bool = False) -> dict:
    """
    Create and insert a new user document.
    Returns the inserted document (with _id as string).
    """
    col = _users_col()
    password_hash = hash_password(password)
    verify_token = generate_verify_token()

    doc = {
        "name": name.strip()[:80],
        "email": email.lower().strip(),
        "passwordHash": password_hash,
        "emailVerified": email_verified,
        "verifyToken": verify_token,
        "resetToken": None,
        "resetTokenExpires": None,
        "createdAt": datetime.now(tz=timezone.utc),
        "updatedAt": datetime.now(tz=timezone.utc),
    }

    if col is not None:
        result = col.insert_one(doc)
        doc["_id"] = result.inserted_id

    return doc


def update_user(user_id: str, updates: dict) -> dict | None:
    """Apply a partial update to a user document."""
    col = _users_col()
    if col is None:
        return None
    updates["updatedAt"] = datetime.now(tz=timezone.utc)
    col.update_one({"_id": ObjectId(user_id)}, {"$set": updates})
    return find_user_by_id(user_id)


def ensure_unique_email_index() -> None:
    """Create a unique index on the email field (idempotent)."""
    col = _users_col()
    if col is not None:
        col.create_index("email", unique=True)
