import asyncio
import csv
import hmac
import io
import json
import os
import secrets
from datetime import datetime, timezone
from contextlib import asynccontextmanager
from typing import Set
from collections import defaultdict, deque
from time import monotonic

import aiosqlite
from fastapi import FastAPI, File, Form, Header, Request, Response, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import MutableHeaders
import pathlib

from models import DB_PATH, init_db, get_all_settings, upsert_settings, read_env_or_file
from dialer import (notify_campaign_activity, originate_trunk_test, hangup_trunk_test,
                    start_campaign, stop_campaign, running_campaigns,
                    cancel_call_timeout)
from agents import (
    ARI_BASE, ARI_USER, ARI_PASS,
    get_sip_trunk_channels,
    has_online_available_agent, is_agent_sip_online,
    get_agents, get_agent, get_mode, set_agent_status,
    pause_agent_queue, seed_agents_if_empty, create_agent, create_attendant_position,
    regenerate_attendant_token, activate_attendant_position, update_agent,
    delete_agent, heartbeat_agent, get_agentes_ativos_count,
    set_agentes_ativos_count, sanitize_agent, rotate_agent_sip_password,
    validar_nome, validar_extensao, ValidationError,
    get_campaign_agent_ids, set_campaign_agents, get_all_campaign_agent_ids,
    get_agent_campaign_ids,
)
from router import get_agent_call_identity, mark_current_call_voicemail, run_router
from phone_utils import MAX_UPLOAD_BYTES, clean_contacts, normalize_phone, parse_contacts_file
import auth
import oidc
import calls
import cleanup
import recycle
import recovery
import bridge_cleanup
import call_reports
from activity_view import get_activity_snapshot


async def _supervise_background_task(name: str, task_factory, restart_delay: int = 5):
    """Recria uma task crítica se ela terminar sem derrubar o FastAPI."""
    while True:
        task = asyncio.create_task(task_factory(), name=name)
        try:
            await task
        except asyncio.CancelledError:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
            raise
        except Exception as exc:
            print(
                f"[supervisor] task {name} falhou "
                f"({type(exc).__name__}: {exc}); reiniciando em {restart_delay}s",
                flush=True,
            )
        else:
            print(
                f"[supervisor] task {name} terminou inesperadamente; "
                f"reiniciando em {restart_delay}s",
                flush=True,
            )
        await asyncio.sleep(restart_delay)


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Inicializa o serviço e encerra com segurança as tasks de fundo."""
    await _startup()
    background_tasks = [
        asyncio.create_task(
            _supervise_background_task("ari-router", lambda: run_router(broadcast)),
            name="ari-router-supervisor",
        ),
        asyncio.create_task(cleanup.run_cleanup_loop()),
        asyncio.create_task(
            bridge_cleanup.run_bridge_cleanup_loop(),
            name="daily-bridge-cleanup",
        ),
        asyncio.create_task(_sip_health_loop()),
    ]
    try:
        yield
    finally:
        for task in background_tasks:
            task.cancel()
        await asyncio.gather(*background_tasks, return_exceptions=True)


app = FastAPI(title="Oferta Ativa", lifespan=lifespan)

ALLOWED_ORIGINS = [
    origin.strip() for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "https://oferta.imobos.win,https://ofertaativa.app.br,https://ofertaativa.arkitekt.space,http://localhost:8000",
    ).split(",") if origin.strip()
]


def _origin_allowed(origin: str | None) -> bool:
    """CORS não protege WebSocket; o handshake exige origem exata conhecida."""
    return bool(origin and origin in ALLOWED_ORIGINS)

SESSION_COOKIE = "session_token"
ADMIN_SESSION_COOKIE = "admin_session_token"
AGENT_SESSION_COOKIE = "agent_session_token"


def _session_cookie_name(request: Request | WebSocket) -> str:
    """Escolhe a sessão pelo contexto da página sem misturar admin e agente."""
    path = getattr(request, "url", None)
    path = str(getattr(path, "path", "")).lower()
    referer = request.headers.get("referer", "").lower()
    # As rotas /agentes/me/* pertencem à posição de atendimento por definição.
    # Sem esta âncora elas dependiam só do Referer: com o painel administrativo
    # aberto no mesmo navegador, a requisição caía no cookie de admin e o
    # softphone perdia a identidade do lead (nome e telefone da campanha).
    if path.startswith("/agentes/me"):
        return AGENT_SESSION_COOKIE
    if "/atendimento" in path or "/atendimento" in referer:
        return AGENT_SESSION_COOKIE
    return ADMIN_SESSION_COOKIE


@app.middleware("http")
async def cookie_session_middleware(request: Request, call_next):
    """Sessão vem só do cookie httpOnly `session_token`, sem armazenamento
    de credenciais no navegador. Aqui a gente promove o
    cookie pra um header Authorization: Bearer, assim os endpoints (que
    já esperavam Authorization) não precisam mudar de assinatura."""
    if "authorization" not in request.headers:
        token = (request.cookies.get(_session_cookie_name(request))
                 or request.cookies.get(SESSION_COOKIE)
                 or request.cookies.get(AGENT_SESSION_COOKIE)
                 or request.cookies.get(ADMIN_SESSION_COOKIE))
        if token:
            headers = MutableHeaders(scope=request.scope)
            headers["authorization"] = f"Bearer {token}"
    return await call_next(request)


def _set_session_cookie(response: Response, request: Request, token: str,
                        cookie_name: str | None = None):
    # Atrás do Traefik a conexão Traefik->backend é http mesmo em produção
    # (TLS termina no Traefik) — por isso olha X-Forwarded-Proto antes de
    # decidir a flag Secure, senão o cookie nunca sairia como Secure.
    scheme = request.headers.get("x-forwarded-proto", request.url.scheme)
    selected_cookie = cookie_name or _session_cookie_name(request)
    response.set_cookie(
        key=selected_cookie,
        value=token,
        httponly=True,
        samesite="lax",
        secure=(scheme == "https"),
        max_age=60 * 60 * 24 * auth.SESSION_MAX_DAYS,
        path="/",
    )
    # Compatibilidade com clientes antigos/testes que ainda leem o nome
    # original. As rotas novas sempre priorizam os cookies separados.
    if selected_cookie != SESSION_COOKIE:
        response.set_cookie(
            key=SESSION_COOKIE,
            value=token,
            httponly=True,
            samesite="lax",
            secure=(scheme == "https"),
            max_age=60 * 60 * 24 * auth.SESSION_MAX_DAYS,
            path="/",
        )


ws_clients: Set[WebSocket] = set()
_login_attempts: dict[str, deque] = defaultdict(deque)
# A sessão de ligação direta usa os mesmos canais do tronco já configurado.
# Guardamos somente a reserva lógica escolhida no dashboard; a originação,
# áudio e desligamento continuam no fluxo de teste existente.
_test_call_channel_slots: dict[str, int] = {}
_test_call_reserved_slots: set[int] = set()
_test_call_slots_lock = asyncio.Lock()


def _login_allowed(request: Request, identity: str) -> bool:
    """Limite simples por IP/conta; evita força bruta sem depender de Redis."""
    address = request.client.host if request.client else "unknown"
    key = f"{address}:{identity.lower()}"
    now = monotonic()
    attempts = _login_attempts[key]
    while attempts and attempts[0] < now - 15 * 60:
        attempts.popleft()
    if len(attempts) >= 10:
        return False
    attempts.append(now)
    return True


async def _authenticated_actor(authorization: str | None) -> tuple[bool, int | None] | None:
    """Retorna (é gerente/admin, id do corretor) para rotas de dados pessoais."""
    if await auth.require_admin(authorization):
        return True, None
    agent_id = await auth.require_agente(authorization)
    if not agent_id:
        return None
    return await auth.require_gerente_ou_admin(authorization), agent_id


async def broadcast(data: dict):
    message = json.dumps(data)
    dead = set()
    for ws in ws_clients:
        try:
            await ws.send_text(message)
        except Exception:
            dead.add(ws)
    ws_clients.difference_update(dead)


async def _startup():
    await init_db()
    await seed_agents_if_empty()
    from agents import load_mode_from_db
    await load_mode_from_db()
    await auth.seed_admin_if_empty()
    # Gera a configuração efetiva no primeiro boot. Arquivos .conf montados
    # pelo Docker não expandem ${VAR} automaticamente.
    initial_settings = await get_all_settings()
    sip_settings = {
        key: initial_settings.get(key, "")
        for key in ("SIP_HOST", "SIP_USER", "SIP_PASS", "CALLER_ID")
    }
    if all(sip_settings[key] for key in ("SIP_HOST", "SIP_USER", "SIP_PASS")):
        try:
            if await _write_pjsip(sip_settings):
                await _reload_asterisk()
        except Exception as exc:
            print(f"[startup] falha ao configurar trunk SIP: {exc}")
    try:
        stats = await recovery.recover_stale_state()
        if any(stats.values()):
            print(f"[startup] recovery: {stats}")
    except Exception as exc:
        print(f"[startup] recovery falhou: {exc}")


async def _sip_health_loop():
    """Mantém o status da fila alinhado ao registro real do Asterisk."""
    while True:
        try:
            for agent in await get_agents():
                if not agent.get("ativo") or not agent.get("aprovado"):
                    continue
                online = await is_agent_sip_online(agent["extensao"])
                # Um REGISTER WebRTC pode cair durante reload/reconexão. Se o
                # contato voltar, reabilite automaticamente a posição para que
                # uma falha transitória não deixe o agente preso em offline.
                if online and agent.get("status") == "offline":
                    await set_agent_status(agent["id"], "livre")
                    print(f"[sip-health] {agent['extensao']} online; recolocado na fila")
                    await broadcast({"event": "agent_status", "agent_id": agent["id"],
                                     "name": agent["nome"], "status": "livre"})
                    continue
                if agent.get("status") not in ("livre", "em_chamada"):
                    continue
                if not online and agent.get("status") == "livre":
                    await set_agent_status(agent["id"], "offline")
                    print(f"[sip-health] {agent['extensao']} offline; removido da fila")
                    await broadcast({"event": "agent_status", "agent_id": agent["id"],
                                     "name": agent["nome"], "status": "offline"})
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"[sip-health] falha na verificação: {exc}")
        await asyncio.sleep(15)


app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-ARI-Webhook-Secret"],
)


# ─── WebSocket ────────────────────────────────────────────────────────────────

@app.websocket("/events-ws")
async def websocket_endpoint(websocket: WebSocket):
    if not _origin_allowed(websocket.headers.get("origin")):
        await websocket.close(code=4403)
        return
    token = websocket.cookies.get(ADMIN_SESSION_COOKIE) or websocket.cookies.get(SESSION_COOKIE)
    session = await auth.get_session(token)
    # Eventos do painel carregam PII da campanha. Corretor recebe os dados da
    # própria chamada via SIP, sem observar a operação inteira.
    authorization = f"Bearer {token}" if token else None
    if not session or not await auth.require_gerente_ou_admin(authorization):
        await websocket.close(code=4403)
        return
    await websocket.accept()
    ws_clients.add(websocket)
    # Envia estado inicial dos agentes e modo
    await websocket.send_text(json.dumps({
        "event": "init",
        "mode": get_mode(),
        "agents": await get_agents(),
        "agentes_ativos": await get_agentes_ativos_count(),
    }))
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_clients.discard(websocket)


@app.websocket("/atendimento-atividade-ws")
async def attendant_activity_websocket(websocket: WebSocket):
    """Canal sanitizado e somente leitura para o quadro do atendente.

    É separado de ``/events-ws`` porque o stream administrativo contém PII.
    Uma falha aqui encerra somente este quadro; não alcança SIP, ARI ou dialer.
    """
    if not _origin_allowed(websocket.headers.get("origin")):
        await websocket.close(code=4403)
        return

    token = (
        websocket.cookies.get(AGENT_SESSION_COOKIE)
        or websocket.cookies.get(SESSION_COOKIE)
    )
    session = await auth.get_session(token)
    if not session or session.get("tipo") != "atendente" or not session.get("agent_id"):
        await websocket.close(code=4403)
        return

    await websocket.accept()
    last_signature = None
    try:
        while True:
            snapshot = await get_activity_snapshot(int(session["agent_id"]))
            # O cronômetro da campanha muda a cada segundo e o atendente já o
            # recalcula localmente a partir do valor recebido; incluí-lo na
            # comparação forçava reenvio (e reconstrução total da lista de
            # ligações na tela) a cada segundo, mesmo sem nenhuma mudança real.
            signature = {k: v for k, v in snapshot.items() if k != "campaign_elapsed_seconds"}
            if signature != last_signature:
                await websocket.send_text(json.dumps(snapshot))
                last_signature = signature
            await asyncio.sleep(1)
    except (WebSocketDisconnect, asyncio.CancelledError):
        return
    except Exception as exc:
        print(f"[activity-view] quadro desconectado: {exc}")


# ─── Modo de discagem ─────────────────────────────────────────────────────────

@app.get("/mode")
async def get_dial_mode():
    """Mantido só por compatibilidade — sempre 'multi' agora, sem modo único."""
    return {"mode": get_mode()}


# ─── Autenticação ─────────────────────────────────────────────────────────────
# Superadmin: senha única (ADMIN_PASSWORD no .env) — gerencia/aprova corretores.
# Corretor: se cadastra (fica pendente), loga depois que o admin aprova.

@app.post("/auth/admin/login")
async def admin_login(data: dict, request: Request, response: Response):
    if not _login_allowed(request, data.get("email") or ""):
        return {"error": "Muitas tentativas; aguarde 15 minutos"}
    result = await auth.login_admin(data.get("email") or "", data.get("senha") or "")
    if "token" in result:
        _set_session_cookie(response, request, result.pop("token"), ADMIN_SESSION_COOKIE)
    return result


@app.get("/auth/admin/me")
async def admin_me(authorization: str | None = Header(None)):
    if not await auth.require_admin(authorization):
        return {"error": "Não autorizado"}
    return {"email": auth.ADMIN_EMAIL, "role": "superadmin"}


@app.post("/agentes/criar-corretor")
async def criar_corretor_endpoint(data: dict, authorization: str | None = Header(None)):
    """Cria gerentes ou posições; operação exclusiva do superadmin."""
    is_admin = await auth.require_admin(authorization)
    if not is_admin:
        return {"error": "Não autorizado"}

    nome    = (data.get("nome") or "").strip()
    usuario = (data.get("usuario") or "").strip()
    senha   = data.get("senha") or ""
    numero  = (data.get("numero") or "").strip()
    creci   = (data.get("creci") or "").strip()
    # Só o superadmin de verdade pode criar já como gerente.
    role = (data.get("role") or "atendente") if is_admin else "atendente"

    if not nome:
        return {"error": "Nome da posição é obrigatório"}
    try:
        validar_nome(nome)
    except ValidationError as exc:
        return {"error": str(exc)}
    if role == "atendente":
        creator = "Superadmin"
        if not is_admin:
            creator_id = await auth.require_corretor(authorization)
            creator_agent = await get_agent(creator_id) if creator_id else None
            creator = creator_agent["nome"] if creator_agent else "Gerente"
        result, activation_token = await create_attendant_position(nome, creator)
        await broadcast({"event": "agent_created", "nome": nome})
        return {**sanitize_agent(result), "activation_token": activation_token}

    if not usuario or len(senha) < 6:
        return {"error": "E-mail e senha (mín. 6 caracteres) são obrigatórios para gerente"}
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute("SELECT id FROM agentes WHERE usuario = ?", (usuario,)) as cur:
            if await cur.fetchone():
                return {"error": "Usuário já existe"}

    result = await auth.criar_corretor(nome, usuario, senha, numero, creci, role)
    await broadcast({"event": "agent_created", "nome": nome})
    return result


@app.get("/atendentes/disponiveis")
async def list_available_attendants():
    """Lista posições ativáveis, sem expor credenciais ou chave."""
    agents = await get_agents()
    return [
        {"id": a["id"], "nome": a["nome"], "status": a["status"], "criado_por": a.get("criado_por")}
        for a in agents
        if a.get("role") == "atendente" and a.get("ativo") and a.get("activation_token_hash")
    ]


@app.post("/atendentes/{agent_id}/ativar")
async def activate_attendant(agent_id: int, data: dict, request: Request, response: Response):
    if not _login_allowed(request, f"atendente:{agent_id}"):
        return {"error": "Muitas tentativas; aguarde 15 minutos"}
    agent = await activate_attendant_position(agent_id, (data.get("token") or "").strip())
    if not agent:
        return {"error": "Chave inválida ou posição indisponível"}
    token = await auth.create_session("atendente", agent_id=agent_id)
    _set_session_cookie(response, request, token, AGENT_SESSION_COOKIE)
    return {"id": agent_id, "nome": agent["nome"], "role": "atendente"}


@app.post("/atendentes/{agent_id}/regenerar-chave")
async def regenerate_attendant_key(agent_id: int, authorization: str | None = Header(None)):
    # Exclusivo do superadmin: regerar a chave derruba a sessão da estação e
    # deixa a posição offline. Não é operação de gerente.
    if not await auth.require_admin(authorization):
        return {"error": "Não autorizado"}
    agent, token = await regenerate_attendant_token(agent_id)
    if not agent:
        return {"error": "Posição de atendimento não encontrada"}
    return {**sanitize_agent(agent), "activation_token": token}


@app.post("/agentes/{agent_id}/redefinir-senha")
async def redefinir_senha_endpoint(agent_id: int, data: dict, authorization: str | None = Header(None)):
    if not await auth.require_admin(authorization):
        return {"error": "Não autorizado"}
    nova_senha = data.get("senha") or ""
    if len(nova_senha) < 6:
        return {"error": "Senha precisa ter no mínimo 6 caracteres"}
    agent = await get_agent(agent_id)
    if not agent:
        return {"error": "Corretor não encontrado"}
    await auth.redefinir_senha_corretor(agent_id, nova_senha)
    return {"ok": True}


@app.post("/auth/corretor/login")
async def corretor_login(data: dict, request: Request, response: Response):
    if not _login_allowed(request, data.get("usuario") or ""):
        return {"error": "Muitas tentativas; aguarde 15 minutos"}
    result = await auth.login_corretor(data.get("usuario") or "", data.get("senha") or "")
    if "token" in result:
        # Contas de gerente usam o painel administrativo. Manter sua sessão no
        # cookie do atendente substituía a posição WebRTC ativa quando ambos
        # eram usados no mesmo navegador e o logout seguinte rotacionava a
        # senha SIP da posição errada.
        cookie_name = (ADMIN_SESSION_COOKIE
                       if result.get("role") == "gerente"
                       else AGENT_SESSION_COOKIE)
        _set_session_cookie(response, request, result.pop("token"), cookie_name)
    return result


@app.get("/auth/me")
async def whoami(authorization: str | None = Header(None)):
    """Quem está logado nessa sessão (via cookie) — superadmin, gerente ou
    atendente. Front-end usa isso pra restaurar a UI sem guardar credenciais
    no navegador."""
    session = await auth.get_session(auth._extract_token(authorization))
    if not session:
        return {"error": "Não autenticado"}
    if session["tipo"] == "admin":
        admin = await auth.get_admin(session["agent_id"])
        return {
            "role": "superadmin",
            "nome": admin["nome"] if admin else "Superadmin",
            "email": admin["email"] if admin else auth.ADMIN_EMAIL,
        }
    agent = await get_agent(session["agent_id"])
    if not agent:
        return {"error": "Não autenticado"}
    return {
        "role": "atendente" if session["tipo"] == "atendente" else agent["role"],
        "nome": agent["nome"],
        "agent_id": agent["id"],
    }


_OIDC_STATE_COOKIE = "imobos_oferta_oidc_state"


@app.get("/health")
async def health_check():
    """Sonda de integridade usada pelo Docker Swarm e monitoramento."""
    return {"status": "ok", "module": "oferta-ativa"}


async def _probe_asterisk_ari() -> bool:
    import aiohttp
    try:
        timeout = aiohttp.ClientTimeout(total=2.0)
        auth_obj = aiohttp.BasicAuth(ARI_USER, ARI_PASS) if (ARI_USER or ARI_PASS) else None
        async with aiohttp.ClientSession(timeout=timeout) as session:
            async with session.get(f"{ARI_BASE}/asterisk/info", auth=auth_obj) as resp:
                return resp.status == 200
    except Exception:
        return False


@app.get("/imobos/v1/connections")
async def imobos_connections_status(request: Request):
    """Adaptador somente leitura v1 para o painel /connections do imobOS Core."""
    expected = read_env_or_file("IMOBOS_STATUS_TOKEN", "")
    if not expected:
        return JSONResponse(
            {"error": "status adapter not configured"},
            status_code=503,
            headers={"Cache-Control": "no-store"},
        )
    auth_header = request.headers.get("authorization", "")
    parts = auth_header.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not hmac.compare_digest(parts[1].strip(), expected):
        return JSONResponse(
            {"error": "unauthorized"},
            status_code=401,
            headers={"Cache-Control": "no-store"},
        )

    ari_connected = await _probe_asterisk_ari()
    sip_domain_configured = bool(os.getenv("SIP_AGENT_DOMAIN", "").strip())
    if ari_connected and sip_domain_configured:
        status = "healthy"
        reason = "Asterisk ARI conectado e domínio SIP/WebRTC configurado."
    elif ari_connected or sip_domain_configured:
        status = "degraded"
        reason = (
            "Asterisk ARI inacessível no momento."
            if not ari_connected
            else "Domínio SIP_AGENT_DOMAIN não configurado."
        )
    else:
        status = "unavailable"
        reason = "Asterisk ARI inacessível e domínio SIP não configurado."

    return JSONResponse(
        {
            "contract_version": "1.0.0",
            "module": "oferta-ativa",
            "status": status,
            "sip_webrtc": {
                "status": status,
                "ari_connected": ari_connected,
                "sip_domain_configured": sip_domain_configured,
                "reason": reason,
            },
            "observed_at": datetime.now(timezone.utc).isoformat(),
        },
        status_code=200,
        headers={"Cache-Control": "no-store"},
    )


@app.get("/auth/oidc/config")
async def oidc_config():
    """Informa à interface se o login único (Keycloak) está habilitado."""
    return {
        "enabled": oidc.is_oidc_configured(),
        "login_url": "/auth/oidc/login",
    }


@app.get("/auth/oidc/login")
async def oidc_login(request: Request):
    """Inicia Authorization Code + PKCE S256 redirecionando ao Keycloak."""
    if not oidc.is_oidc_configured():
        return JSONResponse({"error": "SSO indisponível"}, status_code=503)
    try:
        auth_url, state = await oidc.create_auth_request()
    except Exception as exc:
        print(f"[oidc] falha ao iniciar login: {type(exc).__name__}: {exc}", flush=True)
        return RedirectResponse("/?sso_error=indisponivel", status_code=302)
    scheme = request.headers.get("x-forwarded-proto", request.url.scheme)
    response = RedirectResponse(auth_url, status_code=302)
    response.set_cookie(
        key=_OIDC_STATE_COOKIE,
        value=state,
        httponly=True,
        samesite="lax",
        secure=(scheme == "https"),
        max_age=600,
        path="/auth/oidc",
    )
    return response


@app.get("/auth/oidc/callback")
async def oidc_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
):
    """Valida state/PKCE/RS256 ID Token e vínculo explícito (iss, sub)."""
    def _fail(reason: str) -> RedirectResponse:
        resp = RedirectResponse(f"/?sso_error={reason}", status_code=302)
        resp.delete_cookie(_OIDC_STATE_COOKIE, path="/auth/oidc")
        return resp

    if not oidc.is_oidc_configured():
        return _fail("indisponivel")
    if error:
        return _fail("cancelado")
    cookie_state = request.cookies.get(_OIDC_STATE_COOKIE, "")
    if not code or not state or not cookie_state or not secrets.compare_digest(cookie_state, state):
        return _fail("estado_invalido")

    saved = await oidc.consume_auth_state(state)
    if not saved:
        return _fail("estado_invalido")

    try:
        tokens = await oidc.exchange_code_for_tokens(code, saved["code_verifier"])
        claims = await oidc.verify_id_token(tokens["id_token"], saved["nonce"])
    except Exception as exc:
        print(f"[oidc] falha no callback: {type(exc).__name__}: {exc}", flush=True)
        return _fail("token_invalido")

    identity = await oidc.resolve_oidc_identity(claims["iss"], claims["sub"])
    if not identity:
        return _fail("acesso_nao_vinculado")

    if identity["role"] == "admin":
        admin_id = identity.get("admin_id")
        if admin_id is not None:
            admin = await auth.get_admin(int(admin_id))
            if not admin:
                return _fail("acesso_nao_vinculado")
            resolved_admin_id = admin["id"]
        else:
            async with aiosqlite.connect(DB_PATH) as db:
                async with db.execute("SELECT id FROM admins ORDER BY id ASC LIMIT 1") as cur:
                    row = await cur.fetchone()
            if not row:
                return _fail("acesso_nao_vinculado")
            resolved_admin_id = int(row[0])
        session_token = await auth.create_session("admin", agent_id=resolved_admin_id)
    elif identity["role"] == "gerente":
        agent_id = identity.get("agent_id")
        if agent_id is None:
            return _fail("acesso_nao_vinculado")
        agent = await get_agent(int(agent_id))
        if not agent or not agent.get("ativo") or not agent.get("aprovado") or agent.get("role") != "gerente":
            return _fail("acesso_nao_vinculado")
        session_token = await auth.create_session("corretor", agent_id=int(agent["id"]))
    else:
        return _fail("acesso_nao_vinculado")

    response = RedirectResponse("/", status_code=302)
    response.delete_cookie(_OIDC_STATE_COOKIE, path="/auth/oidc")
    _set_session_cookie(response, request, session_token, ADMIN_SESSION_COOKIE)
    return response


@app.post("/auth/oidc/backchannel-logout")
async def oidc_backchannel_logout(request: Request):
    """Encerra sessões locais vinculadas quando o Keycloak notifica logout."""
    if not oidc.is_oidc_configured():
        return JSONResponse({"error": "SSO indisponível"}, status_code=503)
    logout_token = ""
    content_type = request.headers.get("content-type", "").lower()
    if "application/x-www-form-urlencoded" in content_type or "multipart/form-data" in content_type:
        form = await request.form()
        raw = form.get("logout_token")
        logout_token = raw.strip() if isinstance(raw, str) else ""
    else:
        raw_body = (await request.body()).decode("utf-8", errors="ignore")
        from urllib.parse import parse_qs
        parsed = parse_qs(raw_body)
        if parsed.get("logout_token"):
            logout_token = parsed["logout_token"][0].strip()

    if not logout_token:
        return JSONResponse({"error": "logout_token ausente"}, status_code=400)

    try:
        iss, sub = await oidc.verify_logout_token(logout_token)
    except Exception:
        return JSONResponse({"error": "logout_token inválido"}, status_code=400)

    identity = await oidc.resolve_oidc_identity(iss, sub)
    if identity:
        async with aiosqlite.connect(DB_PATH) as db:
            if identity["role"] == "admin":
                admin_id = identity.get("admin_id")
                if admin_id is not None:
                    await db.execute(
                        "DELETE FROM sessions WHERE tipo = 'admin' AND (agent_id = ? OR agent_id IS NULL)",
                        (int(admin_id),),
                    )
                else:
                    await db.execute("DELETE FROM sessions WHERE tipo = 'admin'")
            elif identity["role"] == "gerente" and identity.get("agent_id") is not None:
                await db.execute(
                    "DELETE FROM sessions WHERE tipo = 'corretor' AND agent_id = ?",
                    (int(identity["agent_id"]),),
                )
            await db.commit()
    return {"ok": True}


@app.post("/auth/logout")
async def logout(request: Request, authorization: str | None = Header(None),
                 response: Response = None):
    """Encerra a sessão individual do usuário no servidor."""
    scope = request.query_params.get("scope")
    cookie_name = None
    if scope == "admin":
        cookie_name = ADMIN_SESSION_COOKIE
    elif scope == "agent":
        cookie_name = AGENT_SESSION_COOKIE

    # Um logout com escopo nunca pode cair no cookie legado/de outro contexto.
    # Isso impede a aba administrativa de encerrar uma posição WebRTC ativa.
    token = (request.cookies.get(cookie_name) if cookie_name
             else auth._extract_token(authorization))
    session = await auth.get_session(token)
    if session and session["tipo"] == "atendente" and session.get("agent_id"):
        await rotate_agent_sip_password(session["agent_id"])
    await auth.destroy_session(token)
    if response is not None:
        selected_cookie = cookie_name or _session_cookie_name(request)
        response.delete_cookie(selected_cookie, path="/")
        # Apaga o legado somente quando ele representa a mesma sessão. Não
        # remova o legado do atendente durante um logout administrativo.
        if token and request.cookies.get(SESSION_COOKIE) == token:
            response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


# ─── Agentes (corretores) ─────────────────────────────────────────────────────

@app.get("/agents")
async def list_agents(authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    return [sanitize_agent(a) for a in await get_agents()]


@app.post("/agentes")
async def add_agent(data: dict, authorization: str | None = Header(None)):
    if not await auth.require_admin(authorization):
        return {"error": "Não autorizado"}
    nome     = (data.get("nome") or "").strip()
    extensao = (data.get("extensao") or "").strip()
    if not nome or not extensao:
        return {"error": "Nome e extensão são obrigatórios"}
    try:
        validar_nome(nome)
        validar_extensao(extensao)
    except ValidationError as exc:
        return {"error": str(exc)}
    agent = await create_agent(nome, extensao, data.get("numero", ""), data.get("creci", ""))
    await broadcast({"event": "agent_created", "agent": sanitize_agent(agent)})
    return sanitize_agent(agent)


@app.patch("/agentes/{agent_id}")
async def edit_agent(agent_id: int, data: dict, authorization: str | None = Header(None)):
    is_admin = await auth.require_admin(authorization)
    if not is_admin:
        return {"error": "Não autorizado"}
    agent = await get_agent(agent_id)
    if not agent:
        return {"error": "Corretor não encontrado"}
    # Só o superadmin de verdade promove/rebaixa gerente — evita que um
    # gerente se autopromova ou promova outro corretor a gerente.
    role = data.get("role") if is_admin else None
    if data.get("nome") is not None:
        try:
            validar_nome(data["nome"])
        except ValidationError as exc:
            return {"error": str(exc)}
    updated = await update_agent(
        agent_id,
        nome=data.get("nome"),
        ativo=data.get("ativo"),
        aprovado=data.get("aprovado"),
        role=role,
        numero=data.get("numero"),
        creci=data.get("creci"),
    )
    await broadcast({"event": "agent_updated", "agent": sanitize_agent(updated)})
    return sanitize_agent(updated)


@app.delete("/agentes/{agent_id}")
async def remove_agent(agent_id: int, authorization: str | None = Header(None)):
    if not await auth.require_admin(authorization):
        return {"error": "Não autorizado"}
    agent = await get_agent(agent_id)
    if not agent:
        return {"error": "Atendente não encontrado"}
    await delete_agent(agent_id)
    # Se a posição removida fazia parte do limite selecionado, reduz o
    # limite imediatamente. Assim o painel e o discador não ficam mostrando
    # uma vaga que já não existe.
    await set_agentes_ativos_count(await get_agentes_ativos_count())
    await broadcast({"event": "agent_deleted", "agent_id": agent_id})
    return {"deleted": agent_id}


@app.post("/agentes/{agent_id}/heartbeat")
async def agent_heartbeat(agent_id: int, authorization: str | None = Header(None)):
    if await auth.require_agente(authorization) != agent_id:
        return {"error": "Não autorizado"}
    await heartbeat_agent(agent_id)
    return {"ok": True}


@app.post("/trunk/test-call")
async def test_trunk_call(data: dict, authorization: str | None = Header(None)):
    """Ligação direta pelo fluxo já existente de teste do tronco."""
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Somente o superadmin ou gerente pode testar o tronco SIP"}
    try:
        slot = int(data.get("channel"))
    except (TypeError, ValueError):
        return {"error": "Selecione um canal livre"}

    async with _test_call_slots_lock:
        slots = await _get_test_call_slots()
        selected = next((item for item in slots if item["id"] == slot), None)
        if not selected or not selected["available"]:
            return {"error": "O canal selecionado não está livre"}
        _test_call_reserved_slots.add(slot)
    try:
        channel_id = await originate_trunk_test(data.get("phone") or "")
        async with _test_call_slots_lock:
            _test_call_channel_slots[channel_id] = slot
        return {"ok": True, "channel_id": channel_id}
    except ValueError as exc:
        async with _test_call_slots_lock:
            _test_call_reserved_slots.discard(slot)
        return {"error": str(exc)}
    except Exception as exc:
        async with _test_call_slots_lock:
            _test_call_reserved_slots.discard(slot)
        print(f"[trunk-test] falha: {exc}")
        return {"error": "Não foi possível iniciar a ligação de teste. Verifique o registro SIP."}


async def _get_test_call_slots() -> list[dict]:
    """Mostra os canais lógicos do tronco para a ligação direta.

    Chamadas de campanha não têm identidade de canal no provedor, portanto
    ocupam os primeiros slots ainda não reservados pelo dashboard. Isso evita
    oferecer capacidade que já está sendo usada, sem alterar a ligação em si.
    """
    total = max(1, await get_sip_trunk_channels())
    async with aiosqlite.connect(DB_PATH) as db:
        # Uma posição vinculada à escala dedicada de uma campanha reserva
        # capacidade mesmo quando está momentaneamente sem uma chamada.
        # Campanhas encerradas (status stopped) deixam o canal livre. Escala
        # geral não reserva canal: ela só ocupa capacidade quando há chamada
        # operacional em andamento, tratado abaixo.
        async with db.execute(
            "SELECT COUNT(DISTINCT ca.agent_id) "
            "FROM campaign_agents ca "
            "JOIN campaigns c ON c.id = ca.campaign_id "
            "WHERE c.status <> 'stopped'"
        ) as cur:
            (dedicated_agents,) = await cur.fetchone()
        async with db.execute(
            "SELECT COUNT(*) FROM contacts WHERE status IN ('calling', 'em_atendimento')"
        ) as cur:
            (operational_calls,) = await cur.fetchone()
    occupied = set(_test_call_reserved_slots)
    # Slots são lógicos; a configuração do tronco não expõe uma identidade
    # por posição. Reservamos os primeiros N slots para as posições dedicadas,
    # mantendo a capacidade total correta sem tocar no fluxo de discagem.
    for slot in range(1, min(total, int(dedicated_agents or 0)) + 1):
        occupied.add(slot)
    remaining_operational = int(operational_calls or 0)
    for slot in range(1, total + 1):
        if slot not in occupied and remaining_operational:
            occupied.add(slot)
            remaining_operational -= 1
    return [
        {"id": slot, "label": f"Canal {slot}", "available": slot not in occupied}
        for slot in range(1, total + 1)
    ]


@app.get("/trunk/test-call/channels")
async def get_test_trunk_call_channels(authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Somente o superadmin ou gerente pode usar ligação direta"}
    async with _test_call_slots_lock:
        return {"channels": await _get_test_call_slots()}


@app.delete("/trunk/test-call/{channel_id}")
async def hangup_test_trunk_call(channel_id: str, authorization: str | None = Header(None)):
    """Encerra pelo painel uma chamada iniciada no teste do tronco."""
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Somente o superadmin ou gerente pode encerrar o teste do tronco SIP"}
    try:
        ended = await hangup_trunk_test(channel_id)
        return {"ok": True, "ended": ended}
    except ValueError as exc:
        return {"error": str(exc)}
    except Exception as exc:
        print(f"[trunk-test] falha ao encerrar: {exc}")
        return {"error": "Não foi possível encerrar a chamada de teste."}
    finally:
        async with _test_call_slots_lock:
            slot = _test_call_channel_slots.pop(channel_id, None)
            if slot is not None:
                _test_call_reserved_slots.discard(slot)


@app.post("/agentes/me/webrtc-session")
async def create_my_webrtc_session(request: Request, authorization: str | None = Header(None)):
    """Provisiona a credencial do endpoint WebRTC do próprio agente."""
    agent_id = await auth.require_agente(authorization)
    if not agent_id:
        return {"error": "Não autorizado — faça login"}
    # Reabrir/reconectar a tela não deve trocar a senha SIP: isso invalida o
    # REGISTER anterior e deixa o navegador e o Asterisk dessincronizados.
    agent = await get_agent(agent_id)
    if not agent:
        return {"error": "Corretor não encontrado"}
    public_ws = os.getenv("SIP_WS_PUBLIC_URL", "").strip()
    if not public_ws:
        scheme = request.headers.get("x-forwarded-proto", request.url.scheme)
        ws_scheme = "wss" if scheme == "https" else "ws"
        public_ws = f"{ws_scheme}://{request.headers.get('host', request.url.netloc)}/ws"
    return {
        "id": agent["id"],
        "nome": agent["nome"],
        "sip_user": agent["extensao"],
        "sip_password": agent["senha_sip"],
        "sip_domain": request.headers.get("host", request.url.hostname),
        "sip_ws": public_ws,
        "numero": agent["numero"],
        "creci": agent["creci"],
        "role": agent["role"],
    }


@app.get("/agentes/me/chamada-atual")
async def get_my_current_call(authorization: str | None = Header(None)):
    """Identidade do lead e campanha destinados ao canal autenticado."""
    agent_id = await auth.require_agente(authorization)
    if not agent_id:
        return {"error": "Não autorizado — faça login"}
    identity = get_agent_call_identity(agent_id)
    if not identity:
        return {"active": False}
    campaign = None
    campaign_id = identity.get("campaign_id")
    if campaign_id:
        async with aiosqlite.connect(DB_PATH) as db:
            db.row_factory = aiosqlite.Row
            async with db.execute(
                "SELECT name, status FROM campaigns WHERE id = ?",
                (campaign_id,),
            ) as cur:
                campaign = await cur.fetchone()
    return {
        "active": True,
        **identity,
        "campaign_name": campaign["name"] if campaign else "",
        "campaign_status": campaign["status"] if campaign else "",
    }


@app.post("/agentes/me/chamada-atual/caixa-postal")
async def mark_my_current_call_as_voicemail(authorization: str | None = Header(None)):
    """Classifica a chamada ativa; o navegador envia o BYE somente após este commit."""
    agent_id = await auth.require_agente(authorization)
    if not agent_id:
        return {"error": "Não autorizado — faça login"}
    result = await mark_current_call_voicemail(agent_id)
    if not result:
        return {"error": "Nenhuma chamada atendida ativa para este agente"}
    return {"ok": True, **result}


@app.post("/agentes/me/pausar")
async def pausar_proprio_atendimento(authorization: str | None = Header(None)):
    """Pausa manual do próprio atendente — também pausa a(s) campanha(s)
    onde ele é escala dedicada, pra não continuar discando sem ninguém
    disponível pra atender."""
    agent_id = await auth.require_agente(authorization)
    if not agent_id:
        return {"error": "Não autorizado — faça login"}
    agent = await get_agent(agent_id)
    if not agent:
        return {"error": "Atendente não encontrado"}
    if agent.get("status") == "em_chamada":
        return {"error": "Encerre a chamada atual antes de pausar."}

    await _set_agent_pause_state(agent_id, True)

    pausadas = []
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        for campaign_id in await get_agent_campaign_ids(agent_id):
            async with db.execute(
                "SELECT status FROM campaigns WHERE id = ?", (campaign_id,)
            ) as cur:
                row = await cur.fetchone()
            if row and row["status"] == "running":
                pausadas.append(campaign_id)
    for campaign_id in pausadas:
        await _pause_campaign_row(campaign_id)
        await broadcast({"event": "campaign_paused_by_agent", "campaign_id": campaign_id, "agent_id": agent_id})

    return {"status": "pausado", "campaigns_paused": pausadas}


@app.post("/agentes/me/retomar")
async def retomar_proprio_atendimento(
    request: Request, authorization: str | None = Header(None)
):
    """Retoma o próprio atendente — também retoma a(s) campanha(s) onde ele
    é escala dedicada e que ficaram pausadas por conta dessa mesma pausa."""
    agent_id = await auth.require_agente(authorization)
    if not agent_id:
        return {"error": "Não autorizado — faça login"}
    agent = await get_agent(agent_id)
    if not agent:
        return {"error": "Atendente não encontrado"}
    if not await is_agent_sip_online(agent["extensao"]):
        return {"error": "Softphone SIP não está registrado no Asterisk"}

    await _set_agent_pause_state(agent_id, False)

    # O primeiro Retomar também precisa iniciar a campanha global que aparece
    # no quadro do atendente. Clientes antigos não enviam corpo; nesse caso
    # mantemos o comportamento anterior para campanhas dedicadas.
    campaign_id_requested = None
    try:
        payload = await request.json()
        campaign_id_requested = int(payload.get("campaign_id")) if payload.get("campaign_id") else None
    except (TypeError, ValueError, AttributeError):
        pass

    retomadas = []
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        dedicated_ids = await get_agent_campaign_ids(agent_id)
        if campaign_id_requested is not None:
            candidate_ids = {campaign_id_requested}
        else:
            candidate_ids = dedicated_ids
        for campaign_id in candidate_ids:
            async with db.execute(
                "SELECT status FROM campaigns c WHERE c.id = ? AND ("
                "EXISTS (SELECT 1 FROM campaign_agents ca "
                "WHERE ca.campaign_id = c.id AND ca.agent_id = ?) OR "
                "NOT EXISTS (SELECT 1 FROM campaign_agents ca "
                "WHERE ca.campaign_id = c.id))",
                (campaign_id, agent_id),
            ) as cur:
                row = await cur.fetchone()
            if row and row["status"] == "paused":
                retomadas.append(campaign_id)
    for campaign_id in retomadas:
        if await _start_campaign_row(campaign_id):
            await broadcast({"event": "campaign_resumed_by_agent", "campaign_id": campaign_id, "agent_id": agent_id})

    return {"status": "livre", "campaigns_resumed": retomadas}


@app.get("/agentes/ativos")
async def get_ativos(authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    total = len([
        a for a in await get_agents()
        if (a.get("role") == "atendente" and a.get("ativo")
            and a.get("activation_token_hash"))
    ])
    return {
        "agentes_ativos": await get_agentes_ativos_count(),
        "total_agentes": total,
        "sip_trunk_channels": await get_sip_trunk_channels(),
    }


@app.post("/agentes/ativos/{quantidade}")
async def set_ativos(quantidade: int, authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    n = await set_agentes_ativos_count(quantidade)
    await broadcast({"event": "agentes_ativos_changed", "agentes_ativos": n})
    return {"agentes_ativos": n}


@app.post("/agents/{agent_id}/status/{status}")
async def update_agent_status(agent_id: int, status: str, authorization: str | None = Header(None)):
    corretor_id = await auth.require_agente(authorization)
    if corretor_id != agent_id and not await auth.require_admin(authorization):
        return {"error": "Não autorizado"}
    agent = await get_agent(agent_id)
    if not agent:
        return {"error": "Corretor não encontrado"}
    if status not in ("offline", "livre", "em_chamada", "pausado"):
        return {"error": "Status inválido"}

    # O heartbeat HTTP só indica que a página está aberta. Nunca anuncie
    # disponibilidade para o discador enquanto o REGISTER WebRTC não estiver
    # ativo no Asterisk; caso contrário a campanha reserva um agente que não
    # consegue receber o INVITE e classifica a chamada como sem_agente.
    if status == "livre" and not await is_agent_sip_online(agent["extensao"]):
        await set_agent_status(agent_id, "offline")
        return {"error": "Softphone SIP não está registrado no Asterisk"}

    # O heartbeat do navegador reanuncia "livre" periodicamente e não sabe se
    # há uma chamada em andamento no momento exato do POST. Sem esta guarda,
    # uma corrida entre o heartbeat e o INVITE fazia o router despachar uma
    # segunda ligação para um corretor que já estava em atendimento.
    if status == "livre" and agent.get("status") == "em_chamada":
        return {"agent_id": agent_id, "status": "em_chamada"}

    await set_agent_status(agent_id, status)

    # Se modo multi, pausa/despausa na fila também
    if get_mode() == "multi":
        await pause_agent_queue(agent["extensao"], paused=(status == "pausado"))

    await broadcast({
        "event": "agent_status",
        "agent_id": agent_id,
        "name": agent["nome"],
        "status": status
    })
    return {"agent_id": agent_id, "status": status}


# ─── Campanhas ────────────────────────────────────────────────────────────────

async def _authorize_campaign_write(campaign_id: int, authorization: str | None) -> str | None:
    """None se autorizado a alterar a campanha; senão a mensagem de erro.

    Superadmin sempre passa. Gerente passa apenas se a campanha não estiver
    bloqueada — o bloqueio é decidido exclusivamente pelo superadmin.
    """
    if await auth.require_admin(authorization):
        return None
    if not await auth.require_gerente_ou_admin(authorization):
        return "Não autorizado"
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT locked FROM campaigns WHERE id = ?", (campaign_id,)
        ) as cur:
            row = await cur.fetchone()
    if row and row[0]:
        return "Campanha bloqueada pelo superadmin"
    return None


@app.post("/campaigns/{campaign_id}/lock")
async def lock_campaign(campaign_id: int, authorization: str | None = Header(None)):
    if not await auth.require_admin(authorization):
        return {"error": "Não autorizado"}
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            "UPDATE campaigns SET locked = 1, locked_at = CURRENT_TIMESTAMP WHERE id = ?",
            (campaign_id,),
        )
        await db.commit()
        if cur.rowcount != 1:
            return {"error": "Campanha não encontrada"}
    await broadcast({"event": "campaign_locked", "campaign_id": campaign_id})
    return {"campaign_id": campaign_id, "locked": True}


@app.post("/campaigns/{campaign_id}/unlock")
async def unlock_campaign(campaign_id: int, authorization: str | None = Header(None)):
    if not await auth.require_admin(authorization):
        return {"error": "Não autorizado"}
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            "UPDATE campaigns SET locked = 0, locked_at = NULL WHERE id = ?",
            (campaign_id,),
        )
        await db.commit()
        if cur.rowcount != 1:
            return {"error": "Campanha não encontrada"}
    await broadcast({"event": "campaign_unlocked", "campaign_id": campaign_id})
    return {"campaign_id": campaign_id, "locked": False}


@app.get("/calls/active-count")
async def get_active_calls_count(authorization: str | None = Header(None)):
    """Quantas ligações estão em andamento agora, em qualquer campanha.

    Somente leitura — indicador pra quem administra remotamente saber que
    tem gente usando o sistema antes de pausar/bloquear alguma campanha.
    """
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT COUNT(*) FROM contacts WHERE status IN ('calling', 'em_atendimento')"
        ) as cur:
            (total,) = await cur.fetchone()
    return {"active_calls": total}


@app.get("/campaigns")
async def list_campaigns(authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    escalas = await get_all_campaign_agent_ids()
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM campaigns ORDER BY created_at DESC") as cur:
            rows = await cur.fetchall()
        result = []
        for row in rows:
            async with db.execute(
                "SELECT status, COUNT(*) as total FROM contacts WHERE campaign_id = ? GROUP BY status",
                (row["id"],)
            ) as cur2:
                stats = {r["status"]: r["total"] for r in await cur2.fetchall()}
            # Lista vazia = campanha usa a escala geral (agentes ativos).
            result.append({
                **dict(row),
                "stats": stats,
                "agent_ids": escalas.get(row["id"], []),
            })
        return result


@app.post("/campaigns")
async def create_campaign(name: str = Form(...), file: UploadFile = File(...),
                           authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        return {"error": "Arquivo excede o limite de 5 MB"}
    if not (file.filename or "").lower().endswith((".csv", ".txt", ".xlsx")):
        return {"error": "Envie arquivos CSV, TXT ou Excel (.xlsx)"}
    try:
        parsed, import_summary = clean_contacts(parse_contacts_file(content, file.filename or ""))
    except ValueError as exc:
        return {"error": str(exc)}
    if not parsed:
        return {"error": "Nenhum telefone válido com DDD foi encontrado", "importacao": import_summary}

    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute("INSERT INTO campaigns (name) VALUES (?)", (name,))
        campaign_id = cur.lastrowid

        contacts = [(campaign_id, nome, telefone) for nome, telefone in parsed]

        await db.executemany(
            "INSERT INTO contacts (campaign_id, name, phone) VALUES (?, ?, ?)",
            contacts
        )
        await db.commit()

    return {"id": campaign_id, "total_contacts": len(contacts), "importacao": import_summary}


@app.patch("/campaigns/{campaign_id}")
async def rename_campaign(campaign_id: int, data: dict, authorization: str | None = Header(None)):
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    name = (data.get("name") or "").strip()
    if not name:
        return {"error": "Nome obrigatório"}
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("UPDATE campaigns SET name = ? WHERE id = ?", (name, campaign_id))
        await db.commit()
    await broadcast({"event": "campaign_renamed", "campaign_id": campaign_id, "name": name})
    return {"id": campaign_id, "name": name}


@app.get("/campaigns/{campaign_id}/agentes")
async def get_campaign_agents_endpoint(campaign_id: int,
                                       authorization: str | None = Header(None)):
    """Escala dedicada da campanha; lista vazia significa escala geral."""
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    return {
        "campaign_id": campaign_id,
        "agent_ids": sorted(await get_campaign_agent_ids(campaign_id)),
    }


@app.post("/campaigns/{campaign_id}/agentes")
async def set_campaign_agents_endpoint(campaign_id: int, data: dict,
                                       authorization: str | None = Header(None)):
    """Define quais posições atendem esta campanha (substitui a escala).

    Lista vazia devolve a campanha para a escala geral — o comportamento
    padrão de quem nunca selecionou ninguém.
    """
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    agent_ids = data.get("agent_ids")
    if not isinstance(agent_ids, list):
        return {"error": "Envie agent_ids como lista"}
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute("SELECT id FROM campaigns WHERE id = ?", (campaign_id,)) as cur:
            if not await cur.fetchone():
                return {"error": "Campanha não encontrada"}
    try:
        selecionados = await set_campaign_agents(campaign_id, agent_ids)
    except ValidationError as exc:
        return {"error": str(exc)}
    except (TypeError, ValueError):
        return {"error": "agent_ids deve conter apenas números de posição"}
    await broadcast({
        "event": "campaign_agents_changed",
        "campaign_id": campaign_id,
        "agent_ids": sorted(selecionados),
    })
    return {"campaign_id": campaign_id, "agent_ids": sorted(selecionados)}


async def _start_campaign_row(campaign_id: int) -> bool:
    """Marca a campanha como rodando. False se ela não existe."""
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            "UPDATE campaigns SET "
            "status = 'running', "
            "started_at = COALESCE(started_at, CURRENT_TIMESTAMP), "
            "active_elapsed_seconds = CASE WHEN started_at IS NULL THEN 0 "
            "ELSE COALESCE(active_elapsed_seconds, 0) END, "
            "active_since = CURRENT_TIMESTAMP "
            "WHERE id = ?",
            (campaign_id,),
        )
        await db.commit()
        if cur.rowcount != 1:
            return False
    start_campaign(campaign_id, DB_PATH, broadcast)
    return True


async def _pause_campaign_row(campaign_id: int) -> None:
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE campaigns SET status = 'paused', "
            "active_elapsed_seconds = COALESCE(active_elapsed_seconds, 0) + "
            "CASE WHEN active_since IS NOT NULL THEN "
            "MAX(0, strftime('%s', 'now') - strftime('%s', active_since)) ELSE 0 END, "
            "active_since = NULL WHERE id = ?",
            (campaign_id,),
        )
        await db.commit()
    await stop_campaign(campaign_id)


async def _set_agent_pause_state(agent_id: int, paused: bool) -> None:
    """Espelha pausa/retomada entre a campanha dedicada e o atendente.

    Só mexe no agente quando o status atual é o esperado para a transição
    (livre->pausado ou pausado->livre); nunca toca em quem está em_chamada
    ou offline, para não repetir o bug já visto de despachar uma segunda
    ligação pro mesmo corretor.
    """
    agent = await get_agent(agent_id)
    if not agent:
        return
    current = agent.get("status")
    if paused:
        if current != "livre":
            return
        new_status = "pausado"
    else:
        if current != "pausado":
            return
        new_status = "livre"
    await set_agent_status(agent_id, new_status)
    if get_mode() == "multi":
        await pause_agent_queue(agent["extensao"], paused=paused)


@app.post("/campaigns/{campaign_id}/start")
async def start(campaign_id: int, authorization: str | None = Header(None)):
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    # A trava de início respeita a escala da campanha: com agentes dedicados,
    # a posição de outra equipe não serve para liberar esta campanha. Com
    # escala dedicada, aceita também o agente pausado — retomar a campanha
    # deve poder reativar o próprio atendente vinculado a ela.
    allowed_ids = await get_campaign_agent_ids(campaign_id)
    if not await has_online_available_agent(allowed_ids, include_paused=bool(allowed_ids)):
        if allowed_ids:
            return {"error": "Nenhum dos agentes selecionados para esta campanha está registrado no telefone. Abra a posição desses agentes e aguarde o status SIP \"Conectado\", ou remova a seleção para usar a escala geral."}
        return {"error": "Nenhuma posição de atendimento está registrada no telefone. Abra a posição do agente e aguarde o status SIP \"Conectado\" antes de iniciar a campanha."}
    if not await _start_campaign_row(campaign_id):
        return {"error": "Campanha não encontrada"}

    # Campanha com escala dedicada: retomar reativa o atendente vinculado,
    # espelhando no softphone dele o mesmo estado da campanha.
    for agent_id in allowed_ids:
        await _set_agent_pause_state(agent_id, False)
    return {"status": "running"}


@app.post("/campaigns/{campaign_id}/pause")
async def pause(campaign_id: int, authorization: str | None = Header(None)):
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    await _pause_campaign_row(campaign_id)

    # Espelha a pausa no softphone do(s) atendente(s) dedicado(s).
    for agent_id in await get_campaign_agent_ids(campaign_id):
        await _set_agent_pause_state(agent_id, True)
    return {"status": "paused"}


@app.post("/campaigns/{campaign_id}/stop")
async def stop(campaign_id: int, authorization: str | None = Header(None)):
    """Para temporariamente a campanha, preservando a fila para retomada.

    Mantemos esta rota por compatibilidade com o botão/API já existente:
    ``stop`` agora significa a ação operacional *Parar*. O encerramento
    definitivo é feito por ``/finish``.
    """
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    await _pause_campaign_row(campaign_id)

    for agent_id in await get_campaign_agent_ids(campaign_id):
        await _set_agent_pause_state(agent_id, True)
    await broadcast({"event": "campaign_paused", "campaign_id": campaign_id})
    return {"status": "paused"}


@app.post("/campaigns/{campaign_id}/finish")
async def finish(campaign_id: int, authorization: str | None = Header(None)):
    """Encerra definitivamente a campanha.

    A lista e os resultados são preservados para consulta/exportação, mas a
    campanha deixa de poder ser retomada diretamente.
    """
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE campaigns SET status = 'stopped', "
            "active_elapsed_seconds = COALESCE(active_elapsed_seconds, 0) + "
            "CASE WHEN active_since IS NOT NULL THEN "
            "MAX(0, strftime('%s', 'now') - strftime('%s', active_since)) ELSE 0 END, "
            "active_since = NULL WHERE id = ?",
            (campaign_id,),
        )
        await db.commit()

    await stop_campaign(campaign_id)
    await broadcast({"event": "campaign_finished", "campaign_id": campaign_id})
    return {"status": "stopped"}


@app.get("/campaigns/{campaign_id}/contacts")
async def get_contacts(campaign_id: int, authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM contacts WHERE campaign_id = ? ORDER BY id",
            (campaign_id,)
        ) as cur:
            rows = await cur.fetchall()
        return [dict(r) for r in rows]


@app.get("/campaigns/{campaign_id}/metricas")
async def get_campaign_metricas(campaign_id: int, authorization: str | None = Header(None)):
    """Discadas/atendidas/não atendidas/sem agente/descartadas — só pra
    quem roda campanha (superadmin ou gerente), corretor não vê isso."""
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    return await calls.get_metricas_campanha(campaign_id)


@app.get("/admin/bridge-cleanup")
async def bridge_cleanup_report(authorization: str | None = Header(None)):
    """Relatório somente leitura do job; exclusivo do superadmin."""
    if not await auth.require_admin(authorization):
        return {"error": "Não autorizado"}
    return await bridge_cleanup.get_bridge_cleanup_report()


@app.get("/campaigns/{campaign_id}/nao-atendidos")
async def get_nao_atendidos(campaign_id: int, authorization: str | None = Header(None)):
    """Lista separada de quem não atendeu, pra reciclar/ligar em outro horário."""
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM contacts WHERE campaign_id = ? AND status = 'no_answer' ORDER BY id",
            (campaign_id,)
        ) as cur:
            return [dict(r) for r in await cur.fetchall()]


@app.get("/campaigns/{campaign_id}/descartados")
async def get_descartados(campaign_id: int, authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT * FROM contacts WHERE campaign_id = ? AND status = 'descartado' ORDER BY id",
            (campaign_id,)
        ) as cur:
            return [dict(r) for r in await cur.fetchall()]


@app.post("/campaigns/{campaign_id}/nao-atendidos/nova-lista")
async def criar_lista_nao_atendidos(campaign_id: int, data: dict, authorization: str | None = Header(None)):
    """Cria uma campanha nova só com quem não atendeu — pra ligar em outro turno."""
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    nome = (data.get("name") or "").strip()
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(
            "SELECT name, phone FROM contacts WHERE campaign_id = ? AND status = 'no_answer'",
            (campaign_id,)
        ) as cur:
            rows = await cur.fetchall()
        if not rows:
            return {"error": "Nenhum contato não atendido nessa campanha"}
        if not nome:
            async with db.execute("SELECT name FROM campaigns WHERE id = ?", (campaign_id,)) as cur:
                orig = await cur.fetchone()
            nome = f"{orig['name'] if orig else 'Campanha'} — retorno"
        cur = await db.execute("INSERT INTO campaigns (name) VALUES (?)", (nome,))
        new_id = cur.lastrowid
        await db.executemany(
            "INSERT INTO contacts (campaign_id, name, phone) VALUES (?, ?, ?)",
            [(new_id, r["name"], r["phone"]) for r in rows]
        )
        await db.commit()
    return {"id": new_id, "name": nome, "total_contacts": len(rows)}


@app.post("/campaigns/{campaign_id}/contacts/{contact_id}/descartar")
async def descartar_contact(campaign_id: int, contact_id: int, authorization: str | None = Header(None)):
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE contacts SET status = 'descartado' WHERE id = ? AND campaign_id = ?",
            (contact_id, campaign_id)
        )
        await db.commit()
    return {"ok": True}


@app.post("/campaigns/{campaign_id}/contacts/{contact_id}/reciclar")
async def reciclar_contact(campaign_id: int, contact_id: int, authorization: str | None = Header(None)):
    """Volta um contato pra fila (status pending) — respeita limite de tentativas.
    Ação manual do admin ignora cooldown (force immediate)."""
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    return await recycle.reciclar_contato(campaign_id, contact_id, ignore_cooldown=True)


@app.post("/campaigns/{campaign_id}/reciclar")
async def reciclar_campanha_endpoint(campaign_id: int, data: dict | None = None,
                                      authorization: str | None = Header(None)):
    """Recicla em lote contatos elegíveis (não atendidos, sem agente, erro, AMD máquina).

    Body opcional: { "statuses": ["no_answer", ...], "ignore_cooldown": true }
    Por padrão ignora cooldown (operador pediu retorno agora) e respeita
    RECYCLE_MAX_TENTATIVAS.
    """
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    data = data or {}
    statuses = data.get("statuses")
    ignore_cooldown = bool(data.get("ignore_cooldown", True))
    result = await recycle.reciclar_campanha(
        campaign_id,
        statuses=statuses,
        ignore_cooldown=ignore_cooldown,
        force_immediate=True,
    )
    if result.get("ok"):
        await broadcast({
            "event": "campaign_recycled",
            "campaign_id": campaign_id,
            "reciclados": result.get("reciclados", 0),
        })
    return result


@app.get("/campaigns/{campaign_id}/export")
async def export_campaign_csv(campaign_id: int, authorization: str | None = Header(None)):
    """Exporta relatório CSV da campanha (contatos + tentativas + último resultado)."""
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}

    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT name FROM campaigns WHERE id = ?", (campaign_id,)) as cur:
            camp = await cur.fetchone()
        if not camp:
            return {"error": "Campanha não encontrada"}
        async with db.execute(
            """SELECT c.id, c.name, c.phone, c.status, c.result, c.tentativas,
                      c.called_at, c.proxima_tentativa,
                      (SELECT COUNT(*) FROM chamadas ch WHERE ch.contato_id = c.id) AS total_chamadas,
                      (SELECT ch.resultado FROM chamadas ch WHERE ch.contato_id = c.id
                       ORDER BY ch.id DESC LIMIT 1) AS ultimo_resultado_chamada,
                      (SELECT ch.status_amd FROM chamadas ch WHERE ch.contato_id = c.id
                       ORDER BY ch.id DESC LIMIT 1) AS ultimo_amd,
                      (SELECT ch.causa_erro FROM chamadas ch WHERE ch.contato_id = c.id
                       ORDER BY ch.id DESC LIMIT 1) AS ultima_causa_erro
               FROM contacts c
               WHERE c.campaign_id = ?
               ORDER BY c.id""",
            (campaign_id,),
        ) as cur:
            rows = await cur.fetchall()

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow([
        "id", "nome", "telefone", "status", "resultado", "tentativas",
        "ultima_tentativa", "proxima_tentativa", "total_chamadas",
        "ultimo_resultado_chamada", "ultimo_amd", "ultima_causa_erro",
    ])
    for r in rows:
        writer.writerow([
            r["id"], r["name"] or "", r["phone"] or "", r["status"] or "",
            r["result"] or "", r["tentativas"] or 0, r["called_at"] or "",
            r["proxima_tentativa"] or "", r["total_chamadas"] or 0,
            r["ultimo_resultado_chamada"] or "", r["ultimo_amd"] or "",
            r["ultima_causa_erro"] or "",
        ])
    buffer.seek(0)
    safe_name = "".join(ch if ch.isalnum() or ch in "-_" else "_" for ch in (camp["name"] or "campanha"))[:40]
    filename = f"campanha_{campaign_id}_{safe_name}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/reports/calls")
async def calls_report(start: str, end: str, campaign_id: int | None = None,
                       agent_id: int | None = None, authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return Response(content=json.dumps({"error": "Não autorizado"}), media_type="application/json", status_code=401)
    try:
        return await call_reports.get_call_report(DB_PATH, start, end, campaign_id, agent_id)
    except ValueError as exc:
        return Response(content=json.dumps({"error": str(exc)}), media_type="application/json", status_code=400)


@app.get("/reports/calls/export")
async def calls_report_export(start: str, end: str, campaign_id: int | None = None,
                              agent_id: int | None = None, authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return Response(content=json.dumps({"error": "Não autorizado"}), media_type="application/json", status_code=401)
    try:
        content = await call_reports.export_call_report_txt(DB_PATH, start, end, campaign_id, agent_id)
    except ValueError as exc:
        return Response(content=json.dumps({"error": str(exc)}), media_type="application/json", status_code=400)
    return StreamingResponse(
        iter([content]), media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="relatorio_ligacoes.txt"'},
    )


@app.get("/reports/calls/filters")
async def calls_report_filters(authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return Response(content=json.dumps({"error": "Não autorizado"}), media_type="application/json", status_code=401)
    return await call_reports.get_call_report_filters(DB_PATH)


@app.get("/agentes/me/relatorio/export")
async def attendant_own_report_export(
    start: str,
    end: str,
    campaign_id: int | None = None,
    authorization: str | None = Header(None),
):
    """TXT do próprio atendente; nunca aceita agent_id escolhido pelo cliente."""
    agent_id = await auth.require_agente(authorization)
    if not agent_id:
        return Response(content=json.dumps({"error": "Não autorizado"}), media_type="application/json", status_code=401)
    if campaign_id is not None:
        async with aiosqlite.connect(DB_PATH) as db:
            row = await (await db.execute(
                "SELECT 1 FROM campaigns c WHERE c.id = ? AND ("
                "EXISTS (SELECT 1 FROM campaign_agents ca WHERE ca.campaign_id=c.id AND ca.agent_id=?) "
                "OR NOT EXISTS (SELECT 1 FROM campaign_agents ca WHERE ca.campaign_id=c.id))",
                (campaign_id, agent_id),
            )).fetchone()
        if not row:
            return Response(content=json.dumps({"error": "Campanha não disponível para este atendente"}), media_type="application/json", status_code=403)
    try:
        content = await call_reports.export_call_report_txt(
            DB_PATH, start, end, campaign_id, agent_id
        )
    except ValueError as exc:
        return Response(content=json.dumps({"error": str(exc)}), media_type="application/json", status_code=400)
    return StreamingResponse(
        iter([content]), media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="meu_relatorio_ligacoes.txt"'},
    )


@app.post("/campaigns/{campaign_id}/contacts")
async def add_contact(campaign_id: int, data: dict, authorization: str | None = Header(None)):
    """Adiciona um contato manualmente à campanha."""
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    nome     = (data.get("name") or "").strip()
    telefone = normalize_phone(data.get("phone") or "")
    if not telefone:
        return {"error": "Telefone inválido"}
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            "INSERT INTO contacts (campaign_id, name, phone) VALUES (?, ?, ?)",
            (campaign_id, nome, telefone)
        )
        await db.commit()
        return {"id": cur.lastrowid, "name": nome, "phone": telefone}


@app.delete("/campaigns/{campaign_id}")
async def delete_campaign(campaign_id: int, authorization: str | None = Header(None)):
    """Exclui campanha e todos seus contatos."""
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    await stop_campaign(campaign_id)
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM chamadas WHERE campanha_id = ?", (campaign_id,))
        await db.execute("DELETE FROM contacts WHERE campaign_id = ?", (campaign_id,))
        await db.execute("DELETE FROM campaign_agents WHERE campaign_id = ?", (campaign_id,))
        await db.execute("DELETE FROM campaigns WHERE id = ?", (campaign_id,))
        await db.commit()
    return {"deleted": campaign_id}


@app.delete("/campaigns")
async def delete_all_campaigns(authorization: str | None = Header(None)):
    """Exclui todas as campanhas e contatos."""
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    if not await auth.require_admin(authorization):
        async with aiosqlite.connect(DB_PATH) as db:
            async with db.execute(
                "SELECT COUNT(*) FROM campaigns WHERE locked = 1"
            ) as cur:
                (locked_count,) = await cur.fetchone()
        if locked_count:
            return {"error": "Existem campanhas bloqueadas pelo superadmin; não é possível excluir todas."}
    for cid in list(running_campaigns.keys()):
        await stop_campaign(cid)
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM chamadas")
        await db.execute("DELETE FROM contacts")
        await db.execute("DELETE FROM campaign_agents")
        await db.execute("DELETE FROM campaigns")
        await db.commit()
    return {"deleted": "all"}


@app.delete("/campaigns/{campaign_id}/contacts")
async def clear_contacts(campaign_id: int, authorization: str | None = Header(None)):
    """Limpa todos os contatos de uma campanha (mantém a campanha)."""
    error = await _authorize_campaign_write(campaign_id, authorization)
    if error:
        return {"error": error}
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM chamadas WHERE campanha_id = ?", (campaign_id,))
        await db.execute("DELETE FROM contacts WHERE campaign_id = ?", (campaign_id,))
        await db.commit()
    return {"cleared": campaign_id}


# ─── WhatsApp ────────────────────────────────────────────────────────────────

@app.get("/whatsapp/contacts")
async def get_whatsapp_contacts(authorization: str | None = Header(None)):
    actor = await _authenticated_actor(authorization)
    if not actor:
        return {"error": "Não autorizado"}
    is_manager, agent_id = actor
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        query = "SELECT * FROM whatsapp_contacts ORDER BY sent_at DESC"
        params = ()
        if not is_manager:
            query = "SELECT * FROM whatsapp_contacts WHERE owner_agent_id = ? ORDER BY sent_at DESC"
            params = (agent_id,)
        async with db.execute(query, params) as cur:
            return [dict(r) for r in await cur.fetchall()]

@app.post("/whatsapp/contacts")
async def add_whatsapp_contact(data: dict, authorization: str | None = Header(None)):
    actor = await _authenticated_actor(authorization)
    if not actor:
        return {"error": "Não autorizado"}
    _, agent_id = actor
    name     = (data.get("name") or "").strip()
    raw_phone = "".join(ch for ch in str(data.get("phone") or "") if ch.isdigit())
    if raw_phone.startswith("55") and len(raw_phone) == 13:
        raw_phone = raw_phone[2:]
    # WhatsApp: somente celular nacional (DDD + 9 dígitos).
    phone    = normalize_phone(raw_phone) if len(raw_phone) == 11 and raw_phone[2] == "9" else None
    template = (data.get("template_used") or "").strip()
    note     = (data.get("note") or "").strip()
    if not name:
        return {"error": "Informe o nome do contato"}
    if not phone:
        return {"error": "Telefone inválido"}
    status = (data.get("status") or "pending").strip()
    if status not in {"pending", "sent"}:
        status = "pending"
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            "INSERT INTO whatsapp_contacts (name, phone, template_used, note, status, sent_at, owner_agent_id) "
            "VALUES (?,?,?,?,?,CASE WHEN ? = 'sent' THEN CURRENT_TIMESTAMP ELSE NULL END,?)",
            (name, phone, template, note, status, status, agent_id)
        )
        await db.commit()
        return {"id": cur.lastrowid, "name": name, "phone": phone, "status": status, "template_used": template}

@app.patch("/whatsapp/contacts/{contact_id}")
async def edit_whatsapp_contact(contact_id: int, data: dict, authorization: str | None = Header(None)):
    actor = await _authenticated_actor(authorization)
    if not actor:
        return {"error": "Não autorizado"}
    is_manager, agent_id = actor
    raw_phone = "".join(ch for ch in str(data.get("phone") or "") if ch.isdigit())
    if raw_phone.startswith("55") and len(raw_phone) == 13:
        raw_phone = raw_phone[2:]
    phone = normalize_phone(raw_phone) if len(raw_phone) == 11 and raw_phone[2] == "9" else None
    if not phone:
        return {"error": "Informe um celular válido com DDD e 9 dígitos"}
    name = (data.get("name") or "").strip()
    template = (data.get("template_used") or "").strip()
    note = (data.get("note") or "").strip()
    if not name:
        return {"error": "Informe o nome do contato"}
    status = (data.get("status") or "pending").strip()
    if status not in {"pending", "sent"}:
        status = "pending"
    async with aiosqlite.connect(DB_PATH) as db:
        where = "id = ?" if is_manager else "id = ? AND owner_agent_id = ?"
        params = (contact_id,) if is_manager else (contact_id, agent_id)
        cur = await db.execute(
            f"UPDATE whatsapp_contacts SET name=?, phone=?, template_used=?, note=?, status=?, "
            f"sent_at=CASE WHEN ?='sent' THEN COALESCE(sent_at, CURRENT_TIMESTAMP) ELSE NULL END WHERE {where}",
            (name, phone, template, note, status, status, *params)
        )
        await db.commit()
        if cur.rowcount != 1:
            return {"error": "Contato não encontrado"}
    return {"id": contact_id, "name": name, "phone": phone, "status": status, "template_used": template}

@app.delete("/whatsapp/contacts/{contact_id}")
async def delete_whatsapp_contact(contact_id: int, authorization: str | None = Header(None)):
    actor = await _authenticated_actor(authorization)
    if not actor:
        return {"error": "Não autorizado"}
    is_manager, agent_id = actor
    async with aiosqlite.connect(DB_PATH) as db:
        if is_manager:
            await db.execute("DELETE FROM whatsapp_contacts WHERE id = ?", (contact_id,))
        else:
            await db.execute("DELETE FROM whatsapp_contacts WHERE id = ? AND owner_agent_id = ?", (contact_id, agent_id))
        await db.commit()
    return {"deleted": contact_id}

@app.get("/whatsapp/templates")
async def get_templates(authorization: str | None = Header(None)):
    if not await _authenticated_actor(authorization):
        return {"error": "Não autorizado"}
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM whatsapp_templates ORDER BY id") as cur:
            return [dict(r) for r in await cur.fetchall()]

@app.post("/whatsapp/templates")
async def add_template(data: dict, authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    title   = (data.get("title") or "").strip()
    message = (data.get("message") or "").strip()
    if not title or not message:
        return {"error": "Título e mensagem obrigatórios"}
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            "INSERT INTO whatsapp_templates (title, message) VALUES (?,?)", (title, message)
        )
        await db.commit()
        return {"id": cur.lastrowid, "title": title, "message": message}

@app.delete("/whatsapp/templates/{template_id}")
async def delete_template(template_id: int, authorization: str | None = Header(None)):
    if not await auth.require_gerente_ou_admin(authorization):
        return {"error": "Não autorizado"}
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM whatsapp_templates WHERE id = ?", (template_id,))
        await db.commit()
    return {"deleted": template_id}


# ─── Webhook ARI ──────────────────────────────────────────────────────────────

@app.post("/ari/webhook")
async def ari_webhook(data: dict, x_ari_webhook_secret: str | None = Header(None)):
    expected = os.getenv("ARI_WEBHOOK_SECRET")
    if not expected or not secrets.compare_digest(x_ari_webhook_secret or "", expected):
        return {"error": "Não autorizado"}
    event_type = data.get("type")
    channel    = data.get("channel", {})
    variables  = channel.get("channelvars", {})
    contact_id = variables.get("CONTACT_ID")

    if not contact_id:
        return {"ok": True}

    contact_id = int(contact_id)

    async with aiosqlite.connect(DB_PATH) as db:
        if event_type == "ChannelDestroyed":
            # "cause"/"cause_txt" vêm no nível raiz do evento ARI, não dentro
            # de "channel" — channel.get("hangupcause") sempre voltava vazio.
            cause = data.get("cause", 0)
            cause_txt = data.get("cause_txt", "")
            causa_erro = f"{cause} {cause_txt}".strip()
            cancel_call_timeout(channel.get("id", ""))
            db.row_factory = aiosqlite.Row
            async with db.execute(
                "SELECT campaign_id, status, tentativas FROM contacts WHERE id = ?",
                (contact_id,),
            ) as cur:
                contact = await cur.fetchone()
            # Só a perna ainda em discagem pode ser finalizada aqui. Chamadas
            # já entregues ao router são encerradas pelo próprio router.
            if not contact or contact["status"] != "calling":
                return {"ok": True}

            # O encerramento sem atendimento conclui esta passagem da lista.
            # Somente a ação manual de reciclagem pode recolocar o contato em
            # pending para uma nova tentativa.
            status = "no_answer"
            await db.execute(
                "UPDATE contacts SET status = ?, result = ?, proxima_tentativa = NULL "
                "WHERE id = ? AND status = 'calling'",
                (status, str(cause), contact_id),
            )
            await db.commit()
            await calls.finalizar_chamada(
                contact_id, resultado="nao_atendeu", causa_erro=causa_erro
            )
            notify_campaign_activity(contact["campaign_id"])
            await broadcast({"event": "call_ended", "contact_id": contact_id, "result": status})

    return {"ok": True}


# ─── Configurações ───────────────────────────────────────────────────────────

SETTINGS_KEYS = ["SIP_HOST", "SIP_USER", "SIP_PASS", "CALLER_ID",
                  "SIP_DIAL_FORMAT", "SIP_LOCAL_DDD",
                  "DIAL_INTERVAL_MIN", "DIAL_INTERVAL_MAX", "DIAL_TIMEOUT",
                  "AGENT_RING_TIMEOUT", "SIP_TRUNK_CHANNELS",
                  "RECYCLE_MAX_TENTATIVAS", "RECYCLE_COOLDOWN_HOURS"]

PJSIP_TEMPLATE = """\
;==============================
; TRANSPORTE
;==============================
[transport-udp]
type = transport
protocol = udp
bind = 0.0.0.0
local_net = 172.16.0.0/12
external_signaling_address = {asterisk_public_ip}
external_signaling_port = 5060
external_media_address = {asterisk_public_ip}

[transport-tcp]
type = transport
protocol = tcp
bind = 0.0.0.0

[transport-wss]
type = transport
protocol = wss
bind = 0.0.0.0
local_net = 172.16.0.0/12
external_media_address = {asterisk_public_ip}

;==============================
; SIP TRUNK
;==============================
[trunk_provider]
type = registration
transport = transport-udp
outbound_auth = trunk_provider_auth
server_uri = sip:{sip_host}
client_uri = sip:{sip_user}@{sip_host}
contact_user = {sip_user}
retry_interval = 60
expiration = 120

[trunk_provider_auth]
type = auth
auth_type = userpass
username = {sip_user}
password = {sip_pass}

[trunk_provider_aor]
type = aor
contact = sip:{sip_host}

[trunk_provider_endpoint]
type = endpoint
transport = transport-udp
context = from-trunk
disallow = all
allow = ulaw
allow = alaw
outbound_auth = trunk_provider_auth
aors = trunk_provider_aor
from_user = {sip_user}
from_domain = {sip_domain}
callerid = {caller_id}
send_pai = no
direct_media = no
; A operadora manda reINVITE no meio da ligação com um IP privado na SDP
; (rede interna dela). Sem rtp_symmetric, o Asterisk confia nesse endereço
; cegamente e manda RTP pra um IP inalcançável — chamada muda dos dois lados
; mesmo com o WebRTC do corretor funcionando. Com isto, ele aprende o
; endereço real a partir do primeiro pacote RTP recebido de fato.
rtp_symmetric = yes

[trunk_provider_identify]
type = identify
endpoint = trunk_provider_endpoint
match = 170.254.26.142

;==============================
; TEMPLATE AGENTE
;==============================
[agente-template](!)
type = endpoint
context = agents
disallow = all
allow = ulaw
allow = opus
transport = transport-wss
direct_media = no
rewrite_contact = yes
rtp_symmetric = yes
from_domain = {sip_agent_domain}
media_address = {asterisk_public_ip}
webrtc = yes
dtls_cert_file = /etc/asterisk/certs/dtls-cert.pem
dtls_private_key = /etc/asterisk/certs/dtls-key.pem
dtls_verify = no
dtls_setup = actpass

;==============================
; AGENTES (corretores) — gerado dinamicamente pelo backend
; Não edite manualmente: pjsip_agents.conf é reescrito por
; backend/agents.py a cada criação/edição/remoção de corretor.
;==============================
#include pjsip_agents.conf
"""


async def _write_pjsip(settings: dict):
    pjsip_path = pathlib.Path("/app/asterisk_conf/pjsip.conf")
    if not pjsip_path.parent.exists():
        return False
    content = PJSIP_TEMPLATE.format(
        asterisk_public_ip=os.getenv("ASTERISK_PUBLIC_IP", "185.194.219.231"),
        sip_agent_domain=os.getenv("SIP_AGENT_DOMAIN", "oferta.imobos.win"),
        sip_host=settings.get("SIP_HOST", ""),
        sip_domain=settings.get("SIP_HOST", "").split(":", 1)[0],
        sip_user=settings.get("SIP_USER", ""),
        sip_pass=settings.get("SIP_PASS", ""),
        caller_id=settings.get("CALLER_ID", ""),
    )
    if pjsip_path.exists() and pjsip_path.read_text(encoding="utf-8") == content:
        return False
    # O arquivo é bind-mounted individualmente no container do Asterisk.
    # Substituir o inode com Path.replace() deixaria o container preso ao
    # arquivo antigo; escrevemos no inode montado e só então recarregamos.
    pjsip_path.write_text(content, encoding="utf-8")
    return True


async def _reload_asterisk():
    # O endpoint ARI de módulos apenas carrega o módulo: ele não relê o
    # pjsip.conf alterado. O comando AMI executa o "pjsip reload" real.
    from agents import reload_pjsip_module
    await reload_pjsip_module()


@app.get("/settings")
async def get_settings(authorization: str | None = Header(None)):
    if not await auth.require_admin(authorization):
        return {"error": "Não autorizado"}
    stored = await get_all_settings()
    defaults = {
        "SIP_HOST":          "",
        "SIP_USER":          "",
        "SIP_PASS":          "",
        "CALLER_ID":         "",
        "SIP_DIAL_FORMAT":  os.getenv("SIP_DIAL_FORMAT", "original"),
        "SIP_LOCAL_DDD":    os.getenv("SIP_LOCAL_DDD", ""),
        "DIAL_INTERVAL_MIN": os.getenv("DIAL_INTERVAL_MIN", "45"),
        "DIAL_INTERVAL_MAX": os.getenv("DIAL_INTERVAL_MAX", "120"),
        "DIAL_TIMEOUT":      os.getenv("DIAL_TIMEOUT", "30"),
        "AGENT_RING_TIMEOUT": os.getenv("AGENT_RING_TIMEOUT", "20"),
        "SIP_TRUNK_CHANNELS": os.getenv("SIP_TRUNK_CHANNELS", ""),
        "RECYCLE_MAX_TENTATIVAS": os.getenv("RECYCLE_MAX_TENTATIVAS", "3"),
        "RECYCLE_COOLDOWN_HOURS": os.getenv("RECYCLE_COOLDOWN_HOURS", "2"),
    }
    for k, v in defaults.items():
        if k not in stored:
            stored[k] = v
    # Segredos nunca saem do backend. O campo vazio também sinaliza ao
    # frontend que uma nova senha só deve ser enviada quando for digitada.
    stored["SIP_PASS"] = ""
    return {k: stored.get(k, "") for k in SETTINGS_KEYS}


@app.post("/settings")
async def save_settings(data: dict, authorization: str | None = Header(None)):
    if not await auth.require_admin(authorization):
        return {"error": "Não autorizado"}
    filtered = {k: v for k, v in data.items() if k in SETTINGS_KEYS}
    # O GET /settings nunca devolve a senha SIP. Portanto, o formulário envia
    # o campo vazio quando o administrador altera qualquer outra configuração.
    # Ausência, vazio ou apenas espaços significa "preservar a senha atual";
    # somente um novo valor explícito deve substituir o segredo armazenado.
    if not str(filtered.get("SIP_PASS", "")).strip():
        filtered.pop("SIP_PASS", None)
    if any("\n" in str(value) or "\r" in str(value) for value in filtered.values()):
        return {"error": "Configurações não podem conter quebras de linha"}
    try:
        if ("SIP_DIAL_FORMAT" in filtered
                and filtered["SIP_DIAL_FORMAT"] not in ("original", "meudid_br", "ddd_br")):
            return {"error": "Formato de discagem SIP inválido"}
        effective_format = filtered.get("SIP_DIAL_FORMAT")
        if effective_format is None:
            effective_format = (await get_all_settings()).get("SIP_DIAL_FORMAT", "original")
        if effective_format == "meudid_br":
            local_ddd = str(filtered.get("SIP_LOCAL_DDD", (await get_all_settings()).get("SIP_LOCAL_DDD", "")))
            if not local_ddd.isdigit() or len(local_ddd) != 2:
                return {"error": "DDD local deve ter 2 dígitos para a meuDID"}
        for key in ("DIAL_INTERVAL_MIN", "DIAL_INTERVAL_MAX", "DIAL_TIMEOUT",
                    "AGENT_RING_TIMEOUT", "SIP_TRUNK_CHANNELS",
                    "SIP_LOCAL_DDD",
                    "RECYCLE_MAX_TENTATIVAS", "RECYCLE_COOLDOWN_HOURS"):
            if key in filtered and int(filtered[key]) < 0:
                return {"error": f"{key} deve ser um número não negativo"}
        for key in ("DIAL_INTERVAL_MIN", "DIAL_INTERVAL_MAX", "DIAL_TIMEOUT",
                    "AGENT_RING_TIMEOUT"):
            if key in filtered and int(filtered[key]) < 5:
                return {"error": f"{key} deve ser de pelo menos 5 segundos"}
        if ("DIAL_INTERVAL_MIN" in filtered and "DIAL_INTERVAL_MAX" in filtered
                and int(filtered["DIAL_INTERVAL_MIN"]) > int(filtered["DIAL_INTERVAL_MAX"])):
            return {"error": "Intervalo mínimo não pode ser maior que o máximo"}
        if "RECYCLE_MAX_TENTATIVAS" in filtered:
            n = int(filtered["RECYCLE_MAX_TENTATIVAS"])
            if n < 1 or n > 20:
                return {"error": "RECYCLE_MAX_TENTATIVAS deve estar entre 1 e 20"}
        if "RECYCLE_COOLDOWN_HOURS" in filtered:
            n = int(filtered["RECYCLE_COOLDOWN_HOURS"])
            if n > 168:
                return {"error": "RECYCLE_COOLDOWN_HOURS máximo é 168 (7 dias)"}
    except (TypeError, ValueError):
        return {"error": "Valores numéricos inválidos"}
    await upsert_settings(filtered)
    reloaded = False
    try:
        # A API aceita alterações parciais (por exemplo, só o intervalo de
        # discagem). Nunca use apenas `filtered` para regravar o trunk: isso
        # apagaria host/usuário/senha da configuração efetiva do PJSIP.
        current = await get_all_settings()
        pjsip_settings = {
            key: current.get(key, "")
            for key in ("SIP_HOST", "SIP_USER", "SIP_PASS", "CALLER_ID")
        }
        if all(pjsip_settings[key] for key in ("SIP_HOST", "SIP_USER", "SIP_PASS")):
            if await _write_pjsip(pjsip_settings):
                await _reload_asterisk()
                reloaded = True
    except Exception:
        pass
    # Se o novo limite de canais do trunk ficou menor que o slider de
    # corretores ativos, reclampa automaticamente (nunca deixa o app
    # tentar usar mais corretores do que o trunk suporta).
    if "SIP_TRUNK_CHANNELS" in filtered:
        atual = await get_agentes_ativos_count()
        novo = await set_agentes_ativos_count(atual)
        if novo != atual:
            await broadcast({"event": "agentes_ativos_changed", "agentes_ativos": novo})
    return {"ok": True, "reloaded": reloaded}


# ─── Frontend estático ────────────────────────────────────────────────────────

# Caminho do frontend: funciona no Docker (/app/frontend) e localmente (../frontend)
_FRONTEND_DIR = pathlib.Path("/app/frontend")
if not _FRONTEND_DIR.exists():
    _FRONTEND_DIR = pathlib.Path(__file__).parent.parent / "frontend"


@app.middleware("http")
async def no_cache_frontend(request, call_next):
    """App muda com frequência (deploys seguidos) — sem isso, o Cloudflare
    guarda app.js/agent.js/index.html em cache por horas (viu-se na prática:
    max-age=14400) e o usuário fica preso numa versão velha do frontend
    depois de cada deploy, com sintomas confusos tipo 'botão não funciona'.
    no-cache força revalidação (via ETag) a cada request, sem impedir o
    Cloudflare de continuar cacheando as respostas normais da API."""
    response = await call_next(request)
    path = request.url.path
    if path in ("/", "/atendimento") or path.endswith((".js", ".html", ".css", ".svg", ".ico")):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), geolocation=(), payment=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline'; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "connect-src 'self' wss:; "
        "img-src 'self' data:; "
        "font-src 'self' data: https://fonts.gstatic.com; "
        "object-src 'none'; "
        "frame-ancestors 'none'; "
        "base-uri 'self'; "
        "form-action 'self'"
    )
    scheme = request.headers.get("x-forwarded-proto", request.url.scheme)
    if scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


@app.get("/atendimento")
async def atendimento_page():
    from fastapi.responses import FileResponse
    return FileResponse(str(_FRONTEND_DIR / "atendimento.html"))


app.mount("/", StaticFiles(directory=str(_FRONTEND_DIR), html=True), name="frontend")
