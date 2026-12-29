"""Google Gemini integration with strict multilingual rules and graceful demo fallback."""

import re
import time
from typing import Any

from google import genai

from app.core.config import GEMINI_API_KEY, GEMINI_MODEL, LANGUAGE_LABELS
from app.utils.text import detect_language

client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None


def is_gemini_configured() -> bool:
    return client is not None


def demo_response(message: str) -> dict[str, Any]:
    language = detect_language(message)
    text = message.lower().strip()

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


def generate_text(
    prompt: str,
    *,
    preferred_language: str | None = None,
    fallback_text: str | None = None,
) -> dict[str, Any]:
    """Run a single Gemini call with timing metrics and graceful fallback."""
    t0 = time.perf_counter()
    if not client:
        return {
            "text": fallback_text or "",
            "source": "demo_fallback",
            "demo_mode": True,
            "gemini_ms": 0.0,
            "total_ms": round((time.perf_counter() - t0) * 1000.0, 1),
        }

    try:
        gemini_t0 = time.perf_counter()
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
        )
        gemini_ms = (time.perf_counter() - gemini_t0) * 1000.0
        text = (getattr(response, "text", None) or "").strip()
        if not text:
            return {
                "text": fallback_text or "",
                "source": "demo_fallback",
                "demo_mode": True,
                "gemini_ms": round(gemini_ms, 1),
                "total_ms": round((time.perf_counter() - t0) * 1000.0, 1),
            }
        return {
            "text": text,
            "source": "gemini",
            "demo_mode": False,
            "gemini_ms": round(gemini_ms, 1),
            "total_ms": round((time.perf_counter() - t0) * 1000.0, 1),
            "language": detect_language(text) if not preferred_language else preferred_language,
        }
    except Exception as exc:
        print(f"Gemini unavailable: {exc}")
        return {
            "text": fallback_text or "",
            "source": "demo_fallback",
            "demo_mode": True,
            "gemini_ms": 0.0,
            "total_ms": round((time.perf_counter() - t0) * 1000.0, 1),
        }


def generate_chat_reply(user_message: str) -> dict[str, Any]:
    chat_t0 = time.perf_counter()
    cleaned = user_message.strip()
    if not cleaned:
        return {
            "reply": "Please enter a message.",
            "demo_mode": True,
            "source": "demo_fallback",
            "language": "en",
        }

    detected_language = detect_language(cleaned)
    target_language = LANGUAGE_LABELS[detected_language]
    if not client:
        return demo_response(cleaned)

    prompt = f"""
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
7. Never claim a citizen allegation proves officer misconduct.

Your purpose is to help citizens understand government services, certificates, documents, procedures and officer availability.

Citizen's message:
{cleaned}
"""
    res = generate_text(prompt, fallback_text=None)
    if res["source"] != "gemini" or not res["text"]:
        print("Switching to JanDrishti Demo Fallback Mode.")
        return demo_response(cleaned)

    reply_text = res["text"]
    reply_lang = detect_language(reply_text)
    total_ms = (time.perf_counter() - chat_t0) * 1000.0
    print(
        f"[CHAT] lang={reply_lang} source=gemini "
        f"gemini_ms={res['gemini_ms']:.0f} total_ms={total_ms:.0f} "
        f"reply_chars={len(reply_text)}"
    )
    return {
        "reply": reply_text,
        "demo_mode": False,
        "source": "gemini",
        "language": reply_lang,
        "timing_ms": {
            "gemini": res["gemini_ms"],
            "total": round(total_ms, 1),
        },
    }
