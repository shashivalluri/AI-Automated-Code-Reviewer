"""
JWT authentication middleware for Flask.
Equivalent of server/src/middleware/auth.js

Provides:
  - require_auth  : decorator that requires a valid Bearer JWT
  - optional_auth : decorator that attaches user if token present, silently skips otherwise

The authenticated user is stored in Flask's `g.user` dict.
In-memory fallback (when MongoDB is unavailable) mirrors the Node.js behaviour.
"""
import os
import functools
import logging

import jwt
from flask import g, request, jsonify

from config.db import is_db_connected
from models.user import find_user_by_id

logger = logging.getLogger(__name__)

_JWT_SECRET = None


def _get_secret() -> str:
    global _JWT_SECRET
    if _JWT_SECRET is None:
        _JWT_SECRET = os.getenv("JWT_SECRET", "dev-only-secret-change-me")
    return _JWT_SECRET


def _extract_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:]
    return None


def _decode_token(token: str) -> dict | None:
    try:
        return jwt.decode(token, _get_secret(), algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise ValueError("Token has expired. Please log in again.")
    except jwt.InvalidTokenError:
        raise ValueError("Invalid token. Please log in again.")


def _get_user_from_payload(payload: dict) -> dict | None:
    """Look up user by userId from JWT payload."""
    user_id = payload.get("userId", "")

    if is_db_connected():
        return find_user_by_id(user_id)
    else:
        # In-memory fallback
        from app import memory_users  # lazy import to avoid circular imports
        return memory_users.get(user_id)


# ─── require_auth ─────────────────────────────────────────────────────────────

def require_auth(f):
    """
    Decorator that enforces JWT authentication.
    Sets g.user on success; returns 401 JSON on failure.
    """
    @functools.wraps(f)
    def decorated(*args, **kwargs):
        token = _extract_token()

        if not token:
            return jsonify({"message": "Authentication required."}), 401

        try:
            payload = _decode_token(token)
        except ValueError as exc:
            return jsonify({"message": str(exc)}), 401

        user = _get_user_from_payload(payload)
        if not user:
            return jsonify({"message": "Invalid session. Please log in again."}), 401

        g.user = user
        return f(*args, **kwargs)

    return decorated


# ─── optional_auth ────────────────────────────────────────────────────────────

def optional_auth(f):
    """
    Decorator that silently attaches g.user if a valid JWT is present.
    Proceeds unauthenticated if token is absent or invalid.
    """
    @functools.wraps(f)
    def decorated(*args, **kwargs):
        token = _extract_token()
        g.user = None

        if token:
            try:
                payload = _decode_token(token)
                user = _get_user_from_payload(payload)
                if user:
                    g.user = user
            except Exception:
                pass  # Silently continue as unauthenticated

        return f(*args, **kwargs)

    return decorated
