"""
Shared helper utilities.
Equivalent of helper functions spread across authRoutes.js
"""
import os
import jwt
from datetime import datetime, timedelta, timezone


def sanitize_user(user: dict) -> dict:
    """Return a safe public representation of a user document."""
    return {
        "id": str(user.get("_id") or user.get("id", "")),
        "name": user.get("name", ""),
        "email": user.get("email", ""),
    }


def sign_token(user: dict) -> str:
    """
    Sign a JWT for the given user.
    Equivalent of signToken() in authRoutes.js — expires in 7 days.
    """
    secret = os.getenv("JWT_SECRET", "dev-only-secret-change-me")
    payload = {
        "userId": str(user.get("_id") or user.get("id", "")),
        "exp": datetime.now(tz=timezone.utc) + timedelta(days=7),
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def normalize_array(value) -> list:
    """
    Normalize AI response fields that might be strings, lists, or None.
    Equivalent of normalizeArray() in aiReviewService.js
    """
    if isinstance(value, list):
        return [str(v) for v in value if v]
    if isinstance(value, str) and value.strip():
        return [value.strip()]
    return []
