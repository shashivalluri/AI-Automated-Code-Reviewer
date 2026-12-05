"""
AI Review Service — Python port of server/src/services/aiReviewService.js

Supports two AI provider paths:
  1. Native Gemini REST API (when only GOOGLE_API_KEY is set)
  2. OpenAI-compatible endpoint via the openai Python SDK (when OPENAI_API_KEY is set)

Note: Uses the openai SDK directly (no LangChain) for maximum compatibility
and to avoid native DLL issues with langchain on some Windows systems.
"""
import json
import logging
import os
import re

import requests
from openai import OpenAI

from utils.helpers import normalize_array

logger = logging.getLogger(__name__)

# ─── Response normalisation ───────────────────────────────────────────────────

def normalize_feedback(payload: dict) -> dict:
    """Normalise the raw AI JSON response into the expected feedback shape."""
    score = payload.get("codeQualityScore") or payload.get("score") or 0
    return {
        "codeQualityScore": max(0.0, min(10.0, float(score))),
        "summary": str(payload.get("summary", "")),
        "bugsAndIssues": normalize_array(
            payload.get("bugsAndIssues") or payload.get("bugs") or payload.get("issues")
        ),
        "optimizationSuggestions": normalize_array(
            payload.get("optimizationSuggestions") or payload.get("optimizations")
        ),
        "securityRisks": normalize_array(
            payload.get("securityRisks") or payload.get("securityIssues")
        ),
        "cleanCodeRecommendations": normalize_array(
            payload.get("cleanCodeRecommendations")
            or payload.get("cleanCode")
            or payload.get("recommendations")
        ),
        "improvedCode": str(
            payload.get("improvedCode")
            or payload.get("improved_version")
            or payload.get("improvedVersion")
            or ""
        ),
    }


def extract_json(content: str) -> dict:
    """
    Extract a JSON object from AI response text.
    Handles fenced code blocks (```json ... ```) and raw JSON.
    Equivalent of extractJson() in aiReviewService.js
    """
    text = content if isinstance(content, str) else json.dumps(content)

    # Strip fenced code blocks
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", text, re.IGNORECASE)
    candidate = fenced.group(1) if fenced else text

    first_brace = candidate.find("{")
    last_brace = candidate.rfind("}")

    if first_brace == -1 or last_brace == -1:
        raise ValueError("No JSON object found in AI response.")

    return json.loads(candidate[first_brace : last_brace + 1])


# ─── Prompt template ──────────────────────────────────────────────────────────

_SYSTEM_MSG = (
    "You are a senior software engineer and security reviewer. "
    "Return only valid JSON with no markdown."
)

_USER_TEMPLATE = """\
Analyze the following {language} code using real code-review reasoning. Return:

{{
  "codeQualityScore": number from 0 to 10,
  "summary": "brief overall assessment",
  "bugsAndIssues": ["specific bugs or correctness issues"],
  "optimizationSuggestions": ["performance or maintainability optimizations"],
  "securityRisks": ["security concerns and mitigations"],
  "cleanCodeRecommendations": ["readability, naming, structure, tests"],
  "improvedCode": "complete improved version of the code"
}}

Respond strictly in JSON format. Do not invent unavailable runtime context.

Code:
{code}"""


# ─── Gemini native REST path ──────────────────────────────────────────────────

def _review_with_gemini(code: str, language: str) -> dict:
    """Call the native Gemini generateContent REST API."""
    api_key = os.getenv("GOOGLE_API_KEY")
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.5-flash:generateContent?key={api_key}"
    )

    user_prompt = _USER_TEMPLATE.format(language=language, code=code)

    payload = {
        "contents": [{"parts": [{"text": user_prompt}]}],
        "systemInstruction": {"parts": [{"text": _SYSTEM_MSG}]},
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.1,
        },
    }

    resp = requests.post(url, json=payload, timeout=120)

    if not resp.ok:
        err = ValueError(f"Gemini API error: {resp.status_code} - {resp.text}")
        err.status_code = resp.status_code  # type: ignore[attr-defined]
        raise err

    result = resp.json()
    text_content = (
        result.get("candidates", [{}])[0]
        .get("content", {})
        .get("parts", [{}])[0]
        .get("text", "")
    )

    if not text_content:
        raise ValueError("Empty response from Gemini API.")

    try:
        return normalize_feedback(json.loads(text_content))
    except json.JSONDecodeError as exc:
        logger.error("Invalid Gemini JSON response: %s — %s", exc, text_content)
        err = ValueError("The Gemini provider returned an invalid JSON response. Please retry.")
        err.status_code = 502  # type: ignore[attr-defined]
        raise err


# ─── OpenAI-compatible path (openai SDK) ──────────────────────────────────────

def _review_with_openai(code: str, language: str) -> dict:
    """Use the openai Python SDK with the configured OpenAI-compatible endpoint."""
    api_key = os.getenv("OPENAI_API_KEY")
    base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
    model_name = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

    client = OpenAI(api_key=api_key, base_url=base_url)

    user_prompt = _USER_TEMPLATE.format(language=language, code=code)

    response = client.chat.completions.create(
        model=model_name,
        temperature=0.1,
        timeout=120,
        messages=[
            {"role": "system", "content": _SYSTEM_MSG},
            {"role": "user", "content": user_prompt},
        ],
    )

    content = response.choices[0].message.content or ""

    try:
        return normalize_feedback(extract_json(content))
    except Exception as exc:
        logger.error("Invalid AI JSON response: %s — %s", exc, content)
        err = ValueError("The AI provider returned an invalid JSON response. Please retry.")
        err.status_code = 502  # type: ignore[attr-defined]
        raise err


# ─── Public entry point ───────────────────────────────────────────────────────

def review_code_with_ai(code: str, language: str) -> dict:
    """
    Main entry point for AI code review.
    Automatically selects Gemini native API or OpenAI-compatible endpoint
    based on which API keys are configured — identical logic to aiReviewService.js.
    """
    openai_key = os.getenv("OPENAI_API_KEY")
    google_key = os.getenv("GOOGLE_API_KEY")

    if not openai_key and not google_key:
        err = ValueError("OPENAI_API_KEY or GOOGLE_API_KEY is not configured.")
        err.status_code = 500  # type: ignore[attr-defined]
        raise err

    # Prefer native Gemini when only GOOGLE_API_KEY is set (matches JS logic)
    if not openai_key and google_key:
        return _review_with_gemini(code, language)

    return _review_with_openai(code, language)
