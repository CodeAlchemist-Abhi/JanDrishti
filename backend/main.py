
import io
import os
import re
import threading
import time
import wave
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

from google import genai
from piper_tts import PiperVoice


# Load environment variables
BASE_DIR = Path(__file__).resolve().parent
ENV_FILE = BASE_DIR / ".env"
load_dotenv(dotenv_path=ENV_FILE, override=True)

# Initialize Gemini
api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
client = genai.Client(api_key=api_key) if api_key else None

# Project paths
VOICE_DIR = BASE_DIR / "voices" / "telugu"
TELUGU_MODEL = VOICE_DIR / "te_IN-venkatesh-medium.onnx"
TELUGU_CONFIG = VOICE_DIR / "te_IN-venkatesh-medium.onnx.json"

# Persistent in-process Piper voice instance (avoids spawning piper.exe and
# reloading the 63.5 MB ONNX model from disk on every request).
_PIPER_VOICE: PiperVoice | None = None
_PIPER_LOAD_MS: float | None = None
PIPER_LOAD_LOCK = threading.Lock()
PIPER_SYNTH_LOCK = threading.Lock()
MAX_TTS_CHARS = 4000

LANGUAGE_LABELS = {
    "en": "English",
    "te": "Telugu (తెలుగు)",
    "hi": "Hindi (हिन्दी)",
}

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
extra_origins = [
    origin.strip()
    for origin in (os.getenv("CORS_ORIGINS") or "").split(",")
    if origin.strip()
]
ALLOWED_ORIGINS = list(dict.fromkeys(DEFAULT_CORS_ORIGINS + extra_origins))


def is_telugu_tts_available() -> bool:
    return all(
        path.is_file() and path.stat().st_size > 0
        for path in (TELUGU_MODEL, TELUGU_CONFIG)
    )


def get_piper_voice() -> tuple[PiperVoice, float]:
    """Return the cached PiperVoice instance and load duration in ms (0 if warm)."""
    global _PIPER_VOICE, _PIPER_LOAD_MS

    if _PIPER_VOICE is not None:
        return _PIPER_VOICE, 0.0

    with PIPER_LOAD_LOCK:
        if _PIPER_VOICE is not None:
            return _PIPER_VOICE, 0.0

        if not is_telugu_tts_available():
            raise FileNotFoundError("Telugu Piper voice model or config file is missing.")

        t0 = time.perf_counter()
        voice = PiperVoice.load(
            TELUGU_MODEL,
            config_path=TELUGU_CONFIG,
            use_cuda=False,
        )
        load_ms = (time.perf_counter() - t0) * 1000.0
        _PIPER_VOICE = voice
        _PIPER_LOAD_MS = load_ms
        print(f"[TTS] Loaded Piper Telugu voice in-process in {load_ms:.0f} ms")
        return voice, load_ms


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if is_telugu_tts_available():
        try:
            get_piper_voice()
        except Exception as error:
            print(f"[TTS] Startup preload failed (will retry on request): {error}")
    yield


app = FastAPI(
    title="JanDrishti API",
    description="AI-Powered Real-Time Governance and Accountability Platform",
    version="1.0.0",
    lifespan=lifespan,
)


# Frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[
        "Server-Timing",
        "X-TTS-Load-Ms",
        "X-TTS-Synth-Ms",
        "X-TTS-Total-Ms",
        "X-TTS-Audio-Duration-Ms",
    ],
)


class ChatRequest(BaseModel):
    message: str


class TTSRequest(BaseModel):
    text: str


def detect_language(message: str) -> str:
    telugu_count = len(re.findall(r"[\u0C00-\u0C7F]", message))
    hindi_count = len(re.findall(r"[\u0900-\u097F]", message))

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


def validate_wav_bytes(wav_bytes: bytes) -> float:
    """Validate WAV bytes in memory and return audio duration in milliseconds."""
    if len(wav_bytes) <= 44:
        raise RuntimeError("Piper did not generate valid audio frames.")

    with wave.open(io.BytesIO(wav_bytes), "rb") as wav_file:
        frames = wav_file.getnframes()
        rate = wav_file.getframerate()
        if frames <= 0 or rate <= 0:
            raise RuntimeError("Generated WAV buffer contains no audio frames.")
        return (frames / rate) * 1000.0


def demo_response(message: str) -> dict:
    language = detect_language(message)
    text = message.lower().strip()

    # English
    if language == "en":
        if re.search(r"\b(hello|hi|hey)\b", text):
            reply = (
                "Hello! Welcome to JanDrishti. "
                "I can help you understand government services, "
                "required documents, application procedures and "
                "officer availability."
            )
        elif re.search(r"\b(jandrishti|jan\s+drishti)\b", text):
            reply = (
                "JanDrishti is an AI-powered citizen governance "
                "platform. It aims to make government services "
                "more accessible and improve transparency and "
                "accountability through multilingual assistance "
                "and officer availability monitoring."
            )
        else:
            reply = (
                "Welcome to JanDrishti! I can help you with "
                "government certificates, public services, "
                "required documents and application procedures. "
                "Please mention the service or certificate you "
                "need assistance with. "
                "This is a demonstration response, not a verified "
                "government instruction."
            )

    # Telugu
    elif language == "te":
        if any(word in text for word in ["హలో", "నమస్కారం"]):
            reply = (
                "నమస్కారం! జన్ దృష్టికి స్వాగతం. "
                "ప్రభుత్వ సేవలు, అవసరమైన పత్రాలు, "
                "దరఖాస్తు విధానాలు మరియు అధికారుల "
                "అందుబాటు గురించి మీకు సహాయం చేయగలను."
            )
        else:
            reply = (
                "జన్ దృష్టికి స్వాగతం! ప్రభుత్వ ధృవపత్రాలు, "
                "ప్రజా సేవలు, అవసరమైన పత్రాలు మరియు "
                "దరఖాస్తు విధానాల గురించి మీకు సహాయం చేయగలను. "
                "మీకు ఏ సేవ గురించి సమాచారం కావాలో చెప్పండి. "
                "ఇది ప్రదర్శన కోసం రూపొందించిన సమాధానం మాత్రమే; "
                "ధృవీకరించిన ప్రభుత్వ సూచన కాదు."
            )

    # Hindi
    else:
        if any(word in text for word in ["नमस्ते", "नमस्कार", "हैलो", "हेलो"]):
            reply = (
                "नमस्ते! जनदृष्टि में आपका स्वागत है। "
                "मैं सरकारी सेवाओं, आवश्यक दस्तावेजों, "
                "आवेदन प्रक्रियाओं और अधिकारियों की उपलब्धता "
                "के बारे में आपकी सहायता कर सकता हूँ।"
            )
        else:
            reply = (
                "जनदृष्टि में आपका स्वागत है! मैं सरकारी "
                "प्रमाणपत्रों, सार्वजनिक सेवाओं, आवश्यक "
                "दस्तावेजों और आवेदन प्रक्रियाओं के बारे में "
                "आपकी सहायता कर सकता हूँ। कृपया बताएं कि "
                "आपको किस सेवा की जानकारी चाहिए। "
                "यह केवल एक डेमो उत्तर है, सत्यापित सरकारी "
                "निर्देश नहीं।"
            )

    return {
        "reply": reply,
        "demo_mode": True,
        "source": "demo_fallback",
        "language": language,
    }


@app.get("/")
def home():
    return {
        "message": "Welcome to JanDrishti API",
        "status": "running",
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "application": "JanDrishti",
        "version": "1.0.0",
        "gemini_configured": client is not None,
        "telugu_tts_available": is_telugu_tts_available(),
        "telugu_tts_loaded": _PIPER_VOICE is not None,
        "telugu_tts_mode": "in_process",
        "tts_engine": "piper",
        "supported_languages": ["en", "te", "hi"],
    }


@app.post("/api/chat")
def chat(request: ChatRequest):
    chat_t0 = time.perf_counter()
    user_message = request.message.strip()

    if not user_message:
        return {
            "reply": "Please enter a message.",
            "demo_mode": True,
            "source": "demo_fallback",
            "language": "en",
        }

    detected_language = detect_language(user_message)
    target_language = LANGUAGE_LABELS[detected_language]

    # Use demo mode if Gemini is not configured
    if not client:
        return demo_response(user_message)

    try:
        gemini_t0 = time.perf_counter()
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=f"""
You are JanDrishti, a multilingual Indian citizen governance assistant.

REQUIRED RESPONSE LANGUAGE: {target_language}

LANGUAGE RULES:
1. Reply strictly and entirely in {target_language}.
2. Do NOT mix greetings from other languages (for example, do not write "Namaste" in an English reply).
3. Do NOT add unnecessary English words or parenthetical translations in Telugu or Hindi replies unless an official portal name or acronym has no local form.
4. Use a natural greeting in {target_language} only if greeting is appropriate.

RESPONSE RULES:
1. Be polite, clear and concise.
2. Explain procedures using numbered steps when helpful.
3. Never invent government rules, fees or deadlines.
4. Clearly mention when information is uncertain or varies by state.
5. Recommend official government sources for verification.
6. Never claim that simulated attendance data is real.

Your purpose is to help citizens understand government services, certificates, documents, procedures and officer availability.

Citizen's message:
{user_message}
""",
        )
        gemini_ms = (time.perf_counter() - gemini_t0) * 1000.0

        reply_text = (getattr(response, "text", None) or "").strip()
        if not reply_text:
            return demo_response(user_message)

        reply_lang = detect_language(reply_text)
        total_ms = (time.perf_counter() - chat_t0) * 1000.0
        print(
            f"[CHAT] lang={reply_lang} source=gemini "
            f"gemini_ms={gemini_ms:.0f} total_ms={total_ms:.0f} "
            f"reply_chars={len(reply_text)}"
        )

        return {
            "reply": reply_text,
            "demo_mode": False,
            "source": "gemini",
            "language": reply_lang,
            "timing_ms": {
                "gemini": round(gemini_ms, 1),
                "total": round(total_ms, 1),
            },
        }

    except Exception as e:
        print(f"Gemini unavailable: {e}")
        print("Switching to JanDrishti Demo Fallback Mode.")

        return demo_response(user_message)


# Telugu Text-to-Speech endpoint using persistent in-process PiperVoice
@app.post("/api/tts")
def generate_telugu_speech(request: TTSRequest):
    tts_t0 = time.perf_counter()
    cleaned_text = clean_tts_text(request.text)

    if not cleaned_text or not re.search(
        r"[\w\u0900-\u097F\u0C00-\u0C7F]", cleaned_text
    ):
        raise HTTPException(
            status_code=400,
            detail="Text must contain speakable characters.",
        )

    if len(cleaned_text) > MAX_TTS_CHARS:
        raise HTTPException(
            status_code=400,
            detail=f"Text is too long for speech synthesis (max {MAX_TTS_CHARS} characters).",
        )

    if not is_telugu_tts_available():
        raise HTTPException(
            status_code=500,
            detail="Piper or Telugu voice model files are missing.",
        )

    try:
        voice, load_ms = get_piper_voice()

        wav_buffer = io.BytesIO()
        synth_t0 = time.perf_counter()
        with PIPER_SYNTH_LOCK:
            with wave.open(wav_buffer, "wb") as wav_file:
                voice.synthesize_wav(cleaned_text, wav_file)
        synth_ms = (time.perf_counter() - synth_t0) * 1000.0

        wav_bytes = wav_buffer.getvalue()
        audio_duration_ms = validate_wav_bytes(wav_bytes)
        total_ms = (time.perf_counter() - tts_t0) * 1000.0

        print(
            f"[TTS] chars={len(cleaned_text)} load_ms={load_ms:.0f} "
            f"synth_ms={synth_ms:.0f} total_ms={total_ms:.0f} "
            f"audio_s={audio_duration_ms / 1000.0:.2f} bytes={len(wav_bytes)}"
        )

        return Response(
            content=wav_bytes,
            media_type="audio/wav",
            headers={
                "Content-Disposition": 'inline; filename="jandrishti-telugu.wav"',
                "Cache-Control": "no-store",
                "Server-Timing": (
                    f"load;dur={load_ms:.1f}, "
                    f"synth;dur={synth_ms:.1f}, "
                    f"total;dur={total_ms:.1f}"
                ),
                "X-TTS-Load-Ms": f"{load_ms:.1f}",
                "X-TTS-Synth-Ms": f"{synth_ms:.1f}",
                "X-TTS-Total-Ms": f"{total_ms:.1f}",
                "X-TTS-Audio-Duration-Ms": f"{audio_duration_ms:.1f}",
            },
        )

    except FileNotFoundError as error:
        print("TTS model error:", error)
        raise HTTPException(
            status_code=500,
            detail="Piper or Telugu voice model files are missing.",
        )

    except Exception as error:
        print("TTS error:", error)
        raise HTTPException(
            status_code=500,
            detail="Unable to generate Telugu speech.",
        )
