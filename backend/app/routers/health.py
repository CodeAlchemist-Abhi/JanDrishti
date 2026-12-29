"""Health and root endpoints (preserved contract)."""

from fastapi import APIRouter

from app.ai.gemini import is_gemini_configured
from app.core.config import APP_VERSION
from app.services.tts import is_telugu_tts_available, is_telugu_tts_loaded

router = APIRouter()


@router.get("/")
def home():
    return {
        "message": "Welcome to JanDrishti API",
        "status": "running",
        "version": APP_VERSION,
    }


@router.get("/health")
def health_check():
    return {
        "status": "healthy",
        "application": "JanDrishti",
        "version": APP_VERSION,
        "gemini_configured": is_gemini_configured(),
        "telugu_tts_available": is_telugu_tts_available(),
        "telugu_tts_loaded": is_telugu_tts_loaded(),
        "telugu_tts_mode": "in_process",
        "tts_engine": "piper",
        "supported_languages": ["en", "te", "hi"],
    }
