import logging

logger = logging.getLogger("klead.openai")

import time
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import requests
from openai import OpenAI

from services.model_catalog_service import PROVIDER_DEFAULT_MODELS, is_valid_model_id

BRAZIL_TZ = timezone(timedelta(hours=-3))
GROQ_BASE_URL = "https://api.groq.com/openai/v1"
GROQ_PREFIXES = ("llama", "mixtral", "gemma", "meta-llama/", "qwen/", "openai/gpt-oss", "groq/")


def _saudacao() -> str:
    hora = datetime.now(BRAZIL_TZ).hour
    if 5 <= hora < 12:
        return "bom dia"
    if 12 <= hora < 18:
        return "boa tarde"
    return "boa noite"


def _contact_context(name: str, phone: str = "", contact: dict | None = None) -> str:
    fields = {
        "nome": name if name and name != "Contato" else "amigo(a)",
        "telefone": phone or "",
    }
    if contact:
        for key, value in contact.items():
            if key in ("name", "number", "phone"):
                continue
            if value is not None and str(value).strip():
                fields[str(key)] = str(value).strip()
    return "\n".join(f"- {key}: {value}" for key, value in fields.items() if value)


def _clean_message(text: str | None) -> str:
    text = (text or "").strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in ("'", '"'):
        text = text[1:-1].strip()
    for prefix in ("Mensagem:", "Texto:", "Resposta:"):
        if text.lower().startswith(prefix.lower()):
            text = text[len(prefix):].strip()
    return text


def create_chat_completion(client: OpenAI, use_groq: bool, tokens: int = 220, **kwargs):
    """
    Wrapper com fallback automatico para incompatibilidades comuns entre
    modelos/providers OpenAI-compatible:
    - nome do parametro de limite de tokens (max_tokens vs max_completion_tokens)
    - modelos que so aceitam temperature padrao (ex: familia gpt-5.x/o-series
      rejeita qualquer valor de temperature diferente de 1)
    Tenta de novo removendo/trocando o que a API reclamar, sem precisar saber
    de antemao quais restricoes cada modelo tem.
    """
    token_param = "max_tokens" if use_groq else "max_completion_tokens"
    attempt_kwargs = dict(kwargs)
    model_name = str(attempt_kwargs.get("model") or "").strip().lower()
    is_reasoning_model = (not use_groq) and model_name.startswith(("gpt-5", "o1", "o3", "o4"))
    effective_tokens = max(tokens, 2048) if is_reasoning_model else tokens
    if is_reasoning_model:
        attempt_kwargs.pop("temperature", None)
        attempt_kwargs.setdefault("reasoning_effort", "low")
    for _ in range(4):
        try:
            return client.chat.completions.create(**attempt_kwargs, **{token_param: effective_tokens})
        except Exception as exc:
            message = str(exc)
            changed = False
            if "Unsupported parameter" in message and token_param in message:
                token_param = "max_completion_tokens" if token_param == "max_tokens" else "max_tokens"
                changed = True
            if "temperature" in attempt_kwargs and "temperature" in message.lower() and (
                "unsupported_value" in message or "does not support" in message
            ):
                attempt_kwargs.pop("temperature", None)
                changed = True
            if "reasoning_effort" in attempt_kwargs and "reasoning_effort" in message.lower() and (
                "Unsupported parameter" in message or "unsupported_value" in message or "does not support" in message
            ):
                attempt_kwargs.pop("reasoning_effort", None)
                changed = True
            if not changed:
                raise
    raise RuntimeError("create_chat_completion: esgotou tentativas de fallback")


# Alias interno mantido para não quebrar chamadas existentes neste arquivo.
_create_chat_completion = create_chat_completion


def complete_chat(
    provider: str,
    api_key: str,
    model: str,
    messages: list[dict],
    tokens: int = 400,
    temperature: float = 0.4,
    json_mode: bool = False,
) -> str:
    """
    Executa chamada de chat de forma unificada para Gemini, Anthropic, OpenAI e Groq.

    Nunca inclui api_key em URLs ou mensagens de erro e nunca faz fallback cruzado
    entre provedores.
    """
    selected_provider = (provider or "groq").strip().lower()
    selected_model = (model or "").strip() or PROVIDER_DEFAULT_MODELS.get(selected_provider, "openai/gpt-oss-120b")
    clean_key = (api_key or "").strip()
    if not clean_key:
        raise ValueError("API key não configurada")

    if selected_provider == "gemini":
        if not is_valid_model_id(selected_model):
            raise ValueError("Identificador de modelo inválido")
        sys_parts = [
            str(m.get("content", ""))
            for m in messages
            if m.get("role") == "system" and str(m.get("content", "")).strip()
        ]
        contents = [
            {
                "role": "model" if m.get("role") == "assistant" else "user",
                "parts": [{"text": str(m.get("content", ""))}],
            }
            for m in messages
            if m.get("role") != "system"
        ]
        if not contents:
            contents = [{"role": "user", "parts": [{"text": "Olá"}]}]
        gen_config: dict = {
            "temperature": temperature,
            "maxOutputTokens": max(tokens, 1200),
        }
        if json_mode:
            gen_config["responseMimeType"] = "application/json"
        payload: dict = {"contents": contents, "generationConfig": gen_config}
        if sys_parts:
            payload["systemInstruction"] = {"parts": [{"text": "\n\n".join(sys_parts)}]}
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{quote(selected_model, safe='')}:generateContent"
        resp = requests.post(
            url,
            headers={"x-goog-api-key": clean_key, "Content-Type": "application/json"},
            json=payload,
            timeout=60,
            allow_redirects=False,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Gemini HTTP {resp.status_code}")
        candidates = resp.json().get("candidates") or []
        parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
        raw_text = "".join(str(p.get("text", "")) for p in parts if isinstance(p, dict) and not p.get("thought"))
        return raw_text.strip()

    if selected_provider == "anthropic":
        if not is_valid_model_id(selected_model):
            raise ValueError("Identificador de modelo inválido")
        sys_parts = [
            str(m.get("content", ""))
            for m in messages
            if m.get("role") == "system" and str(m.get("content", "")).strip()
        ]
        conv_messages = [
            {
                "role": "assistant" if m.get("role") == "assistant" else "user",
                "content": str(m.get("content", "")),
            }
            for m in messages
            if m.get("role") != "system"
        ]
        if not conv_messages:
            conv_messages = [{"role": "user", "content": "Olá"}]
        payload = {
            "model": selected_model,
            "max_tokens": tokens,
            "messages": conv_messages,
        }
        if sys_parts:
            payload["system"] = "\n\n".join(sys_parts)
        resp = requests.post(
            "https://api.anthropic.com/v1/messages",
            headers={
                "x-api-key": clean_key,
                "anthropic-version": "2023-06-01",
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=60,
            allow_redirects=False,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Anthropic HTTP {resp.status_code}")
        blocks = resp.json().get("content") or []
        raw_text = "".join(str(b.get("text", "")) for b in blocks if isinstance(b, dict) and b.get("type") == "text")
        return raw_text.strip()

    use_groq = selected_provider == "groq"
    client = OpenAI(
        api_key=clean_key,
        timeout=60,
        max_retries=1,
        **({"base_url": GROQ_BASE_URL} if use_groq else {}),
    )
    kwargs: dict = {
        "model": selected_model,
        "messages": messages,
        "temperature": temperature,
    }
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}
    resp = create_chat_completion(client, use_groq, tokens=tokens, **kwargs)
    return (resp.choices[0].message.content or "").strip()


def generate_message(
    openai_key: str,
    prompt: str,
    name: str,
    context: str,
    phone: str = "",
    contact: dict | None = None,
    model: str = "openai/gpt-oss-120b",
    provider: str = "groq",
) -> str | None:
    """
    Gera mensagem personalizada para campanha.

    Usa o parametro de limite de tokens compativel com o provedor/modelo ativo.
    """
    name_part = name if name and name != "Contato" else "amigo(a)"
    processed_prompt = (
        (prompt or "")
        .replace("{nome}", name_part)
        .replace("{NOME}", name_part)
        .replace("{telefone}", phone or "")
        .replace("{TELEFONE}", phone or "")
    )
    saudacao = _saudacao()
    user_content = (
        "DADOS DO CONTATO\n"
        f"{_contact_context(name_part, phone, contact)}\n\n"
        "DADOS DA CAMPANHA\n"
        f"- saudacao_do_momento: {saudacao}\n"
        f"- contexto: {(context or '').strip()}\n\n"
        "TAREFA\n"
        "Gere uma mensagem unica para WhatsApp usando o system prompt como regra principal.\n"
        "Obedeca exatamente a oferta, tom, objetivo, restricoes e CTA descritos no prompt e no contexto.\n"
        "Nao invente dados, valores, prazos, descontos, nomes de produto ou promessas.\n"
        "Nao mencione que voce e IA, nao explique o raciocinio e nao crie assunto de email.\n"
        "Retorne apenas o texto final da mensagem, sem aspas e sem prefixos."
    )
    last_err = None

    for attempt in range(3):
        try:
            selected_provider = (provider or "groq").strip().lower()
            selected_model = model or PROVIDER_DEFAULT_MODELS.get(selected_provider, "openai/gpt-oss-120b")

            if selected_provider == "gemini":
                if not is_valid_model_id(selected_model):
                    raise ValueError("Identificador de modelo inválido")
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{quote(selected_model.strip(), safe='')}:generateContent"
                resp = requests.post(
                    url,
                    headers={"x-goog-api-key": openai_key, "Content-Type": "application/json"},
                    json={
                        "systemInstruction": {"parts": [{"text": processed_prompt}]},
                        "contents": [{"role": "user", "parts": [{"text": user_content}]}],
                        "generationConfig": {"temperature": 0.55, "maxOutputTokens": 220},
                    },
                    timeout=60,
                    allow_redirects=False,
                )
                if resp.status_code >= 400:
                    raise RuntimeError(f"Gemini HTTP {resp.status_code}")
                candidates = resp.json().get("candidates") or []
                parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
                raw_text = "".join(str(p.get("text", "")) for p in parts if isinstance(p, dict) and not p.get("thought"))
                message = _clean_message(raw_text)
                return message or None

            if selected_provider == "anthropic":
                if not is_valid_model_id(selected_model):
                    raise ValueError("Identificador de modelo inválido")
                resp = requests.post(
                    "https://api.anthropic.com/v1/messages",
                    headers={
                        "x-api-key": openai_key,
                        "anthropic-version": "2023-06-01",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": selected_model.strip(),
                        "max_tokens": 220,
                        "system": processed_prompt,
                        "messages": [{"role": "user", "content": user_content}],
                    },
                    timeout=60,
                    allow_redirects=False,
                )
                if resp.status_code >= 400:
                    raise RuntimeError(f"Anthropic HTTP {resp.status_code}")
                blocks = resp.json().get("content") or []
                raw_text = "".join(str(b.get("text", "")) for b in blocks if isinstance(b, dict) and b.get("type") == "text")
                message = _clean_message(raw_text)
                return message or None

            # OpenAI / Groq
            use_groq = selected_provider == "groq" or any(selected_model.startswith(prefix) for prefix in GROQ_PREFIXES)
            client = OpenAI(
                api_key=openai_key,
                timeout=60,
                max_retries=1,
                **({"base_url": GROQ_BASE_URL} if use_groq else {}),
            )
            resp = _create_chat_completion(
                client,
                use_groq,
                model=selected_model,
                messages=[
                    {"role": "system", "content": processed_prompt},
                    {"role": "user", "content": user_content},
                ],
                temperature=0.55,
            )
            message = _clean_message(resp.choices[0].message.content)
            return message or None
        except Exception as exc:
            last_err = exc
            if attempt < 2:
                wait = 2 ** (attempt + 1)
                logger.warning(f"[OpenAI] Tentativa {attempt + 1} falhou: {exc}. Aguardando {wait}s...")
                time.sleep(wait)

    logger.warning(f"[OpenAI] Erro apos 3 tentativas: {last_err}")
    return None
