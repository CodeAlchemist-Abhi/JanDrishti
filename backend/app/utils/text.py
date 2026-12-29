"""Shared utility helpers."""

import re
from datetime import datetime, timezone


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def detect_language(text: str) -> str:
    if not text:
        return "en"
    telugu_count = len(re.findall(r"[\u0C00-\u0C7F]", text))
    hindi_count = len(re.findall(r"[\u0900-\u097F]", text))
    if telugu_count > 0 or hindi_count > 0:
        return "te" if telugu_count >= hindi_count else "hi"
    return "en"


def clean_tts_text(text: str) -> str:
    cleaned = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    cleaned = re.sub(r"^\s*\d+[.)]\s*", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"^\s*[-*+]\s+", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"^\s*#{1,6}\s*", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"[*_`~#]", "", cleaned)
    cleaned = re.sub(r"\n+", ". ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned.strip()
