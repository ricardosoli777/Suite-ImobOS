import base64
import io
import logging
from urllib.parse import quote

import requests

from services.model_catalog_service import PROVIDER_DEFAULT_MODELS, is_valid_model_id

logger = logging.getLogger("klead.transcription")


def _infer_audio_mimetype(filename: str, mimetype: str = "") -> str:
    clean = (mimetype or "").split(";")[0].strip().lower()
    if clean:
        return clean
    lower = (filename or "").lower()
    if lower.endswith(".mp3"):
        return "audio/mpeg"
    if lower.endswith((".m4a", ".mp4")):
        return "audio/mp4"
    if lower.endswith(".wav"):
        return "audio/wav"
    return "audio/ogg"


def transcribe_audio(
    audio_bytes: bytes,
    filename: str,
    llm_provider: str,
    llm_api_key: str,
    openai_key: str = "",
    gemini_model: str = "",
    mimetype: str = "",
) -> str:
    """
    Transcreve áudio usando Groq Whisper (gratuito), Google Gemini (inlineData)
    ou OpenAI Whisper (fallback explícito).
    Retorna texto transcrito ou string vazia em caso de falha.
    """
    provider = (llm_provider or "").strip().lower()
    clean_llm_key = (llm_api_key or "").strip()

    # Groq Whisper — gratuito, até 7.200 min/dia
    if provider == "groq" and clean_llm_key:
        try:
            from groq import Groq
            client = Groq(api_key=clean_llm_key)
            buf = io.BytesIO(audio_bytes)
            buf.name = filename or "audio.ogg"
            result = client.audio.transcriptions.create(
                model="whisper-large-v3",
                file=buf,
                language="pt",
            )
            text = (result.text or "").strip()
            if text:
                logger.info(f"[Transcription] Groq: {text[:80]}")
                return text
        except Exception as e:
            logger.info(f"[Transcription] Groq falhou: {e}")

    # Google Gemini — áudio inline via generateContent (sem vazar chave na URL/logs)
    if provider == "gemini" and clean_llm_key:
        try:
            model = (gemini_model or "").strip() or PROVIDER_DEFAULT_MODELS["gemini"]
            if not is_valid_model_id(model):
                raise ValueError("Identificador de modelo inválido")
            mime = _infer_audio_mimetype(filename, mimetype)
            encoded = base64.b64encode(audio_bytes).decode("ascii")
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{quote(model, safe='')}:generateContent"
            resp = requests.post(
                url,
                headers={"x-goog-api-key": clean_llm_key, "Content-Type": "application/json"},
                json={
                    "contents": [
                        {
                            "role": "user",
                            "parts": [
                                {"text": "Transcreva fielmente este áudio em português do Brasil. Retorne apenas o texto falado, sem comentários."},
                                {"inlineData": {"mimeType": mime, "data": encoded}},
                            ],
                        }
                    ],
                    "generationConfig": {"temperature": 0.0, "maxOutputTokens": 1200},
                },
                timeout=90,
                allow_redirects=False,
            )
            if resp.status_code >= 400:
                raise RuntimeError(f"Gemini HTTP {resp.status_code}")
            candidates = resp.json().get("candidates") or []
            parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
            text = "".join(str(p.get("text", "")) for p in parts if isinstance(p, dict) and not p.get("thought")).strip()
            if text:
                logger.info(f"[Transcription] Gemini: {text[:80]}")
                return text
        except Exception as e:
            logger.info(f"[Transcription] Gemini falhou: {type(e).__name__}: {e}")

    # OpenAI Whisper — fallback pago apenas com chave OpenAI explícita
    key = (openai_key or "").strip() or (clean_llm_key if provider == "openai" else "")
    if key:
        try:
            from openai import OpenAI
            client = OpenAI(api_key=key, timeout=120, max_retries=1)
            buf = io.BytesIO(audio_bytes)
            buf.name = filename or "audio.ogg"
            result = client.audio.transcriptions.create(
                model="whisper-1",
                file=buf,
                language="pt",
            )
            text = (result.text or "").strip()
            if text:
                logger.info(f"[Transcription] OpenAI: {text[:80]}")
                return text
        except Exception as e:
            logger.info(f"[Transcription] OpenAI falhou: {e}")

    return ""
