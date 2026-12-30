import os
import sys
import types
from unittest.mock import MagicMock, patch

os.environ.setdefault("DASHBOARD_SECRET", "test-secret-for-unit-tests-only-123456")

import main


def test_tts_uses_openai_when_key_present():
    fake_resp = MagicMock()
    fake_resp.read.return_value = b"OggS-openai"
    fake_client = MagicMock()
    fake_client.audio.speech.create.return_value = fake_resp
    fake_openai = types.SimpleNamespace(OpenAI=lambda api_key: fake_client)

    with patch.dict(sys.modules, {"openai": fake_openai}), patch.object(main, "_generate_edge_tts_audio") as mock_edge:
        out = main._generate_tts_audio("Olá lead", "sk-test-key")

    assert out == b"OggS-openai"
    mock_edge.assert_not_called()


def test_tts_falls_back_to_edge_without_openai_key():
    async def _fake_stream(self):
        yield {"type": "audio", "data": b"ID3fake"}

    class _FakeCommunicate:
        def __init__(self, text, voice):
            self.text = text
            self.voice = voice

        def stream(self):
            return _fake_stream(self)

    fake_edge = types.SimpleNamespace(Communicate=_FakeCommunicate)
    fake_proc = types.SimpleNamespace(returncode=0, stdout=b"OggS-edge-opus", stderr=b"")

    with patch.dict(sys.modules, {"edge_tts": fake_edge}), patch("subprocess.run", return_value=fake_proc) as mock_run:
        out = main._generate_tts_audio("Olá sem chave", "")

    assert out == b"OggS-edge-opus"
    assert mock_run.called
    assert mock_run.call_args.args[0][0] == "ffmpeg"


def test_tts_returns_none_when_text_empty():
    assert main._generate_tts_audio("   ", "") is None


def test_is_masked_secret_accepts_asterisks_and_bullets():
    assert main._is_masked_secret("********abcd") is True
    assert main._is_masked_secret("••••••••") is True
    assert main._is_masked_secret("whsec_real_value") is False
    assert main._is_masked_secret("") is False


def test_create_chat_completion_gpt5_adjusts_tokens_and_temperature():
    from services.openai_service import create_chat_completion

    fake_client = MagicMock()
    fake_client.chat.completions.create.return_value = {"ok": True}

    out = create_chat_completion(
        fake_client,
        False,
        tokens=400,
        model="gpt-5.5",
        temperature=0.7,
        messages=[{"role": "user", "content": "oi"}],
    )

    assert out == {"ok": True}
    kwargs = fake_client.chat.completions.create.call_args.kwargs
    assert "temperature" not in kwargs
    assert kwargs["max_completion_tokens"] >= 2048
    assert kwargs["reasoning_effort"] == "low"


def test_create_chat_completion_gpt5_falls_back_if_reasoning_effort_unsupported():
    from services.openai_service import create_chat_completion

    calls = []

    def _fake_create(**kwargs):
        calls.append(dict(kwargs))
        if "reasoning_effort" in kwargs:
            raise ValueError("Unsupported parameter: 'reasoning_effort' is not supported with this model.")
        return {"ok": True}

    fake_client = MagicMock()
    fake_client.chat.completions.create.side_effect = _fake_create

    out = create_chat_completion(
        fake_client,
        False,
        tokens=400,
        model="gpt-5.5",
        temperature=0.6,
        messages=[{"role": "user", "content": "oi"}],
    )

    assert out == {"ok": True}
    assert len(calls) == 2
    assert "reasoning_effort" in calls[0]
    assert "reasoning_effort" not in calls[1]
    assert "temperature" not in calls[1]
    assert calls[1]["max_completion_tokens"] >= 2048
