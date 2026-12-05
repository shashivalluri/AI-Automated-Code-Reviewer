"""
Review model helpers using PyMongo.
Equivalent of server/src/models/Review.js (Mongoose model).
"""
from datetime import datetime, timezone

from bson import ObjectId

from config.db import get_db


# ─── Collection accessor ──────────────────────────────────────────────────────

def _reviews_col():
    db = get_db()
    if db is None:
        return None
    return db["reviews"]


# ─── Feedback schema helper ───────────────────────────────────────────────────

def make_feedback_doc(data: dict) -> dict:
    """Validate and normalise a feedback sub-document."""
    score = float(data.get("codeQualityScore", 0))
    return {
        "codeQualityScore": max(0.0, min(10.0, score)),
        "summary": str(data.get("summary", "")),
        "bugsAndIssues": list(data.get("bugsAndIssues", [])),
        "optimizationSuggestions": list(data.get("optimizationSuggestions", [])),
        "securityRisks": list(data.get("securityRisks", [])),
        "cleanCodeRecommendations": list(data.get("cleanCodeRecommendations", [])),
        "improvedCode": str(data.get("improvedCode", "")),
    }


# ─── CRUD operations ──────────────────────────────────────────────────────────

def create_review(
    user_id: str,
    language: str,
    file_name: str,
    original_code: str,
    static_analysis: dict,
    feedback: dict,
) -> dict:
    col = _reviews_col()
    now = datetime.now(tz=timezone.utc)

    doc = {
        "user": ObjectId(user_id) if ObjectId.is_valid(user_id) else user_id,
        "language": language.strip(),
        "fileName": (file_name or "").strip(),
        "reviewTitle": (file_name or "Untitled review").strip(),
        "isFavorite": False,
        "originalCode": original_code,
        "staticAnalysis": make_feedback_doc(static_analysis),
        "feedback": make_feedback_doc(feedback),
        "createdAt": now,
        "updatedAt": now,
    }

    if col is not None:
        result = col.insert_one(doc)
        doc["_id"] = result.inserted_id

    return doc


def find_reviews_by_user(user_id: str, limit: int = 500) -> list:
    col = _reviews_col()
    if col is None:
        return []

    try:
        uid = ObjectId(user_id) if ObjectId.is_valid(user_id) else user_id
    except Exception:
        uid = user_id

    cursor = (
        col.find(
            {"user": uid},
            {
                "language": 1,
                "fileName": 1,
                "reviewTitle": 1,
                "isFavorite": 1,
                "originalCode": 1,
                "feedback.codeQualityScore": 1,
                "feedback.summary": 1,
                "createdAt": 1,
            },
        )
        .sort("createdAt", -1)
        .limit(limit)
    )
    return list(cursor)


def find_review_by_id(review_id: str, user_id: str) -> dict | None:
    col = _reviews_col()
    if col is None:
        return None
    try:
        uid = ObjectId(user_id) if ObjectId.is_valid(user_id) else user_id
        return col.find_one({"_id": ObjectId(review_id), "user": uid})
    except Exception:
        return None


def update_review(review_id: str, user_id: str, updates: dict) -> dict | None:
    col = _reviews_col()
    if col is None:
        return None
    try:
        uid = ObjectId(user_id) if ObjectId.is_valid(user_id) else user_id
        updates["updatedAt"] = datetime.now(tz=timezone.utc)
        col.update_one({"_id": ObjectId(review_id), "user": uid}, {"$set": updates})
        return col.find_one({"_id": ObjectId(review_id)})
    except Exception:
        return None


def delete_review(review_id: str, user_id: str) -> bool:
    col = _reviews_col()
    if col is None:
        return False
    try:
        uid = ObjectId(user_id) if ObjectId.is_valid(user_id) else user_id
        result = col.find_one_and_delete({"_id": ObjectId(review_id), "user": uid})
        return result is not None
    except Exception:
        return False


def ensure_review_index() -> None:
    """Create an index on user field for fast history queries (idempotent)."""
    col = _reviews_col()
    if col is not None:
        col.create_index("user")
