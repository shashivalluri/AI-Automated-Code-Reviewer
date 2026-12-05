"""
Review routes — Python/Flask port of server/src/routes/reviewRoutes.js

Blueprint: /api/*
Endpoints:
  POST   /review-code          (optionalAuth)
  POST   /upload-code          (optionalAuth)
  GET    /history              (requireAuth)
  GET    /history/<id>         (requireAuth)
  PATCH  /history/<id>         (requireAuth)
  DELETE /history/<id>         (requireAuth)

Maintains identical API behaviour, in-memory fallback,
feedback merging, and error handling as the Node.js version.
"""
import logging
import secrets
from datetime import datetime, timezone

from bson import ObjectId
from flask import Blueprint, g, jsonify, request

from config.db import is_db_connected
from middleware.auth import optional_auth, require_auth
from models.review import (
    create_review,
    delete_review,
    find_review_by_id,
    find_reviews_by_user,
    update_review,
)
from services.ai_review_service import review_code_with_ai
from services.file_parser_service import parse_uploaded_file
from services.static_analysis_service import analyze_static_code

logger = logging.getLogger(__name__)

review_bp = Blueprint("review", __name__, url_prefix="/api")

# Max upload size: 1 MB (enforced in file_parser_service as well)
MAX_UPLOAD_BYTES = 1024 * 1024


# ─── Validation ───────────────────────────────────────────────────────────────

def _validate_review_payload(data: dict) -> tuple[dict | None, str | None]:
    """Mirrors Zod reviewSchema in reviewRoutes.js."""
    code = (data.get("code") or "").strip()
    if not code:
        return None, "Code input cannot be empty."
    if len(code) > 50_000:
        return None, "Code input is too large."

    language = (data.get("language") or "JavaScript").strip() or "JavaScript"
    file_name = (data.get("fileName") or "").strip()

    return {"code": code, "language": language, "fileName": file_name}, None


# ─── Feedback merge ───────────────────────────────────────────────────────────

def _merge_feedback(ai_feedback: dict, static_analysis: dict) -> dict:
    """
    Merge static-analysis results into the AI feedback — deduplicating arrays.
    Equivalent of mergeFeedback() in reviewRoutes.js
    """
    def unique_merge(*lists):
        seen = set()
        result = []
        for lst in lists:
            for item in (lst or []):
                if item not in seen:
                    seen.add(item)
                    result.append(item)
        return result

    return {
        **ai_feedback,
        "bugsAndIssues": unique_merge(
            static_analysis.get("bugsAndIssues", []),
            ai_feedback.get("bugsAndIssues", []),
        ),
        "optimizationSuggestions": unique_merge(
            static_analysis.get("optimizationSuggestions", []),
            ai_feedback.get("optimizationSuggestions", []),
        ),
        "securityRisks": unique_merge(
            static_analysis.get("securityRisks", []),
            ai_feedback.get("securityRisks", []),
        ),
        "cleanCodeRecommendations": unique_merge(
            static_analysis.get("cleanCodeRecommendations", []),
            ai_feedback.get("cleanCodeRecommendations", []),
        ),
    }


# ─── In-memory store accessor ─────────────────────────────────────────────────

def _get_memory_reviews():
    from app import memory_reviews  # lazy import
    return memory_reviews


# ─── Core review creation logic ───────────────────────────────────────────────

def _create_review_doc(payload: dict, user_id: str | None) -> dict:
    """
    Run static analysis + AI review, merge results, persist if user is logged in.
    Equivalent of createReview() in reviewRoutes.js
    """
    static_analysis = {
        "codeQualityScore": 0,
        "summary": "Deterministic static checks run before the LLM review.",
        "improvedCode": "",
        **analyze_static_code(payload["code"], payload["language"]),
    }

    try:
        ai_feedback = review_code_with_ai(payload["code"], payload["language"])
    except Exception as error:
        logger.warning("AI review provider unavailable: %s", error)
        issue_count = (
            len(static_analysis.get("bugsAndIssues", []))
            + len(static_analysis.get("securityRisks", []))
            + len(static_analysis.get("cleanCodeRecommendations", []))
        )
        fallback_score = max(3, 10 - issue_count)
        ai_feedback = {
            "codeQualityScore": fallback_score,
            "summary": (
                "Static analysis completed. The configured AI review provider "
                "is unavailable, so no LLM-generated findings or improved code "
                "are included."
            ),
            "bugsAndIssues": [],
            "optimizationSuggestions": [],
            "securityRisks": [],
            "cleanCodeRecommendations": [],
            "improvedCode": "",
        }

    feedback = _merge_feedback(ai_feedback, static_analysis)

    review_id = None
    created_at = datetime.now(tz=timezone.utc)

    if user_id:
        if is_db_connected():
            review_doc = create_review(
                user_id=user_id,
                language=payload["language"],
                file_name=payload["fileName"],
                original_code=payload["code"],
                static_analysis=static_analysis,
                feedback=feedback,
            )
            review_id = str(review_doc["_id"])
            created_at = review_doc.get("createdAt", created_at)
        else:
            # In-memory fallback
            review_id = "mem_rev_" + secrets.token_hex(4)
            review_doc = {
                "_id": review_id,
                "user": user_id,
                "language": payload["language"],
                "fileName": payload["fileName"],
                "reviewTitle": payload["fileName"] or "Untitled review",
                "isFavorite": False,
                "originalCode": payload["code"],
                "staticAnalysis": static_analysis,
                "feedback": feedback,
                "createdAt": created_at,
            }
            _get_memory_reviews().append(review_doc)

    return {
        "id": review_id,
        "language": payload["language"],
        "fileName": payload["fileName"],
        "originalCode": payload["code"],
        "staticAnalysis": static_analysis,
        "feedback": feedback,
        "createdAt": created_at.isoformat() if hasattr(created_at, "isoformat") else str(created_at),
    }


# ─── Helper: serialise a MongoDB review document ─────────────────────────────

def _serialize_doc(doc: dict) -> dict:
    """Convert ObjectId fields to strings for JSON serialisation."""
    if doc is None:
        return {}
    result = {}
    for k, v in doc.items():
        if isinstance(v, ObjectId):
            result[k] = str(v)
        elif isinstance(v, datetime):
            result[k] = v.isoformat()
        elif isinstance(v, dict):
            result[k] = _serialize_doc(v)
        elif isinstance(v, list):
            result[k] = [
                _serialize_doc(i) if isinstance(i, dict) else (str(i) if isinstance(i, ObjectId) else i)
                for i in v
            ]
        else:
            result[k] = v
    return result


# ─── POST /review-code ────────────────────────────────────────────────────────

@review_bp.route("/review-code", methods=["POST"])
@optional_auth
def review_code():
    data = request.get_json(silent=True) or {}
    payload, err = _validate_review_payload(data)
    if err:
        return jsonify({"message": err}), 400

    try:
        user_id = str(g.user["_id"]) if g.user else None
        review = _create_review_doc(payload, user_id)
        return jsonify(review), 201
    except Exception as exc:
        logger.error("[REVIEW] review-code error: %s", exc)
        status = getattr(exc, "status_code", 500)
        message = str(exc) if status != 500 else "Something went wrong. Please try again."
        return jsonify({"message": message}), status


# ─── POST /upload-code ────────────────────────────────────────────────────────

@review_bp.route("/upload-code", methods=["POST"])
@optional_auth
def upload_code():
    try:
        file = request.files.get("file")
        parsed = parse_uploaded_file(file)
        return jsonify(parsed), 200
    except Exception as exc:
        logger.error("[REVIEW] upload-code error: %s", exc)
        status = getattr(exc, "status_code", 400)
        return jsonify({"message": str(exc)}), status


# ─── GET /history ─────────────────────────────────────────────────────────────

@review_bp.route("/history", methods=["GET"])
@require_auth
def get_history():
    try:
        user_id = str(g.user.get("_id") or g.user.get("id", ""))

        if not is_db_connected():
            memory_reviews = _get_memory_reviews()
            user_list = [
                {
                    "_id": r["_id"],
                    "language": r.get("language"),
                    "fileName": r.get("fileName"),
                    "reviewTitle": r.get("reviewTitle") or r.get("fileName") or "Untitled review",
                    "isFavorite": bool(r.get("isFavorite")),
                    "originalCode": r.get("originalCode"),
                    "feedback": {
                        "codeQualityScore": r.get("feedback", {}).get("codeQualityScore"),
                        "summary": r.get("feedback", {}).get("summary"),
                    },
                    "createdAt": r.get("createdAt", "").isoformat()
                    if hasattr(r.get("createdAt"), "isoformat")
                    else str(r.get("createdAt", "")),
                }
                for r in sorted(
                    [rv for rv in memory_reviews if rv.get("user") == user_id],
                    key=lambda x: x.get("createdAt", datetime.min),
                    reverse=True,
                )[:500]
            ]
            return jsonify(user_list)

        reviews = find_reviews_by_user(user_id)
        return jsonify([_serialize_doc(r) for r in reviews])
    except Exception as exc:
        logger.error("[REVIEW] history error: %s", exc)
        return jsonify({"message": "Something went wrong. Please try again."}), 500


# ─── GET /history/<id> ────────────────────────────────────────────────────────

@review_bp.route("/history/<review_id>", methods=["GET"])
@require_auth
def get_history_item(review_id: str):
    try:
        user_id = str(g.user.get("_id") or g.user.get("id", ""))

        if not is_db_connected():
            memory_reviews = _get_memory_reviews()
            review = next(
                (r for r in memory_reviews if r["_id"] == review_id and r.get("user") == user_id),
                None,
            )
            if not review:
                return jsonify({"message": "Review not found."}), 404
            return jsonify(_serialize_doc(review))

        review = find_review_by_id(review_id, user_id)
        if not review:
            return jsonify({"message": "Review not found."}), 404
        return jsonify(_serialize_doc(review))
    except Exception as exc:
        logger.error("[REVIEW] get history item error: %s", exc)
        return jsonify({"message": "Something went wrong. Please try again."}), 500


# ─── PATCH /history/<id> ─────────────────────────────────────────────────────

@review_bp.route("/history/<review_id>", methods=["PATCH"])
@require_auth
def update_history_item(review_id: str):
    data = request.get_json(silent=True) or {}
    review_title = data.get("reviewTitle")
    is_favorite = data.get("isFavorite")

    try:
        user_id = str(g.user.get("_id") or g.user.get("id", ""))

        if not is_db_connected():
            memory_reviews = _get_memory_reviews()
            review = next(
                (r for r in memory_reviews if r["_id"] == review_id and r.get("user") == user_id),
                None,
            )
            if not review:
                return jsonify({"message": "Review not found."}), 404
            if review_title is not None:
                review["reviewTitle"] = review_title
            if is_favorite is not None:
                review["isFavorite"] = bool(is_favorite)
            return jsonify(_serialize_doc(review))

        updates = {}
        if review_title is not None:
            updates["reviewTitle"] = review_title
        if is_favorite is not None:
            updates["isFavorite"] = bool(is_favorite)

        updated = update_review(review_id, user_id, updates)
        if not updated:
            return jsonify({"message": "Review not found."}), 404
        return jsonify(_serialize_doc(updated))
    except Exception as exc:
        logger.error("[REVIEW] update history item error: %s", exc)
        return jsonify({"message": "Something went wrong. Please try again."}), 500


# ─── DELETE /history/<id> ────────────────────────────────────────────────────

@review_bp.route("/history/<review_id>", methods=["DELETE"])
@require_auth
def delete_history_item(review_id: str):
    try:
        user_id = str(g.user.get("_id") or g.user.get("id", ""))

        if not is_db_connected():
            memory_reviews = _get_memory_reviews()
            idx = next(
                (i for i, r in enumerate(memory_reviews) if r["_id"] == review_id and r.get("user") == user_id),
                None,
            )
            if idx is None:
                return jsonify({"message": "Review not found."}), 404
            memory_reviews.pop(idx)
            return jsonify({"message": "Review deleted successfully."})

        deleted = delete_review(review_id, user_id)
        if not deleted:
            return jsonify({"message": "Review not found."}), 404
        return jsonify({"message": "Review deleted successfully."})
    except Exception as exc:
        logger.error("[REVIEW] delete history item error: %s", exc)
        return jsonify({"message": "Something went wrong. Please try again."}), 500
