"""Health and root endpoints (preserved contract)."""

from fastapi import APIRouter

from app.ai.gemini import is_gemini_configured
from app.core.config import APP_VERSION, SARVAM_STT_MODEL, SARVAM_TTS_MODEL
from app.services.sarvam import is_sarvam_configured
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
    sarvam_ok = is_sarvam_configured()
    piper_ok = is_telugu_tts_available()
    return {
        "status": "healthy",
        "application": "JanDrishti",
        "version": APP_VERSION,
        "gemini_configured": is_gemini_configured(),
        "sarvam_configured": sarvam_ok,
        "sarvam_tts_model": SARVAM_TTS_MODEL if sarvam_ok else None,
        "sarvam_stt_model": SARVAM_STT_MODEL if sarvam_ok else None,
        "telugu_stt_available": sarvam_ok,
        "telugu_tts_available": sarvam_ok or piper_ok,
        "telugu_tts_primary": "sarvam" if sarvam_ok else "piper",
        "telugu_tts_fallback": "piper" if piper_ok else None,
        "telugu_tts_loaded": is_telugu_tts_loaded(),
        "telugu_tts_mode": "in_process",
        "tts_engine": "sarvam_with_piper_fallback" if (sarvam_ok and piper_ok) else ("sarvam" if sarvam_ok else "piper"),
        "supported_languages": ["en", "te", "hi"],
    }
