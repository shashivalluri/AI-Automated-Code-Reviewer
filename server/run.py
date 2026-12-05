"""
Server entry point — Python equivalent of server/src/index.js

Loads environment variables, validates critical vars in production,
connects to MongoDB, then starts the Flask development/production server.

Usage:
  Development:  python run.py
  Production:   NODE_ENV=production python run.py
                (or use a WSGI server like gunicorn: gunicorn app:app)
"""
import logging
import os

# Load .env FIRST — before any app imports that read env vars
from dotenv import load_dotenv

load_dotenv()

# Importing app connects to the database and validates production configuration.
from app import app

logger = logging.getLogger(__name__)

PORT = int(os.getenv("PORT", "5000"))


def main() -> None:
    is_debug = os.getenv("NODE_ENV", "development") != "production"
    logger.info("AI Code Reviewer API starting on port %d (debug=%s)", PORT, is_debug)

    app.run(host="0.0.0.0", port=PORT, debug=is_debug)


if __name__ == "__main__":
    main()
