"""Smoke tests — não precisam de Asterisk/SIP trunk.

Rode a partir da pasta backend:
  set DB_PATH=...  (ou use o fixture)
  pytest tests/test_smoke.py -q
"""

from __future__ import annotations

import csv
import io
import os
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import aiosqlite
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

# Garante import dos módulos do backend
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))


@pytest_asyncio.fixture
async def client(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DB_PATH", str(db_path))
    monkeypatch.setenv("ADMIN_NOME", "Admin Teste")
    monkeypatch.setenv("ADMIN_EMAIL", "admin@test.local")
    monkeypatch.setenv("ADMIN_PASSWORD", "senha-forte-teste-123")
    monkeypatch.setenv("ARI_WEBHOOK_SECRET", "test-webhook-secret")
    # Evita tasks de startup que falam com Asterisk
    monkeypatch.setenv("ASTERISK_HOST", "127.0.0.1")

    # Reimporta com DB_PATH novo
    for mod in list(sys.modules):
        if mod in (
            "models", "auth", "main", "agents", "calls", "cleanup",
            "recycle", "recovery", "dialer", "router", "phone_utils",
            "activity_view", "bridge_cleanup",
        ) or mod.startswith("models"):
            sys.modules.pop(mod, None)

    import models
    import auth as auth_mod
    import agents
    # Stub regenerate pjsip (sem Asterisk)
    async def _noop(*a, **k):
        return None
    monkeypatch.setattr(agents, "regenerate_pjsip_agents_conf", _noop)
    monkeypatch.setattr(agents, "reload_pjsip_module", _noop)

    await models.init_db()
    await agents.seed_agents_if_empty()
    await auth_mod.seed_admin_if_empty()

    import main as main_mod
    # Aceita o parâmetro da escala dedicada (allowed_ids) usado pelo /start.
    async def _sip_online(*_args, **_kwargs):
        return True
    # O teste não tem Asterisk; o endpoint de campanha recebe um canal SIP
    # virtual para exercitar o ciclo de status sem rede externa.
    monkeypatch.setattr(main_mod, "has_online_available_agent", _sip_online)

    transport = ASGITransport(app=main_mod.app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac, main_mod, auth_mod, models


async def _admin_login(client):
    res = await client.post(
        "/auth/admin/login",
        json={"email": "admin@test.local", "senha": "senha-forte-teste-123"},
    )
    assert res.status_code == 200
    data = res.json()
    assert "error" not in data
    # Cookie httpOnly
    assert "session_token" in res.cookies or res.cookies.get("session_token") is not None
    return res


@pytest.mark.asyncio
async def test_admin_login_and_me(client):
    ac, *_ = client
    await _admin_login(ac)
    me = await ac.get("/auth/me")
    assert me.status_code == 200
    body = me.json()
    assert body["role"] == "superadmin"
    assert body["email"] == "admin@test.local"


@pytest.mark.asyncio
async def test_manager_cannot_manage_agents(client):
    ac, _, auth_mod, _ = client
    await auth_mod.criar_corretor(
        "Gerente Teste",
        "gerente@test.local",
        "senha-gerente-123",
        role="gerente",
    )
    login = await ac.post(
        "/auth/corretor/login",
        json={"usuario": "gerente@test.local", "senha": "senha-gerente-123"},
    )
    assert login.status_code == 200
    assert login.json()["role"] == "gerente"

    denied_routes = [
        ("POST", "/agentes/criar-corretor", {"nome": "Nova posição"}),
        ("POST", "/agentes", {"nome": "Novo agente", "extensao": "agent99"}),
        ("POST", "/atendentes/1/regenerar-chave", None),
        ("POST", "/agentes/1/redefinir-senha", {"senha": "nova-senha-123"}),
        ("PATCH", "/agentes/1", {"nome": "Alterado"}),
        ("DELETE", "/agentes/1", None),
    ]
    for method, path, payload in denied_routes:
        response = await ac.request(method, path, json=payload)
        assert response.json().get("error") == "Não autorizado", (method, path, response.text)


@pytest.mark.asyncio
async def test_only_superadmin_regenerates_attendant_key(client):
    """Regerar a chave derruba a estação e deixa a posição offline.

    O teste usa uma posição real (não um id qualquer) para garantir que a
    recusa vem da permissão, e não de a posição não existir.
    """
    ac, _, auth_mod, _ = client
    await _admin_login(ac)
    created = await ac.post(
        "/agentes/criar-corretor",
        json={"nome": "Posição protegida", "role": "atendente"},
    )
    position = created.json()
    original_token = position["activation_token"]

    await auth_mod.criar_corretor(
        "Gerente Teste",
        "gerente-chave@test.local",
        "senha-gerente-123",
        role="gerente",
    )
    login = await ac.post(
        "/auth/corretor/login",
        json={"usuario": "gerente-chave@test.local", "senha": "senha-gerente-123"},
    )
    assert login.json()["role"] == "gerente"

    negado = await ac.post(f"/atendentes/{position['id']}/regenerar-chave")
    assert negado.json().get("error") == "Não autorizado"

    # O superadmin continua conseguindo, e a chave realmente muda.
    await _admin_login(ac)
    regenerated = await ac.post(f"/atendentes/{position['id']}/regenerar-chave")
    body = regenerated.json()
    assert "error" not in body
    assert body["activation_token"].startswith("oa_")
    assert body["activation_token"] != original_token


@pytest.mark.asyncio
async def test_manager_login_preserves_attendant_session_in_same_browser(client):
    ac, _, auth_mod, _ = client
    await _admin_login(ac)
    created = await ac.post(
        "/agentes/criar-corretor",
        json={"nome": "Posição compartilhada", "role": "atendente"},
    )
    position = created.json()

    ac.cookies.clear()
    activated = await ac.post(
        f"/atendentes/{position['id']}/ativar",
        json={"token": position["activation_token"]},
    )
    assert activated.json()["role"] == "atendente"
    attendant_cookie = ac.cookies.get("agent_session_token")

    await auth_mod.criar_corretor(
        "Gerente Sessão",
        "gerente-sessao@test.local",
        "senha-gerente-123",
        role="gerente",
    )
    login = await ac.post(
        "/auth/corretor/login",
        json={"usuario": "gerente-sessao@test.local", "senha": "senha-gerente-123"},
    )
    assert login.json()["role"] == "gerente"
    assert ac.cookies.get("admin_session_token")
    assert ac.cookies.get("agent_session_token") == attendant_cookie

    manager_me = await ac.get("/auth/me")
    assert manager_me.json()["role"] == "gerente"

    attendant_me = await ac.get(
        "/auth/me",
        headers={"Referer": "https://ofertaativa.app.br/atendimento.html"},
    )
    assert attendant_me.json()["role"] == "atendente"
    assert attendant_me.json()["agent_id"] == position["id"]

    await ac.post("/auth/logout?scope=admin")
    attendant_after_manager_logout = await ac.get(
        "/auth/me",
        headers={"Referer": "https://ofertaativa.app.br/atendimento.html"},
    )
    assert attendant_after_manager_logout.json()["role"] == "atendente"
    assert attendant_after_manager_logout.json()["agent_id"] == position["id"]


@pytest.mark.asyncio
async def test_agent_routes_use_attendant_session_even_with_admin_logged_in(client):
    """O softphone precisa da identidade do lead mesmo com o painel aberto.

    Reproduz o navegador real: a estação ativa a posição e, na mesma sessão do
    navegador, alguém entra como superadmin. As rotas /agentes/me/* têm de
    continuar resolvendo para o cookie do atendente — senão o nome e o telefone
    da campanha nunca chegam à tela da ligação.
    """
    ac, _, _, _ = client
    await _admin_login(ac)
    created = await ac.post(
        "/agentes/criar-corretor",
        json={"nome": "Posição softphone", "role": "atendente"},
    )
    position = created.json()

    ac.cookies.clear()
    activated = await ac.post(
        f"/atendentes/{position['id']}/ativar",
        json={"token": position["activation_token"]},
    )
    assert activated.json()["role"] == "atendente"

    # Agora o superadmin entra no mesmo navegador (aba do painel).
    await _admin_login(ac)
    assert ac.cookies.get("admin_session_token")
    assert ac.cookies.get("agent_session_token")

    # Sem Referer da página do atendente: a rota tem de se ancorar no caminho.
    atual = await ac.get("/agentes/me/chamada-atual")
    corpo = atual.json()
    assert "error" not in corpo, corpo
    assert corpo["active"] is False

    sessao = await ac.post("/agentes/me/webrtc-session")
    assert sessao.json().get("id") == position["id"]


@pytest.mark.asyncio
async def test_scoped_admin_logout_never_destroys_legacy_attendant_session(client):
    ac, _, _, _ = client
    await _admin_login(ac)
    created = await ac.post(
        "/agentes/criar-corretor",
        json={"nome": "Posição legado", "role": "atendente"},
    )
    position = created.json()

    ac.cookies.clear()
    await ac.post(
        f"/atendentes/{position['id']}/ativar",
        json={"token": position["activation_token"]},
    )
    # Reproduz a aba administrativa antiga sem admin_session_token: o cookie
    # legado aponta para o atendente e não pode ser usado pelo logout admin.
    assert not ac.cookies.get("admin_session_token")
    await ac.post("/auth/logout?scope=admin")

    me = await ac.get(
        "/auth/me",
        headers={"Referer": "https://ofertaativa.app.br/atendimento.html"},
    )
    assert me.json()["role"] == "atendente"
    assert me.json()["agent_id"] == position["id"]


@pytest.mark.asyncio
async def test_settings_preserve_hidden_sip_password(client):
    ac, _, _, models = client
    await _admin_login(ac)
    await models.upsert_settings({
        "SIP_HOST": "sip.example.test:5060",
        "SIP_USER": "usuario-teste",
        "SIP_PASS": "segredo-existente",
        "CALLER_ID": "1100000000",
    })

    settings = await ac.get("/settings")
    assert settings.json()["SIP_PASS"] == ""

    saved = await ac.post(
        "/settings",
        json={"CALLER_ID": "1199999999", "SIP_PASS": ""},
    )
    assert saved.json()["ok"] is True
    stored = await models.get_all_settings()
    assert stored["SIP_PASS"] == "segredo-existente"
    assert stored["CALLER_ID"] == "1199999999"

    changed = await ac.post("/settings", json={"SIP_PASS": "segredo-novo"})
    assert changed.json()["ok"] is True
    stored = await models.get_all_settings()
    assert stored["SIP_PASS"] == "segredo-novo"


@pytest.mark.asyncio
async def test_login_rate_limit_message(client):
    ac, *_ = client
    # 10 falhas seguidas → 11ª bloqueada
    for _ in range(10):
        r = await ac.post(
            "/auth/admin/login",
            json={"email": "admin@test.local", "senha": "errada"},
        )
        assert r.status_code == 200
    blocked = await ac.post(
        "/auth/admin/login",
        json={"email": "admin@test.local", "senha": "errada"},
    )
    assert "Muitas tentativas" in blocked.json().get("error", "")


@pytest.mark.asyncio
async def test_campaign_lifecycle_and_recycle(client):
    ac, main_mod, auth_mod, models = client
    await _admin_login(ac)

    # CSV de contatos
    csv_body = "nome,telefone\nMaria,11987654321\nJoao,11912345678\n"
    files = {"file": ("lista.csv", csv_body, "text/csv")}
    res = await ac.post("/campaigns", data={"name": "Campanha Teste"}, files=files)
    assert res.status_code == 200, res.text
    camp = res.json()
    assert camp["total_contacts"] == 2
    cid = camp["id"]

    # Lista campanhas
    camps = await ac.get("/campaigns")
    assert camps.status_code == 200
    assert any(c["id"] == cid for c in camps.json())

    # Marca contatos como no_answer com tentativas
    async with aiosqlite.connect(models.DB_PATH) as db:
        await db.execute(
            "UPDATE contacts SET status = 'no_answer', tentativas = 1 WHERE campaign_id = ?",
            (cid,),
        )
        await db.commit()

    # Reciclagem em lote
    rec = await ac.post(f"/campaigns/{cid}/reciclar", json={})
    assert rec.status_code == 200
    body = rec.json()
    assert body.get("ok") is True
    assert body["reciclados"] == 2

    # Contatos voltaram a pending
    contacts = await ac.get(f"/campaigns/{cid}/contacts")
    assert all(c["status"] == "pending" for c in contacts.json())

    # A primeira passagem tem prioridade sobre contatos reciclados, mesmo
    # quando o contato novo possui um id maior.
    contact_rows = contacts.json()
    first_id = contact_rows[0]["id"]
    second_id = contact_rows[1]["id"]
    async with aiosqlite.connect(models.DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await db.execute(
            "UPDATE contacts SET tentativas = 1 WHERE id = ?",
            (first_id,),
        )
        await db.execute(
            "UPDATE contacts SET tentativas = 0 WHERE id = ?",
            (second_id,),
        )
        await db.commit()

        from recycle import contatos_elegiveis_para_discagem
        eligible = await contatos_elegiveis_para_discagem(db, cid, 2)

    assert [row["id"] for row in eligible] == [second_id, first_id]

    # Export CSV
    exp = await ac.get(f"/campaigns/{cid}/export")
    assert exp.status_code == 200
    assert "text/csv" in exp.headers.get("content-type", "")
    text = exp.text
    reader = csv.reader(io.StringIO(text))
    rows = list(reader)
    assert rows[0][0] == "id"
    assert len(rows) == 3  # header + 2 contatos

    # Pause / start (sem Asterisk — só muda status no DB)
    # start tenta criar task de discagem; ok se não explodir
    start = await ac.post(f"/campaigns/{cid}/start")
    assert start.status_code == 200
    assert start.json().get("status") == "running"

    pause = await ac.post(f"/campaigns/{cid}/pause")
    assert pause.status_code == 200
    assert pause.json().get("status") == "paused"

    # Parar é temporário: preserva a campanha para retomar da fila pendente.
    assert (await ac.post(f"/campaigns/{cid}/start")).json()["status"] == "running"
    stop = await ac.post(f"/campaigns/{cid}/stop")
    assert stop.status_code == 200
    assert stop.json() == {"status": "paused"}

    # Só Encerrar finaliza definitivamente.
    assert (await ac.post(f"/campaigns/{cid}/start")).json()["status"] == "running"
    finish = await ac.post(f"/campaigns/{cid}/finish")
    assert finish.status_code == 200
    assert finish.json() == {"status": "stopped"}


@pytest.mark.asyncio
async def test_locked_campaign_blocks_gerente_but_not_superadmin(client):
    """Bloqueio é decisão exclusiva do superadmin; gerente só perde escrita."""
    ac, main_mod, auth_mod, models = client
    await _admin_login(ac)

    csv_body = "nome,telefone\nMaria,11987654321\n"
    files = {"file": ("lista.csv", csv_body, "text/csv")}
    res = await ac.post("/campaigns", data={"name": "Bloqueio"}, files=files)
    cid = res.json()["id"]

    await auth_mod.criar_corretor(
        "Gerente Bloqueio", "gerente-bloqueio@test.local", "senha-gerente-123",
        role="gerente",
    )

    async def login_gerente():
        login = await ac.post(
            "/auth/corretor/login",
            json={"usuario": "gerente-bloqueio@test.local", "senha": "senha-gerente-123"},
        )
        assert login.json()["role"] == "gerente"

    # Gerente mexe normalmente antes de qualquer bloqueio.
    await login_gerente()
    antes = await ac.patch(f"/campaigns/{cid}", json={"name": "Bloqueio (renomeada)"})
    assert "error" not in antes.json()

    # Só superadmin bloqueia; gerente tentando é recusado.
    negado = await ac.post(f"/campaigns/{cid}/lock")
    assert negado.json()["error"] == "Não autorizado"

    await _admin_login(ac)
    locked = await ac.post(f"/campaigns/{cid}/lock")
    assert locked.json() == {"campaign_id": cid, "locked": True}

    # Superadmin continua liberado mesmo com a campanha bloqueada.
    ainda_admin = await ac.patch(f"/campaigns/{cid}", json={"name": "Ainda admin"})
    assert ainda_admin.json().get("name") == "Ainda admin"

    await login_gerente()
    bloqueado_msg = "Campanha bloqueada pelo superadmin"
    for method, path, payload in [
        ("PATCH", f"/campaigns/{cid}", {"name": "Tentativa gerente"}),
        ("POST", f"/campaigns/{cid}/start", None),
        ("POST", f"/campaigns/{cid}/pause", None),
        ("POST", f"/campaigns/{cid}/stop", None),
        ("POST", f"/campaigns/{cid}/finish", None),
        ("POST", f"/campaigns/{cid}/reciclar", {}),
        ("POST", f"/campaigns/{cid}/contacts", {"name": "X", "phone": "11999999999"}),
        ("DELETE", f"/campaigns/{cid}", None),
    ]:
        response = await ac.request(method, path, json=payload)
        assert response.json().get("error") == bloqueado_msg, (method, path, response.text)

    # Leitura continua liberada pro gerente mesmo com a campanha bloqueada.
    assert (await ac.get(f"/campaigns/{cid}/contacts")).status_code == 200
    listagem = await ac.get("/campaigns")
    assert any(c["id"] == cid and c["locked"] for c in listagem.json())

    # Superadmin desbloqueia e o gerente recupera a escrita.
    await _admin_login(ac)
    unlocked = await ac.post(f"/campaigns/{cid}/unlock")
    assert unlocked.json() == {"campaign_id": cid, "locked": False}

    await login_gerente()
    depois = await ac.patch(f"/campaigns/{cid}", json={"name": "Liberada de novo"})
    assert depois.json().get("name") == "Liberada de novo"


@pytest.mark.asyncio
async def test_agent_pause_and_campaign_pause_are_linked(client, monkeypatch):
    """Botão de pausa do softphone e do dashboard controlam o mesmo estado
    quando a campanha tem escala dedicada de 1 atendente (caso padrão)."""
    ac, main_mod, auth_mod, models = client
    await _admin_login(ac)
    monkeypatch.setattr(main_mod, "pause_agent_queue", _noop_pause_queue)
    monkeypatch.setattr(main_mod, "is_agent_sip_online", _sip_always_online)

    created = await ac.post(
        "/agentes/criar-corretor", json={"nome": "Atendente Vínculo", "role": "atendente"},
    )
    position = created.json()
    agent_id = position["id"]
    async with aiosqlite.connect(models.DB_PATH) as db:
        await db.execute("UPDATE agentes SET status = 'livre' WHERE id = ?", (agent_id,))
        await db.commit()

    csv_body = "nome,telefone\nMaria,11987654321\n"
    files = {"file": ("lista.csv", csv_body, "text/csv")}
    res = await ac.post("/campaigns", data={"name": "Vínculo"}, files=files)
    cid = res.json()["id"]
    await ac.post(f"/campaigns/{cid}/agentes", json={"agent_ids": [agent_id]})
    assert (await ac.post(f"/campaigns/{cid}/start")).json()["status"] == "running"

    async def campaign_status():
        async with aiosqlite.connect(models.DB_PATH) as db:
            db.row_factory = aiosqlite.Row
            row = await (await db.execute(
                "SELECT status FROM campaigns WHERE id = ?", (cid,)
            )).fetchone()
            return row["status"]

    async def agent_status():
        async with aiosqlite.connect(models.DB_PATH) as db:
            db.row_factory = aiosqlite.Row
            row = await (await db.execute(
                "SELECT status FROM agentes WHERE id = ?", (agent_id,)
            )).fetchone()
            return row["status"]

    # Loga como o próprio atendente (ativa a posição com o token gerado).
    ac.cookies.clear()
    activated = await ac.post(
        f"/atendentes/{agent_id}/ativar", json={"token": position["activation_token"]}
    )
    assert activated.json()["role"] == "atendente"

    pausar = await ac.post("/agentes/me/pausar")
    assert pausar.json() == {"status": "pausado", "campaigns_paused": [cid]}
    assert await campaign_status() == "paused"
    assert await agent_status() == "pausado"

    retomar = await ac.post("/agentes/me/retomar")
    assert retomar.json() == {"status": "livre", "campaigns_resumed": [cid]}
    assert await campaign_status() == "running"
    assert await agent_status() == "livre"

    # Caminho inverso: dashboard pausa/retoma e o atendente reflete junto.
    ac.cookies.clear()
    await _admin_login(ac)
    assert (await ac.post(f"/campaigns/{cid}/pause")).json()["status"] == "paused"
    assert await agent_status() == "pausado"

    assert (await ac.post(f"/campaigns/{cid}/start")).json()["status"] == "running"
    assert await agent_status() == "livre"


@pytest.mark.asyncio
async def test_campaign_pause_never_touches_agent_em_chamada(client, monkeypatch):
    """Pausar pela campanha nunca derruba um atendente que está em chamada."""
    ac, main_mod, auth_mod, models = client
    await _admin_login(ac)
    monkeypatch.setattr(main_mod, "pause_agent_queue", _noop_pause_queue)

    created = await ac.post(
        "/agentes/criar-corretor", json={"nome": "Atendente Ocupado", "role": "atendente"},
    )
    agent_id = created.json()["id"]
    async with aiosqlite.connect(models.DB_PATH) as db:
        await db.execute("UPDATE agentes SET status = 'em_chamada' WHERE id = ?", (agent_id,))
        await db.commit()

    csv_body = "nome,telefone\nMaria,11987654321\n"
    files = {"file": ("lista.csv", csv_body, "text/csv")}
    res = await ac.post("/campaigns", data={"name": "Ocupado"}, files=files)
    cid = res.json()["id"]
    await ac.post(f"/campaigns/{cid}/agentes", json={"agent_ids": [agent_id]})
    async with aiosqlite.connect(models.DB_PATH) as db:
        await db.execute("UPDATE campaigns SET status = 'running' WHERE id = ?", (cid,))
        await db.commit()

    assert (await ac.post(f"/campaigns/{cid}/pause")).json()["status"] == "paused"

    async with aiosqlite.connect(models.DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        row = await (await db.execute(
            "SELECT status FROM agentes WHERE id = ?", (agent_id,)
        )).fetchone()
    assert row["status"] == "em_chamada"


async def _noop_pause_queue(*args, **kwargs):
    return None


async def _sip_always_online(*args, **kwargs):
    return True


@pytest.mark.asyncio
async def test_bcrypt_and_legacy_pbkdf2(client):
    ac, main_mod, auth_mod, models = client
    # Hash bcrypt novo
    digest, salt = auth_mod.hash_password("minha-senha")
    assert salt == "bcrypt"
    assert auth_mod.verify_password("minha-senha", digest, salt)
    assert not auth_mod.verify_password("outra", digest, salt)

    # Legado PBKDF2 ainda verifica
    import hashlib, secrets
    leg_salt = secrets.token_hex(16)
    leg_digest = hashlib.pbkdf2_hmac(
        "sha256", b"antiga", leg_salt.encode(), 100_000
    ).hex()
    assert auth_mod.verify_password("antiga", leg_digest, leg_salt)
    assert auth_mod.password_needs_rehash(leg_digest, leg_salt)


@pytest.mark.asyncio
async def test_recycle_respects_max_tentativas(client):
    ac, _, _, models = client
    await _admin_login(ac)

    csv_body = "nome,telefone\nAna,11999998888\n"
    res = await ac.post(
        "/campaigns",
        data={"name": "Limite"},
        files={"file": ("l.csv", csv_body, "text/csv")},
    )
    cid = res.json()["id"]

    import aiosqlite
    async with aiosqlite.connect(models.DB_PATH) as db:
        await db.execute(
            "UPDATE contacts SET status = 'no_answer', tentativas = 3 WHERE campaign_id = ?",
            (cid,),
        )
        await db.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('RECYCLE_MAX_TENTATIVAS', '3')"
        )
        await db.commit()

    rec = await ac.post(f"/campaigns/{cid}/reciclar", json={})
    body = rec.json()
    assert body["reciclados"] == 0
    assert body["bloqueados_limite"] == 1


@pytest.mark.asyncio
async def test_phone_normalize():
    from phone_utils import clean_contacts, normalize_phone, parse_contacts

    assert normalize_phone("(11) 98765-4321") == "11987654321"
    assert normalize_phone("123") is None
    contacts = parse_contacts("João;11987654321\n", "lista.txt")
    assert contacts[0][0] == "João"
    assert "11987654321" in contacts[0][1]
    cleaned, summary = clean_contacts([
        ("Maria", "+55 (11) 98765-4321"),
        ("Maria repetida", "11987654321"),
        ("Sem DDD", "98765-4321"),
    ])
    assert len(cleaned) == 1
    assert summary == {"lidos": 3, "validos": 1, "invalidos": 1, "duplicados": 1}


@pytest.mark.asyncio
async def test_recovery_stale_contacts(client):
    _, _, _, models = client
    import aiosqlite
    import recovery

    async with aiosqlite.connect(models.DB_PATH) as db:
        await db.execute("INSERT INTO campaigns (name, status) VALUES ('x', 'running')")
        await db.execute(
            "INSERT INTO contacts (campaign_id, name, phone, status, called_at) "
            "VALUES (1, 'A', '11999990000', 'calling', datetime('now', '-30 minutes'))"
        )
        await db.execute(
            "INSERT INTO agentes (nome, extensao, senha_sip, status, ultimo_heartbeat) "
            "VALUES ('Z', 'agent99', 'x', 'em_chamada', datetime('now', '-20 minutes'))"
        )
        await db.commit()

    stats = await recovery.recover_stale_state()
    assert stats["contacts_reset"] >= 1
    assert stats["agents_reset"] >= 1

    async with aiosqlite.connect(models.DB_PATH) as db:
        async with db.execute("SELECT status FROM contacts WHERE phone = '11999990000'") as cur:
            (status,) = await cur.fetchone()
        assert status == "no_answer"


@pytest.mark.asyncio
async def test_agent_selection_rotates_after_answer_and_skips_paused(client):
    _, _, _, models = client
    import agents

    async with aiosqlite.connect(models.DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        ids = []
        for index, status in ((1, "livre"), (2, "pausado"), (3, "livre")):
            cursor = await db.execute(
                "INSERT INTO agentes "
                "(nome, extensao, senha_sip, status, ativo, aprovado, role, activation_token_hash) "
                "VALUES (?, ?, 'x', ?, 1, 1, 'atendente', 'token')",
                (f"Agente {index}", f"agent{index}", status),
            )
            ids.append(cursor.lastrowid)
        first_id, second_id, third_id = ids
        await db.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('AGENTES_ATIVOS', '3')"
        )
        await db.commit()

    first = await agents.claim_available_agent()
    assert first["id"] == first_id
    await agents.mark_agent_routed(first_id)
    await agents.set_agent_status(first_id, "livre")

    # O segundo está pausado: o giro segue para o terceiro.
    second = await agents.claim_available_agent()
    assert second["id"] == third_id
    await agents.mark_agent_routed(third_id)
    await agents.set_agent_status(third_id, "livre")

    # Ao chegar ao fim da lista, o rodízio retorna ao primeiro.
    third = await agents.claim_available_agent()
    assert third["id"] == first_id


@pytest.mark.asyncio
async def test_hangup_finishes_without_automatic_retry(client):
    ac, _, _, models = client
    await _admin_login(ac)

    res = await ac.post(
        "/campaigns",
        data={"name": "Sem retentativa automática"},
        files={"file": ("lista.csv", "Ana,11999998888\n", "text/csv")},
    )
    cid = res.json()["id"]

    import aiosqlite
    import calls
    async with aiosqlite.connect(models.DB_PATH) as db:
        await db.execute(
            "UPDATE contacts SET status = 'calling', tentativas = 1 WHERE campaign_id = ?",
            (cid,),
        )
        async with db.execute("SELECT id FROM contacts WHERE campaign_id = ?", (cid,)) as cur:
            (contact_id,) = await cur.fetchone()
        await db.commit()
    await calls.criar_chamada(contact_id, cid)

    hook = await ac.post(
        "/ari/webhook",
        json={
            "type": "ChannelDestroyed",
            "channel": {"hangupcause": 19, "channelvars": {"CONTACT_ID": str(contact_id)}},
        },
        headers={"X-ARI-Webhook-Secret": "test-webhook-secret"},
    )
    assert hook.status_code == 200

    async with aiosqlite.connect(models.DB_PATH) as db:
        async with db.execute(
            "SELECT status, proxima_tentativa FROM contacts WHERE id = ?", (contact_id,)
        ) as cur:
            status, proxima_tentativa = await cur.fetchone()
        async with db.execute(
            "SELECT resultado, finalizada_em FROM chamadas WHERE contato_id = ?", (contact_id,)
        ) as cur:
            resultado, finalizada_em = await cur.fetchone()
    assert status == "no_answer"
    assert proxima_tentativa is None
    assert resultado == "nao_atendeu"
    assert finalizada_em is not None


@pytest.mark.asyncio
async def test_attendant_position_activation_by_token(client):
    ac, _, _, models = client
    await _admin_login(ac)

    created = await ac.post(
        "/agentes/criar-corretor",
        json={"nome": "Posição 1", "role": "atendente"},
    )
    assert created.status_code == 200
    position = created.json()
    assert position["activation_token"].startswith("oa_")
    assert "senha_sip" not in position

    available = await ac.get("/atendentes/disponiveis")
    assert any(a["id"] == position["id"] for a in available.json())

    # Nova máquina: sem cookie administrativo, ativa só com posição + chave.
    ac.cookies.clear()
    activated = await ac.post(
        f"/atendentes/{position['id']}/ativar",
        json={"token": position["activation_token"]},
    )
    assert activated.status_code == 200
    assert activated.json()["role"] == "atendente"

    me = await ac.get("/auth/me")
    assert me.json()["role"] == "atendente"

    templates = await ac.get("/whatsapp/templates")
    assert templates.status_code == 200
    assert isinstance(templates.json(), list)

    import aiosqlite
    async with aiosqlite.connect(models.DB_PATH) as db:
        async with db.execute(
            "SELECT activation_token_hash FROM agentes WHERE id = ?", (position["id"],)
        ) as cur:
            (stored_hash,) = await cur.fetchone()
    assert stored_hash != position["activation_token"]


@pytest.mark.asyncio
async def test_delete_attendant_updates_active_total(client):
    ac, _, _, _ = client
    await _admin_login(ac)
    created = await ac.post(
        "/agentes/criar-corretor", json={"nome": "Posição removível", "role": "atendente"}
    )
    position = created.json()

    before = await ac.get("/agentes/ativos")
    assert before.json()["total_agentes"] == 1

    deleted = await ac.delete(f"/agentes/{position['id']}")
    assert deleted.json() == {"deleted": position["id"]}

    after = await ac.get("/agentes/ativos")
    assert after.json()["total_agentes"] == 0
    available = await ac.get("/atendentes/disponiveis")
    assert all(item["id"] != position["id"] for item in available.json())


@pytest.mark.asyncio
async def test_delete_attendant_removes_its_session(client):
    ac, _, _, models = client
    await _admin_login(ac)
    created = await ac.post(
        "/agentes/criar-corretor", json={"nome": "Posição com sessão", "role": "atendente"}
    )
    position = created.json()
    await ac.post(
        f"/atendentes/{position['id']}/ativar", json={"token": position["activation_token"]}
    )

    await _admin_login(ac)
    await ac.delete(f"/agentes/{position['id']}")
    async with aiosqlite.connect(models.DB_PATH) as db:
        async with db.execute(
            "SELECT COUNT(*) FROM sessions WHERE agent_id = ? "
            "AND tipo IN ('corretor', 'atendente')", (position["id"],)
        ) as cur:
            (sessions,) = await cur.fetchone()
    assert sessions == 0


def test_meudid_dial_format():
    from dialer import format_trunk_number

    assert format_trunk_number("11987654321", "meudid_br", "11") == "987654321"
    assert format_trunk_number("21987654321", "meudid_br", "11") == "021987654321"
    assert format_trunk_number("5511987654321", "meudid_br", "11") == "987654321"
    assert format_trunk_number("21987654321", "original", "11") == "21987654321"
    assert format_trunk_number("5511987654321", "ddd_br", "11") == "11987654321"


@pytest.mark.asyncio
async def test_attendant_activity_snapshot_is_masked_and_read_only(client):
    _, _, _, models = client
    import activity_view

    async with aiosqlite.connect(models.DB_PATH) as db:
        campaign = await db.execute(
            "INSERT INTO campaigns (name, status, active_elapsed_seconds, active_since) "
            "VALUES ('Campanha visual', 'running', 12, datetime('now', '-3 seconds'))"
        )
        campaign_id = campaign.lastrowid
        first = await db.execute(
            "INSERT INTO contacts (campaign_id, name, phone, status, called_at) "
            "VALUES (?, 'Pessoa Um', '11987654321', 'calling', CURRENT_TIMESTAMP)",
            (campaign_id,),
        )
        second = await db.execute(
            "INSERT INTO contacts (campaign_id, name, phone, status, called_at) "
            "VALUES (?, 'Pessoa Dois', '5511987659876', 'calling', CURRENT_TIMESTAMP)",
            (campaign_id,),
        )
        await db.execute(
            "INSERT INTO contacts (campaign_id, name, phone, status, called_at) "
            "VALUES (?, 'Pessoa Três', '21911112222', 'calling', CURRENT_TIMESTAMP)",
            (campaign_id,),
        )
        await db.execute(
            "INSERT INTO chamadas (contato_id, campanha_id) VALUES (?, ?)",
            (first.lastrowid, campaign_id),
        )
        await db.execute(
            "INSERT INTO chamadas (contato_id, campanha_id, atendida_em, resultado) "
            "VALUES (?, ?, CURRENT_TIMESTAMP, 'atendeu')",
            (second.lastrowid, campaign_id),
        )
        await db.commit()

    snapshot = await activity_view.get_activity_snapshot()

    assert snapshot["campaign_active"] is True
    assert snapshot["has_campaign"] is True
    assert snapshot["campaign_elapsed_seconds"] >= 15
    assert snapshot["dialing_count"] == 3
    assert len(snapshot["dialing"]) == 3
    assert len(snapshot["recent"]) == 2
    assert snapshot["realizadas"] == 2
    assert snapshot["atendidas"] == 1
    serialized = str(snapshot)
    assert "Pessoa" not in serialized
    assert "11987654321" not in serialized
    assert "5511987659876" not in serialized
    assert all("*" in item["phone"] for item in snapshot["dialing"])


@pytest.mark.asyncio
async def test_attendant_activity_snapshot_without_running_campaign(client):
    import activity_view

    assert await activity_view.get_activity_snapshot() == {
        "has_campaign": False,
        "campaign_id": None,
        "campaign_name": "",
        "campaign_active": False,
        "campaign_started_at": None,
        "campaign_elapsed_seconds": 0,
        "dialing_count": 0,
        "dialing": [],
        "recent": [],
        "realizadas": 0,
        "atendidas": 0,
        "caixas_postais": 0,
        "nao_atendidas": 0,
        "agent_paused": False,
    }


@pytest.mark.asyncio
async def test_attendant_activity_persists_after_campaign_finishes(client):
    _, _, _, models = client
    import activity_view

    async with aiosqlite.connect(models.DB_PATH) as db:
        campaign = await db.execute(
            "INSERT INTO campaigns (name, status, active_elapsed_seconds) "
            "VALUES ('Campanha concluída', 'finished', 37)"
        )
        campaign_id = campaign.lastrowid
        contact = await db.execute(
            "INSERT INTO contacts (campaign_id, name, phone, status, called_at) "
            "VALUES (?, 'Pessoa', '11947576690', 'atendeu', CURRENT_TIMESTAMP)",
            (campaign_id,),
        )
        await db.execute(
            "INSERT INTO chamadas "
            "(contato_id, campanha_id, atendida_em, finalizada_em, resultado) "
            "VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'atendeu')",
            (contact.lastrowid, campaign_id),
        )
        await db.commit()

    snapshot = await activity_view.get_activity_snapshot()

    assert snapshot["has_campaign"] is True
    assert snapshot["campaign_active"] is False
    assert snapshot["campaign_elapsed_seconds"] == 37
    assert snapshot["dialing_count"] == 0
    assert snapshot["realizadas"] == 1
    assert snapshot["atendidas"] == 1
    assert snapshot["recent"] == [{"phone": "(11) 9****-6690"}]


@pytest.mark.asyncio
async def test_attendant_activity_is_isolated_by_campaign_assignment(client):
    _, _, _, models = client
    import activity_view

    async with aiosqlite.connect(models.DB_PATH) as db:
        agent_21 = await db.execute(
            "INSERT INTO agentes (nome, extensao, senha_sip) "
            "VALUES ('Atendente 21', 'agent21', 'secret-21')"
        )
        agent_22 = await db.execute(
            "INSERT INTO agentes (nome, extensao, senha_sip) "
            "VALUES ('Atendente 22', 'agent22', 'secret-22')"
        )
        opera = await db.execute(
            "INSERT INTO campaigns (name, status, active_elapsed_seconds, active_since) "
            "VALUES ('Opera Ipiranga', 'running', 50, datetime('now', '-5 seconds'))"
        )
        encerrada = await db.execute(
            "INSERT INTO campaigns (name, status, active_elapsed_seconds) "
            "VALUES ('Campanha encerrada do 22', 'finished', 37)"
        )
        await db.executemany(
            "INSERT INTO campaign_agents (campaign_id, agent_id) VALUES (?, ?)",
            [
                (opera.lastrowid, agent_21.lastrowid),
                (encerrada.lastrowid, agent_22.lastrowid),
            ],
        )
        await db.commit()

    snapshot_21 = await activity_view.get_activity_snapshot(agent_21.lastrowid)
    snapshot_22 = await activity_view.get_activity_snapshot(agent_22.lastrowid)

    assert snapshot_21["campaign_name"] == "Opera Ipiranga"
    assert snapshot_21["campaign_active"] is True
    assert snapshot_21["campaign_elapsed_seconds"] >= 55
    assert snapshot_22["campaign_name"] == "Campanha encerrada do 22"
    assert snapshot_22["campaign_active"] is False
    assert snapshot_22["campaign_elapsed_seconds"] == 37


@pytest.mark.asyncio
async def test_attendant_without_visible_campaign_gets_empty_activity(client):
    _, _, _, models = client
    import activity_view

    async with aiosqlite.connect(models.DB_PATH) as db:
        agent_21 = await db.execute(
            "INSERT INTO agentes (nome, extensao, senha_sip) "
            "VALUES ('Atendente 21', 'agent21', 'secret-21')"
        )
        agent_22 = await db.execute(
            "INSERT INTO agentes (nome, extensao, senha_sip) "
            "VALUES ('Atendente 22', 'agent22', 'secret-22')"
        )
        opera = await db.execute(
            "INSERT INTO campaigns (name, status) VALUES ('Opera Ipiranga', 'running')"
        )
        await db.execute(
            "INSERT INTO campaign_agents (campaign_id, agent_id) VALUES (?, ?)",
            (opera.lastrowid, agent_21.lastrowid),
        )
        await db.commit()

    snapshot = await activity_view.get_activity_snapshot(agent_22.lastrowid)

    assert snapshot["has_campaign"] is False
    assert snapshot["campaign_name"] == ""
    assert snapshot["campaign_elapsed_seconds"] == 0


@pytest.mark.asyncio
async def test_bridge_cleanup_removes_only_old_empty_stasis_bridges(client, monkeypatch):
    _, _, _, _ = client
    import bridge_cleanup

    now = datetime(2026, 7, 26, 6, 0, tzinfo=timezone.utc)
    bridges = [
        {
            "id": "old-empty",
            "creator": "Stasis",
            "bridge_class": "stasis",
            "technology": "simple_bridge",
            "channels": [],
            "creationtime": "2026-07-26T04:00:00+00:00",
        },
        {
            "id": "active",
            "creator": "Stasis",
            "bridge_class": "stasis",
            "technology": "simple_bridge",
            "channels": ["channel-1"],
            "creationtime": "2026-07-26T04:00:00+00:00",
        },
        {
            "id": "recent-empty",
            "creator": "Stasis",
            "bridge_class": "stasis",
            "technology": "simple_bridge",
            "channels": [],
            "creationtime": "2026-07-26T05:30:00+00:00",
        },
        {
            "id": "other-app",
            "creator": "Other",
            "bridge_class": "basic",
            "technology": "simple_bridge",
            "channels": [],
            "creationtime": "2026-07-26T04:00:00+00:00",
        },
    ]
    removed = []

    async def fake_get(path):
        if path == "/channels":
            return []
        if path == "/bridges":
            return bridges
        bridge_id = path.rsplit("/", 1)[-1]
        return next((bridge for bridge in bridges if bridge["id"] == bridge_id), None)

    async def fake_delete(bridge_id):
        removed.append(bridge_id)
        return True

    monkeypatch.setattr(bridge_cleanup, "_ari_get_json", fake_get)
    monkeypatch.setattr(bridge_cleanup, "_ari_delete_bridge", fake_delete)

    result = await bridge_cleanup.run_bridge_cleanup_once(now)

    assert result["status"] == "sucesso"
    assert result["bridges_encontrados"] == 4
    assert result["bridges_vazios"] == 3
    assert result["bridges_elegiveis"] == 1
    assert result["bridges_removidos"] == 1
    assert removed == ["old-empty"]


@pytest.mark.asyncio
async def test_bridge_cleanup_aborts_when_campaign_is_running(client, monkeypatch):
    _, _, _, models = client
    import bridge_cleanup

    async with aiosqlite.connect(models.DB_PATH) as db:
        await db.execute(
            "INSERT INTO campaigns (name, status) VALUES ('Campanha ativa', 'running')"
        )
        await db.commit()

    async def fake_get(path):
        assert path == "/channels"
        return []

    async def should_not_delete(_):
        raise AssertionError("nenhum bridge pode ser removido com campanha ativa")

    monkeypatch.setattr(bridge_cleanup, "_ari_get_json", fake_get)
    monkeypatch.setattr(bridge_cleanup, "_ari_delete_bridge", should_not_delete)

    result = await bridge_cleanup.run_bridge_cleanup_once(
        datetime(2026, 7, 26, 6, 0, tzinfo=timezone.utc)
    )

    assert result["status"] == "abortado"
    assert result["bridges_removidos"] == 0
    assert "campanha" in result["motivo"]


@pytest.mark.asyncio
async def test_bridge_cleanup_admin_report_endpoint(client):
    ac, *_ = client
    await _admin_login(ac)

    response = await ac.get("/admin/bridge-cleanup")

    assert response.status_code == 200
    body = response.json()
    assert body["schedule"]["hour"] == 3
    assert body["schedule"]["timezone"] == "America/Sao_Paulo"
    assert isinstance(body["runs"], list)
