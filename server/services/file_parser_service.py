"""
File parser service — Python port of server/src/services/fileParserService.js

Handles uploaded source-code files:
  - Reads bytes from Flask FileStorage
  - Infers programming language from file extension
  - Returns {code, fileName, language}
"""
from werkzeug.datastructures import FileStorage

# Extension → language mapping (identical to fileParserService.js)
LANGUAGE_BY_EXTENSION: dict[str, str] = {
    "js": "JavaScript",
    "jsx": "JavaScript",
    "ts": "TypeScript",
    "tsx": "TypeScript",
    "py": "Python",
    "java": "Java",
    "cpp": "C++",
    "cc": "C++",
    "cxx": "C++",
    "c": "C++",
    "go": "Go",
    "rs": "Rust",
    "php": "PHP",
    "rb": "Ruby",
    "txt": "JavaScript",
}


def infer_language_from_filename(file_name: str = "") -> str:
    """Return the programming language for the given filename."""
    ext = file_name.rsplit(".", 1)[-1].lower() if "." in file_name else ""
    return LANGUAGE_BY_EXTENSION.get(ext, "JavaScript")


def parse_uploaded_file(file: FileStorage | None) -> dict:
    """
    Parse an uploaded file from Flask's request.files.
    Raises ValueError with statusCode attribute on error.
    """
    if file is None:
        err = ValueError("Upload a source file.")
        err.status_code = 400  # type: ignore[attr-defined]
        raise err

    raw = file.read()
    if not raw:
        err = ValueError("Uploaded file is empty.")
        err.status_code = 400  # type: ignore[attr-defined]
        raise err

    # Enforce 1 MB limit (consistent with multer limits in reviewRoutes.js)
    if len(raw) > 1024 * 1024:
        err = ValueError("Uploaded file is too large. Maximum size is 1MB.")
        err.status_code = 413  # type: ignore[attr-defined]
        raise err

    code = raw.decode("utf-8", errors="replace").strip()
    if not code:
        err = ValueError("Uploaded file is empty.")
        err.status_code = 400  # type: ignore[attr-defined]
        raise err

    file_name = file.filename or ""
    return {
        "code": code,
        "fileName": file_name,
        "language": infer_language_from_filename(file_name),
    }
