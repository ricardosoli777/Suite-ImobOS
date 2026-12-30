"""
Roteamento dinâmico lead ↔ corretor via ARI Stasis.

Quando o AMD detecta humano, extensions.conf entrega o canal do lead
pro app Stasis "ofertaativa-router" (ver [dialer] em asterisk/extensions.conf).
Este módulo escuta os eventos ARI desse app via WebSocket, escolhe um
corretor livre (agents.get_available_agent), origina a perna dele e faz
o bridge. Se ninguém atender dentro do timeout, tenta o próximo livre;
se não sobrar corretor, desliga o lead.
"""

import asyncio
import json
import os
from datetime import datetime, timezone

import aiohttp

from models import read_env_or_file

ASTERISK_HOST     = os.getenv("ASTERISK_HOST", "asterisk")
ARI_USER          = os.getenv("ASTERISK_ARI_USER", "")
ARI_PASS          = read_env_or_file("ASTERISK_ARI_PASS", "")
ARI_BASE          = f"http://{ASTERISK_HOST}:8088/ari"
ARI_WS            = f"ws://{ASTERISK_HOST}:8088/ari/events?app=ofertaativa-router&api_key={ARI_USER}:{ARI_PASS}&subscribeAll=true"
AGENT_RING_TIMEOUT = int(os.getenv("AGENT_RING_TIMEOUT", "20"))
ARI_RECONNECT_DELAY = max(1, int(os.getenv("ARI_RECONNECT_DELAY", "5")))
ARI_WS_HEARTBEAT = max(5, int(os.getenv("ARI_WS_HEARTBEAT", "20")))

# channel_id do lead -> {"contact_id", "campaign_id", "agent_id", "agent_channel_id", "bridge_id"}
_active_calls: dict = {}
# agent_id -> identidade do lead destinado àquele canal de atendimento.
# O Caller-ID SIP permanece estritamente numérico por compatibilidade com o
# parser do SIP.js; o frontend busca o nome por uma rota autenticada.
_agent_call_identity: dict[int, dict] = {}


def _router_log(message: str):
    """Log de diagnóstico da ponte, sem expor senha ou SDP."""
    print(f"[router {datetime.now(timezone.utc).isoformat()}] {message}", flush=True)


async def _get_agent_ring_timeout() -> int:
    from models import get_all_settings
    try:
        return max(5, min(90, int((await get_all_settings()).get("AGENT_RING_TIMEOUT", AGENT_RING_TIMEOUT))))
    except (TypeError, ValueError):
        return AGENT_RING_TIMEOUT


def _safe_caller_id_name(value: str | None) -> str:
    """Evita que um nome importado quebre o formato do Caller-ID SIP."""
    return "".join(ch for ch in (value or "") if ch.isprintable() and ch not in '"<>').strip()[:80]


async def _get_contact_identity(contact_id: int) -> tuple[str, str]:
    """Dados que serão exibidos exclusivamente no INVITE do corretor escolhido."""
    from models import DB_PATH
    import aiosqlite
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT name, phone FROM contacts WHERE id = ?", (contact_id,)
        ) as cur:
            row = await cur.fetchone()
    if not row:
        return "Lead", ""
    name = _safe_caller_id_name(row[0]) or "Lead"
    number = "".join(filter(str.isdigit, row[1] or ""))[:15]
    return name, number


def get_agent_call_identity(agent_id: int) -> dict | None:
    identity = _agent_call_identity.get(agent_id)
    return dict(identity) if identity else None


def _clear_agent_call_identity(agent_id: int, contact_id: int):
    current = _agent_call_identity.get(agent_id)
    if current and current.get("contact_id") == contact_id:
        _agent_call_identity.pop(agent_id, None)


def _auth():
    return aiohttp.BasicAuth(ARI_USER, ARI_PASS)


async def _ari_post(session, path, **params):
    async with session.post(f"{ARI_BASE}{path}", params=params, auth=_auth()) as resp:
        if resp.status >= 300:
            body = await resp.text()
            _router_log(f"ARI POST falhou path={path} status={resp.status} resposta={body[:300]}")
            raise RuntimeError(f"ARI POST {path} -> {resp.status}: {body}")
        data = await resp.json() if resp.content_length else {}
        _router_log(f"ARI POST ok path={path} status={resp.status} channel={data.get('id', '-') if isinstance(data, dict) else '-'}")
        return data


async def _ari_delete(session, path, **params):
    async with session.delete(f"{ARI_BASE}{path}", params=params, auth=_auth()):
        pass


async def _ari_channel_exists(session, channel_id: str) -> bool:
    """Confirma que o canal ainda existe antes de reutilizá-lo numa tentativa."""
    async with session.get(
        f"{ARI_BASE}/channels/{channel_id}",
        auth=_auth(),
    ) as resp:
        if resp.status == 404:
            return False
        if resp.status >= 300:
            body = await resp.text()
            raise RuntimeError(f"ARI GET channel -> {resp.status}: {body[:300]}")
        return True


async def _cleanup_bridge_attempt(
    session, agent_channel_id: str | None = None, bridge_id: str | None = None,
):
    """Remove os recursos temporários sem afetar outras chamadas ou bridges."""
    if agent_channel_id:
        try:
            await _ari_delete(session, f"/channels/{agent_channel_id}")
        except Exception as exc:
            _router_log(
                f"falha ao remover canal temporário agent_channel={agent_channel_id}: {exc}"
            )
    if bridge_id:
        try:
            await _ari_delete(session, f"/bridges/{bridge_id}")
        except Exception as exc:
            _router_log(f"falha ao remover bridge temporário bridge={bridge_id}: {exc}")


async def _hangup_lead(session, channel_id: str, contact_id: int, campaign_id: int, broadcast, result: str):
    from models import DB_PATH
    import aiosqlite
    try:
        await _ari_delete(session, f"/channels/{channel_id}")
    except Exception:
        pass
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE contacts SET status = ?, result = ? WHERE id = ?",
            (result, "sem_corretor_disponivel", contact_id)
        )
        await db.commit()
    from calls import finalizar_chamada
    await finalizar_chamada(contact_id, resultado=result)
    from dialer import notify_campaign_activity
    notify_campaign_activity(campaign_id)
    await broadcast({"event": "call_ended", "contact_id": contact_id, "result": result})


async def _try_bridge_with_agent(
    session, lead_channel_id: str, contact_id: int, campaign_id: int,
    broadcast, attempted_agent_ids: set[int] | None = None,
    allowed_agent_ids: set[int] | None = None,
):
    from agents import (claim_available_agent, get_campaign_agent_ids,
                        is_agent_sip_online, mark_agent_routed, set_agent_status)
    attempted_agent_ids = attempted_agent_ids or set()
    # Escala dedicada da campanha, carregada uma única vez e repassada nas
    # retentativas. Conjunto vazio mantém o rodízio global de sempre.
    if allowed_agent_ids is None:
        allowed_agent_ids = await get_campaign_agent_ids(campaign_id) if campaign_id else set()

    agent = await claim_available_agent(attempted_agent_ids, allowed_agent_ids)
    if not agent:
        _router_log(f"sem agente livre contact_id={contact_id} campaign_id={campaign_id} tentados={sorted(attempted_agent_ids)}")
        await _hangup_lead(session, lead_channel_id, contact_id, campaign_id, broadcast, "sem_agente")
        return
    attempted_agent_ids.add(agent["id"])

    # Não basta o heartbeat da página: se o WebRTC caiu, o Asterisk não tem
    # para onde enviar o INVITE. Retira esse canal da escala antes de manter o
    # lead aguardando ou de registrar uma chamada falsa como "não atendeu".
    if not await is_agent_sip_online(agent["extensao"]):
        _router_log(f"agente escolhido sem SIP online agent_id={agent['id']} extensao={agent['extensao']} contact_id={contact_id}")
        await set_agent_status(agent["id"], "offline")
        await _try_bridge_with_agent(
            session, lead_channel_id, contact_id, campaign_id, broadcast,
            attempted_agent_ids, allowed_agent_ids
        )
        return

    try:
        _router_log(f"originando INVITE agent={agent['extensao']} lead_channel={lead_channel_id} contact_id={contact_id}")
        lead_name, lead_phone = await _get_contact_identity(contact_id)
        # O ARI espera um callerId simples (número ou texto). Não passe um
        # Name-Addr completo aqui: o Asterisk o serializa novamente no From e
        # acaba gerando aspas/ângulos duplicados, que o SIP.js rejeita como
        # "error parsing header From". O nome continua disponível no painel
        # pelo registro da chamada; a sinalização usa somente o número válido.
        caller_id = lead_phone or "Lead"
        _agent_call_identity[agent["id"]] = {
            "contact_id": contact_id,
            "campaign_id": campaign_id,
            "name": lead_name,
            "phone": lead_phone,
        }
        agent_channel = await _ari_post(
            session, "/channels",
            endpoint=f"PJSIP/{agent['extensao']}",
            context="agents-bridge",
            extension="s",
            priority=1,
            callerId=caller_id,
        )
        agent_channel_id = agent_channel["id"]

        bridge = await _ari_post(session, "/bridges", type="mixing")
        bridge_id = bridge["id"]

        await _ari_post(session, f"/bridges/{bridge_id}/addChannel", channel=lead_channel_id)

        # Espera o corretor atender (StasisStart do canal do corretor) até o timeout.
        answered = await _wait_agent_answer(agent_channel_id, await _get_agent_ring_timeout())

        if not answered:
            _router_log(f"timeout aguardando atendimento agent={agent['extensao']} agent_channel={agent_channel_id} contact_id={contact_id}")
            await _cleanup_bridge_attempt(session, agent_channel_id, bridge_id)
            await set_agent_status(agent["id"], "livre")
            _clear_agent_call_identity(agent["id"], contact_id)
            # O cliente pode desligar enquanto o softphone toca. Nesse caso o
            # canal não pode ser reutilizado para chamar outro agente: fazê-lo
            # criava uma perna WebRTC órfã, sem áudio remoto.
            if not await _ari_channel_exists(session, lead_channel_id):
                _router_log(
                    f"lead encerrou antes da nova tentativa lead_channel={lead_channel_id} "
                    f"contact_id={contact_id}"
                )
                await _hangup_lead(
                    session, lead_channel_id, contact_id, campaign_id, broadcast, "sem_agente"
                )
                return
            # Tenta o próximo corretor livre.
            await _try_bridge_with_agent(
                session, lead_channel_id, contact_id, campaign_id, broadcast,
                attempted_agent_ids, allowed_agent_ids
            )
            return

        await _ari_post(session, f"/bridges/{bridge_id}/addChannel", channel=agent_channel_id)
        # A persistência do cursor de distribuição nunca pode derrubar uma
        # chamada que já foi atendida e entrou na ponte.
        try:
            await mark_agent_routed(agent["id"])
        except Exception as exc:
            _router_log(f"falha ao salvar cursor do rodízio agent_id={agent['id']}: {exc}")
        _router_log(f"chamada conectada agent={agent['extensao']} lead_channel={lead_channel_id} agent_channel={agent_channel_id} bridge={bridge_id}")

        _active_calls[lead_channel_id] = {
            "contact_id": contact_id,
            "campaign_id": campaign_id,
            "agent_id": agent["id"],
            "agent_channel_id": agent_channel_id,
            "bridge_id": bridge_id,
        }
        from rtp_monitor import start_call_monitor
        start_call_monitor(
            session, ARI_BASE, _auth(), lead_channel_id, _active_calls[lead_channel_id]
        )

        from models import DB_PATH
        import aiosqlite
        async with aiosqlite.connect(DB_PATH) as db:
            await db.execute(
                "UPDATE contacts SET status = 'em_atendimento' WHERE id = ?", (contact_id,)
            )
            await db.commit()
        from calls import marcar_chamada_atendida
        await marcar_chamada_atendida(contact_id, agent["id"])

        await broadcast({
            "event": "call_bridged",
            "contact_id": contact_id,
            "agent_id": agent["id"],
            "agent_nome": agent["nome"],
        })
    except Exception as e:
        _router_log(f"erro ao originar/bridgear agent={agent['extensao']} contact_id={contact_id}: {e}")
        # Se a ponte falhar depois da criação do INVITE, encerra também a perna
        # do agente. Deixar só o bridge ser removido fazia o navegador atender
        # uma chamada órfã: microfone ativo, porém sem voz do cliente.
        await _cleanup_bridge_attempt(
            session,
            locals().get("agent_channel_id"),
            locals().get("bridge_id"),
        )
        await set_agent_status(agent["id"], "livre")
        _clear_agent_call_identity(agent["id"], contact_id)
        await _hangup_lead(session, lead_channel_id, contact_id, campaign_id, broadcast, "erro")


_agent_answer_events: dict = {}


async def _wait_agent_answer(agent_channel_id: str, timeout: int) -> bool:
    event = asyncio.Event()
    _agent_answer_events[agent_channel_id] = event
    try:
        await asyncio.wait_for(event.wait(), timeout=timeout)
        return True
    except asyncio.TimeoutError:
        return False
    finally:
        _agent_answer_events.pop(agent_channel_id, None)


async def _on_stasis_start(session, evt: dict, broadcast):
    channel = evt["channel"]
    channel_id = channel["id"]
    args = evt.get("args", [])

    # Canal do corretor entrando em Stasis (via dialplan agents-bridge) = atendeu.
    if channel_id in _agent_answer_events:
        _router_log(f"StasisStart do agente: canal atendido channel={channel_id}")
        _agent_answer_events[channel_id].set()
        return

    # Canal do lead entrando no app ofertaativa-router.
    if not args:
        return
    contact_id = int(args[0]) if args[0] else 0
    campaign_id = int(args[1]) if len(args) > 1 and args[1] else 0
    # O lead já atendeu e entrou no Stasis: o timeout de toque não pode mais
    # encerrar este canal enquanto procuramos um atendente.
    from dialer import cancel_call_timeout
    cancel_call_timeout(channel_id)
    _router_log(f"StasisStart do lead channel={channel_id} contact_id={contact_id} campaign_id={campaign_id}")
    asyncio.create_task(_try_bridge_with_agent(session, channel_id, contact_id, campaign_id, broadcast))


async def _on_stasis_end(session, evt: dict, broadcast):
    channel_id = evt["channel"]["id"]
    call = _active_calls.pop(channel_id, None)
    lead_channel_id = channel_id
    if not call:
        # Se o corretor desligar primeiro, a perna do lead continua no bridge
        # sem que ninguém a encerre. Localiza a chamada pelo canal do agente e
        # encerra a outra perna de forma explícita.
        lead_channel_id, call = next(
            ((lead_id, item) for lead_id, item in _active_calls.items()
             if item["agent_channel_id"] == channel_id),
            (None, None),
        )
        if call:
            _active_calls.pop(lead_channel_id, None)
            try:
                await _ari_delete(session, f"/channels/{lead_channel_id}")
            except Exception:
                pass
    if not call:
        return
    from rtp_monitor import stop_call_monitor
    stop_call_monitor(lead_channel_id)
    if channel_id == lead_channel_id:
        # O lead desligou primeiro: encerra também o softphone que ainda pode
        # estar preso na ponte.
        try:
            await _ari_delete(session, f"/channels/{call['agent_channel_id']}")
        except Exception:
            pass
    from agents import set_agent_status
    from calls import finalizar_chamada
    await set_agent_status(call["agent_id"], "livre")
    _clear_agent_call_identity(call["agent_id"], call["contact_id"])
    from models import DB_PATH
    import aiosqlite
    async with aiosqlite.connect(DB_PATH) as db:
        async with db.execute(
            "SELECT disposicao_manual FROM chamadas WHERE contato_id = ? "
            "AND campanha_id = ? AND finalizada_em IS NULL ORDER BY id DESC LIMIT 1",
            (call["contact_id"], call["campaign_id"]),
        ) as cur:
            row = await cur.fetchone()
        resultado = "caixa_postal" if row and row[0] == "caixa_postal" else "atendeu"
        await db.execute(
            "UPDATE contacts SET status = ?, result = ? WHERE id = ?",
            (resultado, resultado, call["contact_id"]),
        )
        await db.commit()
    await finalizar_chamada(
        call["contact_id"], resultado=resultado, corretor_id=call["agent_id"]
    )
    from dialer import notify_campaign_activity
    notify_campaign_activity(call["campaign_id"])
    await broadcast({
        "event": "call_ended",
        "contact_id": call["contact_id"],
        "result": resultado,
    })


async def mark_current_call_voicemail(agent_id: int) -> dict | None:
    """Persiste a disposição da chamada ativa do agente antes do BYE SIP."""
    active = next(
        (item for item in _active_calls.values() if item["agent_id"] == agent_id),
        None,
    )
    if not active:
        return None

    from models import DB_PATH
    import aiosqlite
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            "UPDATE chamadas SET disposicao_manual = 'caixa_postal', "
            "disposicao_em = CURRENT_TIMESTAMP WHERE id = ("
            "SELECT id FROM chamadas WHERE contato_id = ? AND campanha_id = ? "
            "AND corretor_id = ? AND finalizada_em IS NULL ORDER BY id DESC LIMIT 1)",
            (active["contact_id"], active["campaign_id"], agent_id),
        )
        if cur.rowcount != 1:
            await db.rollback()
            return None
        await db.commit()
    return {
        "contact_id": active["contact_id"],
        "campaign_id": active["campaign_id"],
        "result": "caixa_postal",
    }


async def run_router(broadcast):
    """Task de fundo: conecta no ARI via WebSocket e processa eventos do
    app 'ofertaativa-router' pra sempre. Reconecta sozinho se cair."""
    while True:
        close_reason = "encerramento normal"
        try:
            timeout = aiohttp.ClientTimeout(total=None, connect=10, sock_connect=10)
            async with aiohttp.ClientSession(timeout=timeout) as session:
                async with session.ws_connect(
                    ARI_WS,
                    heartbeat=ARI_WS_HEARTBEAT,
                    autoping=True,
                ) as ws:
                    _router_log(
                        f"conectado ao ARI, escutando eventos "
                        f"(heartbeat={ARI_WS_HEARTBEAT}s)"
                    )
                    async for msg in ws:
                        if msg.type == aiohttp.WSMsgType.TEXT:
                            try:
                                evt = json.loads(msg.data)
                            except (json.JSONDecodeError, TypeError) as exc:
                                _router_log(f"evento ARI inválido ignorado: {exc}")
                                continue
                            etype = evt.get("type")
                            if etype == "StasisStart":
                                asyncio.create_task(_on_stasis_start(session, evt, broadcast))
                            elif etype == "StasisEnd":
                                asyncio.create_task(_on_stasis_end(session, evt, broadcast))
                            continue
                        if msg.type == aiohttp.WSMsgType.ERROR:
                            close_reason = f"erro WebSocket: {ws.exception()!r}"
                            break
                        if msg.type in (
                            aiohttp.WSMsgType.CLOSE,
                            aiohttp.WSMsgType.CLOSED,
                            aiohttp.WSMsgType.CLOSING,
                        ):
                            close_reason = (
                                f"WebSocket fechado type={msg.type.name} "
                                f"code={ws.close_code}"
                            )
                            break
                    else:
                        close_reason = (
                            f"stream WebSocket encerrado code={ws.close_code}"
                        )
        except asyncio.CancelledError:
            _router_log("tarefa cancelada durante encerramento do backend")
            raise
        except Exception as exc:
            close_reason = f"{type(exc).__name__}: {exc}"

        # A sessão HTTP pertence a esta conexão ARI. Ao reconectar, elimina
        # coletores antigos para que nenhum loop use uma sessão já encerrada.
        from rtp_monitor import stop_all_monitors
        stop_all_monitors()

        # Também aguarda quando o servidor encerra o WebSocket sem lançar
        # exceção. Sem esta pausa, o cliente pode reconectar antes de o
        # Asterisk remover a aplicação anterior e entrar num ciclo de
        # "Replacing Stasis app", acumulando sockets em TIME_WAIT.
        _router_log(
            f"conexão ARI encerrada ({close_reason}); "
            f"nova tentativa em {ARI_RECONNECT_DELAY}s"
        )
        await asyncio.sleep(ARI_RECONNECT_DELAY)
