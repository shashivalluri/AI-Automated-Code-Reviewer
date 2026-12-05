"""
Runtime status checks.
Equivalent of server/src/config/runtimeStatus.js
"""
import os
from config.db import is_db_connected


def get_runtime_status() -> dict:
    return {
        "databaseConfigured": bool(os.getenv("MONGODB_URI")),
        "databaseConnected": is_db_connected(),
        "aiConfigured": bool(os.getenv("OPENAI_API_KEY") or os.getenv("GOOGLE_API_KEY")),
        "jwtConfigured": bool(os.getenv("JWT_SECRET")),
    }


def is_runtime_ready_for_auth() -> bool:
    status = get_runtime_status()
    return (
        status["databaseConfigured"]
        and status["databaseConnected"]
        and status["jwtConfigured"]
    )
