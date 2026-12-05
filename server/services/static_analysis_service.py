"""
Static Analysis Service — Python port of server/src/services/staticAnalysisService.js

Runs deterministic static checks before the LLM review:
  - Regex-based rules for JavaScript, TypeScript, Python
  - Python AST analysis for Python code (replaces @babel/parser for Python files)
  - JS/TS regex-only analysis (Babel cannot run in Python)
  - File size / line count checks

Returns the same structure as the JS version:
  {bugsAndIssues, optimizationSuggestions, securityRisks, cleanCodeRecommendations}
"""
import ast
import logging
import re
from dataclasses import dataclass, field
from typing import Literal

logger = logging.getLogger(__name__)

Category = Literal["bugsAndIssues", "optimizationSuggestions", "securityRisks", "cleanCodeRecommendations"]


@dataclass
class Rule:
    pattern: re.Pattern
    message: str
    category: Category = "bugsAndIssues"


def _rule(pattern: str, message: str, category: Category = "bugsAndIssues") -> Rule:
    return Rule(re.compile(pattern), message, category)


# ─── Regex rule sets (identical to staticAnalysisService.js) ─────────────────

_RULES: dict[str, list[Rule]] = {
    "JavaScript": [
        _rule(r"\beval\s*\(", "Avoid eval(); it can execute untrusted code.", "securityRisks"),
        _rule(r"\binnerHTML\s*=", "Assigning innerHTML can introduce XSS; prefer textContent or sanitized HTML.", "securityRisks"),
        _rule(r"\bvar\s+", "Prefer let or const instead of var for block scoping.", "cleanCodeRecommendations"),
        _rule(r"console\.log\s*\(", "Remove console.log calls from production paths.", "cleanCodeRecommendations"),
        _rule(r"==(?!=)", "Use strict equality to avoid coercion surprises.", "bugsAndIssues"),
        _rule(r"(api[_-]?key|secret|password|token)\s*[:=]\s*[\"'][^\"']+[\"']", "A hardcoded secret-like value was detected.", "securityRisks"),
    ],
    "TypeScript": [
        _rule(r"\bany\b", "Avoid broad any types when a precise type can describe the value.", "cleanCodeRecommendations"),
        _rule(r"\beval\s*\(", "Avoid eval(); it can execute untrusted code.", "securityRisks"),
        _rule(r"\binnerHTML\s*=", "Assigning innerHTML can introduce XSS; prefer sanitized rendering.", "securityRisks"),
    ],
    "Python": [
        _rule(r"\beval\s*\(", "Avoid eval(); it can execute untrusted code.", "securityRisks"),
        _rule(r"\bexec\s*\(", "Avoid exec(); it can execute untrusted code.", "securityRisks"),
        _rule(r"except\s*:", "Avoid bare except clauses; catch specific exception types.", "bugsAndIssues"),
        _rule(r"(api[_-]?key|secret|password|token)\s*=\s*[\"'][^\"']+[\"']", "A hardcoded secret-like value was detected.", "securityRisks"),
    ],
}


def _add_unique(items: list, message: str) -> None:
    if message not in items:
        items.append(message)


# ─── Python AST analysis ──────────────────────────────────────────────────────

def _analyze_python_ast(code: str, result: dict) -> None:
    """
    Use Python's built-in ast module to perform structural analysis.
    Replaces the @babel/parser JS AST analysis for Python code files.
    """
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        result["bugsAndIssues"].append(f"Python syntax error: {exc.msg} (line {exc.lineno})")
        return

    for node in ast.walk(tree):
        # Detect functions with too many parameters
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            param_count = len(node.args.args) + len(node.args.posonlyargs) + len(node.args.kwonlyargs)
            if param_count > 5:
                _add_unique(
                    result["cleanCodeRecommendations"],
                    f"AST: function '{node.name}' has many parameters ({param_count}); consider an options dict.",
                )

        # Detect eval/exec calls
        if isinstance(node, ast.Call):
            func = node.func
            if isinstance(func, ast.Name) and func.id in ("eval", "exec"):
                _add_unique(
                    result["securityRisks"],
                    f"AST: {func.id}() call found; remove dynamic code execution.",
                )

        # Detect bare except clauses
        if isinstance(node, ast.ExceptHandler) and node.type is None:
            _add_unique(
                result["bugsAndIssues"],
                "AST: bare except clause found; catch specific exception types.",
            )

        # Detect mutable default arguments
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            for default in node.args.defaults:
                if isinstance(default, (ast.List, ast.Dict, ast.Set)):
                    _add_unique(
                        result["bugsAndIssues"],
                        f"AST: function '{node.name}' uses a mutable default argument (list/dict/set); use None and initialise inside the function.",
                    )
                    break


# ─── JS/TS regex-based structural checks ─────────────────────────────────────

def _analyze_js_ts_regex(code: str, result: dict) -> None:
    """
    Regex-based structural checks for JS/TS code.
    Mirrors the AST checks from analyzeJavaScriptAst() in the JS version
    as best as possible without a JS parser.
    """
    # var declarations
    if re.search(r"^var\s+", code, re.MULTILINE):
        _add_unique(result["cleanCodeRecommendations"], "AST: var declaration found; prefer let or const.")

    # Loose equality
    if re.search(r"==(?!=)", code):
        _add_unique(result["bugsAndIssues"], "AST: loose equality operator found; prefer strict equality.")

    # eval() call
    if re.search(r"\beval\s*\(", code):
        _add_unique(result["securityRisks"], "AST: eval() call found; remove dynamic code execution.")

    # innerHTML assignment
    if re.search(r"\.innerHTML\s*=", code):
        _add_unique(result["securityRisks"], "AST: innerHTML assignment found; sanitize or avoid HTML injection.")

    # Functions with many comma-separated params (heuristic)
    for match in re.finditer(r"function\s+\w+\s*\(([^)]{40,})\)", code):
        params = match.group(1).split(",")
        if len(params) > 5:
            _add_unique(
                result["cleanCodeRecommendations"],
                "AST: function has many parameters; consider an options object.",
            )


# ─── Public entry point ───────────────────────────────────────────────────────

def analyze_static_code(code: str, language: str) -> dict:
    """
    Run all static analysis checks on the provided code.
    Returns the same result shape as analyzeStaticCode() in the JS version.
    """
    active_rules = _RULES.get(language, _RULES.get("JavaScript", []))

    result: dict = {
        "bugsAndIssues": [],
        "optimizationSuggestions": [],
        "securityRisks": [],
        "cleanCodeRecommendations": [],
    }

    # Language-specific structural analysis
    if language == "Python":
        _analyze_python_ast(code, result)
    elif language in ("JavaScript", "TypeScript"):
        _analyze_js_ts_regex(code, result)

    # Apply regex rules
    for rule in active_rules:
        if rule.pattern.search(code):
            _add_unique(result[rule.category], rule.message)

    # File-size checks
    if len(code) > 10_000:
        result["optimizationSuggestions"].append(
            "Consider splitting this large file into smaller modules with focused ownership."
        )

    if code.count("\n") > 300:
        result["cleanCodeRecommendations"].append(
            "This file is large; extract cohesive functions or classes to improve reviewability."
        )

    return result
