"""
Database configuration: PyMongo connection to MongoDB Atlas.
Equivalent of server/src/config/db.js
"""
import os
import logging
from pymongo import MongoClient
from pymongo.errors import ConnectionFailure, ConfigurationError

logger = logging.getLogger(__name__)

_client: MongoClient | None = None
_db = None
_db_connected: bool = False


def connect_db() -> None:
    """
    Connect to MongoDB Atlas using MONGODB_URI env var.
    Gracefully warns and returns if URI is not set,
    allowing the server to start without a database.
    """
    global _client, _db, _db_connected

    uri = os.getenv("MONGODB_URI")
    if not uri:
        logger.warning(
            "MONGODB_URI is not set. Authentication, history, and reviews "
            "will use in-memory fallback."
        )
        return

    try:
        _client = MongoClient(uri, serverSelectionTimeoutMS=5000)
        # Trigger an actual connection attempt
        _client.admin.command("ping")
        _db = _client.get_default_database(default="ai-code-reviewer")
        _db_connected = True
        logger.info("MongoDB connected successfully")
    except (ConnectionFailure, ConfigurationError) as err:
        _db_connected = False
        logger.warning("Failed to connect to MongoDB: %s", err)
        # Do not raise — allow server to start for non-auth features


def get_db():
    """Return the active PyMongo database handle."""
    return _db


def is_db_connected() -> bool:
    """Returns True only if MongoDB is actually connected and ready."""
    if not _db_connected or _client is None:
        return False
    try:
        _client.admin.command("ping")
        return True
    except Exception:
        return False
