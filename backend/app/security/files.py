"""Secure private file upload validation, hashing, and retrieval."""

import hashlib
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import HTTPException, UploadFile

from app.core.config import (
    DEFAULT_EVIDENCE_RETENTION_DAYS,
    MAX_UPLOAD_BYTES,
    PRIVATE_UPLOAD_DIR,
)

ALLOWED_EVIDENCE_TYPES = {
    "image/jpeg": {".jpg", ".jpeg"},
    "image/png": {".png"},
    "application/pdf": {".pdf"},
}

ALLOWED_DOCUMENT_TYPES = {
    **ALLOWED_EVIDENCE_TYPES,
    "text/plain": {".txt"},
}


def _check_magic_bytes(content: bytes, mime_type: str) -> bool:
    if mime_type == "image/jpeg":
        return content.startswith(b"\xff\xd8\xff")
    if mime_type == "image/png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if mime_type == "application/pdf":
        return content.startswith(b"%PDF-")
    if mime_type == "text/plain":
        try:
            content.decode("utf-8")
            return b"\x00" not in content
        except UnicodeDecodeError:
            return False
    return False


async def validate_and_read_upload(
    upload: UploadFile,
    *,
    allowed_map: dict[str, set[str]],
    max_bytes: int = MAX_UPLOAD_BYTES,
) -> tuple[bytes, str, str, str]:
    filename = Path(upload.filename or "upload").name
    ext = Path(filename).suffix.lower()
    mime_type = (upload.content_type or "").lower().split(";")[0].strip()

    if mime_type not in allowed_map or ext not in allowed_map[mime_type]:
        allowed_desc = ", ".join(sorted(e for s in allowed_map.values() for e in s))
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type. Allowed extensions: {allowed_desc}.",
        )

    content = await upload.read(max_bytes + 1)
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB.",
        )

    if not _check_magic_bytes(content, mime_type):
        raise HTTPException(
            status_code=400,
            detail="File content does not match the declared file type signature.",
        )

    sha256_hash = hashlib.sha256(content).hexdigest()
    return content, filename, mime_type, sha256_hash


def store_private_file(content: bytes, ext: str) -> tuple[str, str]:
    safe_ext = ext if ext.startswith(".") and ext[1:].isalnum() else ".bin"
    stored_filename = f"{uuid.uuid4().hex}{safe_ext}"
    target = (PRIVATE_UPLOAD_DIR / stored_filename).resolve()
    if PRIVATE_UPLOAD_DIR.resolve() not in target.parents:
        raise HTTPException(status_code=400, detail="Invalid upload storage path.")
    target.write_bytes(content)
    retention = (
        datetime.now(timezone.utc) + timedelta(days=DEFAULT_EVIDENCE_RETENTION_DAYS)
    ).replace(microsecond=0).isoformat()
    return stored_filename, retention


def resolve_private_file(stored_filename: str) -> Path:
    safe_name = Path(stored_filename).name
    target = (PRIVATE_UPLOAD_DIR / safe_name).resolve()
    if PRIVATE_UPLOAD_DIR.resolve() not in target.parents or not target.is_file():
        raise HTTPException(status_code=404, detail="Evidence file not found.")
    return target
