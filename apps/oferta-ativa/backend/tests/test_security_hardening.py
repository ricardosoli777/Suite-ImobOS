from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient


def test_websocket_origin_allowlist_is_exact():
    import main

    assert main._origin_allowed("https://ofertaativa.app.br") is True
    assert main._origin_allowed("https://ofertaativa.arkitekt.space") is True
    assert main._origin_allowed(None) is False
    assert main._origin_allowed("https://evil.example") is False
    assert main._origin_allowed("https://ofertaativa.app.br.evil.example") is False


def test_whatsapp_templates_do_not_embed_message_in_inline_javascript():
    source = (Path(__file__).parents[2] / "frontend" / "agent.js").read_text(
        encoding="utf-8"
    )

    assert 'onclick="copyTemplate' not in source
    assert "item.addEventListener('click'" in source
    assert "message.textContent" in source


def test_python_multipart_has_dos_fix():
    requirements = (Path(__file__).parents[1] / "requirements.txt").read_text(
        encoding="utf-8"
    )

    assert "python-multipart==0.0.20" in requirements


@pytest.mark.asyncio
async def test_security_headers_preserve_secure_browser_features():
    import main

    transport = ASGITransport(app=main.app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        response = await ac.get("/", headers={"X-Forwarded-Proto": "https"})

    assert response.headers["strict-transport-security"].startswith("max-age=31536000")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    csp = response.headers["content-security-policy"]
    assert "connect-src 'self' wss:" in csp
    assert "object-src 'none'" in csp
