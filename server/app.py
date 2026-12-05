"""
Flask application factory.
Equivalent of server/src/app.js (Express app).

Registers:
  - CORS
  - JSON request handling
  - /api/health endpoint
  - Auth blueprint  (/api/auth/*)
  - Review blueprint (/api/*)
  - Global error handler
  - Static React client in production
"""
import json
import logging
import os

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

from config.db import connect_db, is_db_connected
from config.runtime_status import get_runtime_status
from models.review import ensure_review_index
from models.user import ensure_unique_email_index
from routes.auth_routes import auth_bp
from routes.review_routes import review_bp

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s — %(message)s",
)
logger = logging.getLogger(__name__)

# ─── In-memory storage (fallback when MongoDB is unavailable) ─────────────────
# These dicts/lists are imported by routes that need the in-memory fallback.
memory_users: dict = {}
memory_reviews: list = []
memory_reset_tokens: dict = {}


def create_app() -> Flask:
    app = Flask(__name__, static_folder=None)
    is_production = os.getenv("NODE_ENV") == "production"
    missing = [
        key
        for key in ("MONGODB_URI", "JWT_SECRET")
        if not os.getenv(key)
    ]
    if not (os.getenv("OPENAI_API_KEY") or os.getenv("GOOGLE_API_KEY")):
        missing.append("OPENAI_API_KEY or GOOGLE_API_KEY")
    if is_production and missing:
        raise RuntimeError(
            "Missing required production environment variables: " + ", ".join(missing)
        )

    connect_db()
    if is_production and not is_db_connected():
        raise RuntimeError("Could not connect to the configured MongoDB database.")
    if is_db_connected():
        ensure_unique_email_index()
        ensure_review_index()

    # ── Max request size: 1 MB (matches Express limit) ────────────────────────
    app.config["MAX_CONTENT_LENGTH"] = 1 * 1024 * 1024

    # ── CORS ──────────────────────────────────────────────────────────────────
    client_origin = os.getenv("CLIENT_ORIGIN", "http://localhost:5173")
    CORS(app, origins=[client_origin], supports_credentials=True)

    @app.after_request
    def add_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if os.getenv("NODE_ENV") == "production":
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=31536000; includeSubDomains",
            )
        return response

    # ── Health endpoint ───────────────────────────────────────────────────────
    @app.get("/api/health")
    def health():
        checks = get_runtime_status()
        ready = {
            "auth": checks["databaseConfigured"] and checks["databaseConnected"] and checks["jwtConfigured"],
            "review": (
                checks["databaseConfigured"]
                and checks["databaseConnected"]
                and checks["jwtConfigured"]
                and checks["aiConfigured"]
            ),
        }
        return jsonify({
            "ok": ready["review"] if os.getenv("NODE_ENV") == "production" else True,
            "service": "AI Automated Code Reviewer",
            "checks": checks,
            "ready": ready,
        }), 200 if ready["review"] or os.getenv("NODE_ENV") != "production" else 503

    # ── Blueprints ────────────────────────────────────────────────────────────
    app.register_blueprint(auth_bp)
    app.register_blueprint(review_bp)

    # ── 404 catch-all for unmatched /api/* routes ────────────────────────────
    @app.errorhandler(404)
    def not_found(e):
        if request.path.startswith("/api/"):
            return jsonify({"message": "API route not found."}), 404
        # In production, serve the React app for all non-API routes
        if os.getenv("NODE_ENV") == "production":
            client_dist = os.path.join(os.path.dirname(__file__), "..", "client", "dist")
            return send_from_directory(client_dist, "index.html")
        return jsonify({"message": "Not found."}), 404

    # ── 413 Request Entity Too Large ──────────────────────────────────────────
    @app.errorhandler(413)
    def too_large(e):
        return jsonify({"message": "Uploaded file is too large. Maximum size is 1MB."}), 413

    # ── Global error handler ──────────────────────────────────────────────────
    @app.errorhandler(Exception)
    def handle_exception(exc):
        status = getattr(exc, "status_code", getattr(exc, "code", 500))
        if not isinstance(status, int):
            status = 500

        # For 4xx errors surface the real message; hide 500 details
        if status == 500:
            message = "Something went wrong. Please try again."
        else:
            message = str(exc) or "An error occurred."

        logger.error("[ERROR %s] %s", status, exc)
        return jsonify({"message": message}), status

    # ── Serve React build in production ──────────────────────────────────────
    if os.getenv("NODE_ENV") == "production":
        client_dist = os.path.join(os.path.dirname(__file__), "..", "client", "dist")

        @app.route("/", defaults={"path": ""})
        @app.route("/<path:path>")
        def serve_react(path):
            if path.startswith("api/"):
                return jsonify({"message": "API route not found."}), 404
            # Serve static assets (JS, CSS, images, etc.)
            full = os.path.join(client_dist, path)
            if path and os.path.exists(full):
                return send_from_directory(client_dist, path)
            # Fall back to index.html for client-side routing
            return send_from_directory(client_dist, "index.html")

    return app


app = create_app()
