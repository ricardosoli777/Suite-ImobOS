import aiohttp
import asyncio
import aiosqlite
import os
import random
from datetime import datetime

from models import read_env_or_file

ASTERISK_HOST = os.getenv("ASTERISK_HOST", "asterisk")
ARI_USER = os.getenv("ASTERISK_ARI_USER", "")
ARI_PASS = read_env_or_file("ASTERISK_ARI_PASS", "")
ARI_BASE = f"http://{ASTERISK_HOST}:8088/ari"


async def _get_dial_config() -> dict:
    from models import DB_PATH as _DB

    defaults = {
        "DIAL_INTERVAL_MIN": int(os.getenv("DIAL_INTERVAL_MIN", "45")),
        "DIAL_INTERVAL_MAX": int(os.getenv("DIAL_INTERVAL_MAX", "120")),
        "DIAL_TIMEOUT": int(os.getenv("DIAL_TIMEOUT", "30")),
        "CALLER_ID": os.getenv("CALLER_ID", ""),
        "SIP_DIAL_FORMAT": os.getenv("SIP_DIAL_FORMAT", "original"),
        "SIP_LOCAL_DDD": os.getenv("SIP_LOCAL_DDD", ""),
    }
    try:
        async with aiosqlite.connect(_DB) as db:
            async with db.execute(
                "SELECT key, value FROM settings WHERE key IN "
                "('DIAL_INTERVAL_MIN','DIAL_INTERVAL_MAX','DIAL_TIMEOUT',"
                "'CALLER_ID','SIP_DIAL_FORMAT','SIP_LOCAL_DDD')"
            ) as cur:
                rows = await cur.fetchall()
                for key, value in rows:
                    if value:
                        defaults[key] = (int(value) if key.startswith("DIAL_") else value)
    except Exception:
        pass
    return defaults


async def random_interval() -> int:
    cfg = await _get_dial_config()
    return random.randint(cfg["DIAL_INTERVAL_MIN"], cfg["DIAL_INTERVAL_MAX"])


# Para PJSIP, o destino de saída de um tronco registrado é
# `numero@endpoint`; o formato endpoint/numero trata o número como URI e
# falha antes de enviar o INVITE ao provedor.
SIP_TRUNK = "trunk_provider_endpoint"

running_campaigns = {}  # campaign_id -> task
campaign_activity_events: dict[int, asyncio.Event] = {}
# Momento monotônico do encerramento mais recente. O loop usa este valor para
# reiniciar a pausa configurada depois de cada chamada concluída.
campaign_last_completion: dict[int, float] = {}
# IDs originados exclusivamente pelo painel de teste. Mantê-los separados
# impede que a rota de desligamento possa encerrar uma chamada operacional.
test_call_channels: set[str] = set()
# Mantém referência das tarefas de timeout até terminarem. Cada tarefa cuida
# de um único canal; o encerramento de uma chamada não afeta as demais.
call_timeout_tasks: set[asyncio.Task] = set()
call_timeout_tasks_by_channel: dict[str, asyncio.Task] = {}


def notify_campaign_activity(campaign_id: int):
    """Avisa o discador que uma chamada liberou capacidade na campanha."""
    try:
        campaign_last_completion[campaign_id] = asyncio.get_running_loop().time()
    except RuntimeError:
        # Proteção para chamadas fora de um loop (principalmente diagnósticos).
        pass
    campaign_activity_events.setdefault(campaign_id, asyncio.Event()).set()


async def _wait_campaign_activity(campaign_id: int, timeout: int):
    event = campaign_activity_events.setdefault(campaign_id, asyncio.Event())
    try:
        await asyncio.wait_for(event.wait(), timeout=timeout)
    except asyncio.TimeoutError:
        pass
    finally:
        event.clear()


def format_trunk_number(phone: str, dial_format: str, local_ddd: str) -> str:
    """Converte o destino no formato solicitado pelo provedor.

    A meuDID recebe chamadas locais sem DDD e interurbanas como 0+DDD+número.
    O contato continua armazenado no formato original (com DDD), evitando
    qualquer perda ou inferência de informação da lista.
    """
    digits = "".join(filter(str.isdigit, phone or ""))
    national = digits[2:] if digits.startswith("55") and len(digits) in (12, 13) else digits
    if dial_format == "ddd_br":
        # Modo de compatibilidade: mantém o DDD para todos os destinos,
        # removendo apenas o código de país (+55), quando presente.
        return national
    if dial_format != "meudid_br":
        return digits
    if len(national) not in (10, 11) or not (local_ddd or "").isdigit() or len(local_ddd) != 2:
        return digits
    return national[2:] if national[:2] == local_ddd else f"0{national}"


async def _inflight_count(db, campaign_id: int) -> int:
    async with db.execute(
        "SELECT COUNT(*) FROM contacts WHERE campaign_id = ? "
        "AND status IN ('calling', 'em_atendimento')",
        (campaign_id,),
    ) as cur:
        (total,) = await cur.fetchone()
    return total


def _wave_drain_state(
    draining: bool, observed_completion: float, latest_completion: float,
    inflight: int,
) -> tuple[bool, float]:
    """Mantém a reposição suspensa até a rodada em curso terminar."""
    if latest_completion > observed_completion:
        observed_completion = latest_completion
        draining = inflight > 0
    elif draining and inflight == 0:
        draining = False
    return draining, observed_completion


async def originate_call(phone: str, contact_id: int, campaign_id: int):
    """Origina uma chamada via ARI para o número do lead.

    A escolha do corretor NÃO acontece aqui — quando o AMD detecta humano,
    o dialplan entrega o canal pro app Stasis 'ofertaativa-router'
    (backend/router.py), que aí sim escolhe o corretor livre e faz o
    bridge. Aqui só originamos a perna do lead.
    """
    from agents import get_mode

    url = f"{ARI_BASE}/channels"
    auth = aiohttp.BasicAuth(ARI_USER, ARI_PASS)
    trunk_config = await _get_dial_config()
    number = format_trunk_number(
        phone, trunk_config["SIP_DIAL_FORMAT"], trunk_config["SIP_LOCAL_DDD"]
    )

    payload = {
        "endpoint": f"PJSIP/{number}@{SIP_TRUNK}",
        "context": "dialer",
        "extension": number,
        "priority": 1,
        "callerId": trunk_config["CALLER_ID"] or number,
        "variables": {
            "DIAL_MODE": get_mode(),
            "CONTACT_ID": str(contact_id),
            "CAMPAIGN_ID": str(campaign_id),
        },
    }

    async with aiohttp.ClientSession() as session:
        async with session.post(url, json=payload, auth=auth) as resp:
            if resp.status in (200, 201):
                data = await resp.json()
                return data.get("id")
            else:
                text = await resp.text()
                raise Exception(f"Erro ARI: {resp.status} - {text}")


async def originate_trunk_test(phone: str) -> str:
    """Dispara uma chamada curta de validação do trunk, exclusiva do admin.

    Não cria campanha, contato ou histórico operacional. Ao atender, o
    dialplan `trunk-test` encerra a chamada automaticamente após um segundo.
    """
    from phone_utils import normalize_phone

    normalized = normalize_phone(phone)
    if not normalized:
        raise ValueError("Informe um telefone válido com DDD")
    trunk_config = await _get_dial_config()
    number = format_trunk_number(
        normalized, trunk_config["SIP_DIAL_FORMAT"], trunk_config["SIP_LOCAL_DDD"]
    )
    payload = {
        "endpoint": f"PJSIP/{number}@{SIP_TRUNK}",
        "context": "trunk-test",
        "extension": number,
        "priority": 1,
        "callerId": trunk_config["CALLER_ID"] or number,
    }
    auth = aiohttp.BasicAuth(ARI_USER, ARI_PASS)
    async with aiohttp.ClientSession() as session:
        async with session.post(f"{ARI_BASE}/channels", json=payload, auth=auth) as resp:
            if resp.status in (200, 201):
                channel_id = (await resp.json()).get("id", "")
                if channel_id:
                    test_call_channels.add(channel_id)
                return channel_id
            raise RuntimeError(f"Erro ARI {resp.status}: {await resp.text()}")


async def hangup_trunk_test(channel_id: str) -> bool:
    """Encerra somente uma chamada criada pelo teste de tronco."""
    if not channel_id or channel_id not in test_call_channels:
        raise ValueError("Chamada de teste não encontrada")
    auth = aiohttp.BasicAuth(ARI_USER, ARI_PASS)
    try:
        async with aiohttp.ClientSession() as session:
            async with session.delete(f"{ARI_BASE}/channels/{channel_id}", auth=auth) as resp:
                # 404 significa que a chamada já terminou naturalmente.
                if resp.status not in (204, 404):
                    raise RuntimeError(f"Erro ARI {resp.status}: {await resp.text()}")
                return resp.status == 204
    finally:
        test_call_channels.discard(channel_id)


async def _hangup_operational_channel(channel_id: str) -> bool:
    """Encerra um canal operacional conhecido após o timeout individual."""
    if not channel_id:
        return False
    auth = aiohttp.BasicAuth(ARI_USER, ARI_PASS)
    async with aiohttp.ClientSession() as session:
        async with session.delete(f"{ARI_BASE}/channels/{channel_id}", auth=auth) as resp:
            # 404: o canal terminou entre a verificação no banco e o DELETE.
            if resp.status not in (204, 404):
                raise RuntimeError(f"Erro ARI {resp.status}: {await resp.text()}")
            return resp.status == 204


async def _enforce_call_timeout(
    db_path: str,
    contact_id: int,
    campaign_id: int,
    channel_id: str,
    timeout: int,
    broadcast: callable,
):
    """Após `timeout`, encerra somente a tentativa que ainda estiver tocando.

    A atualização condicional é a trava contra corrida: se o router já mudou
    o contato para `em_atendimento`, nada é alterado e o canal não é tocado.
    """
    await asyncio.sleep(timeout)
    async with aiosqlite.connect(db_path) as db:
        cur = await db.execute(
            "UPDATE contacts SET status = 'no_answer', result = 'timeout', "
            "proxima_tentativa = NULL WHERE id = ? AND campaign_id = ? "
            "AND status = 'calling'",
            (contact_id, campaign_id),
        )
        await db.commit()
        timed_out = cur.rowcount == 1

    if not timed_out:
        return

    try:
        await _hangup_operational_channel(channel_id)
    except Exception as exc:
        # O resultado permanece no_answer: não recoloca o contato na fila e
        # não dispara outra ligação por causa de uma falha no DELETE do ARI.
        print(f"[dialer] falha ao encerrar canal {channel_id} no timeout: {exc}", flush=True)

    from calls import finalizar_chamada

    await finalizar_chamada(contact_id, resultado="nao_atendeu", causa_erro="timeout")
    notify_campaign_activity(campaign_id)
    await broadcast({"event": "call_ended", "contact_id": contact_id, "result": "no_answer"})


def _schedule_call_timeout(
    db_path: str,
    contact_id: int,
    campaign_id: int,
    channel_id: str,
    timeout: int,
    broadcast: callable,
):
    task = asyncio.create_task(
        _enforce_call_timeout(
            db_path, contact_id, campaign_id, channel_id, timeout, broadcast
        )
    )
    call_timeout_tasks.add(task)
    call_timeout_tasks_by_channel[channel_id] = task

    def _forget(done_task: asyncio.Task):
        call_timeout_tasks.discard(done_task)
        if call_timeout_tasks_by_channel.get(channel_id) is done_task:
            call_timeout_tasks_by_channel.pop(channel_id, None)
        if not done_task.cancelled():
            error = done_task.exception()
            if error:
                print(
                    f"[dialer] watchdog do canal {channel_id} falhou: {error}",
                    flush=True,
                )

    task.add_done_callback(_forget)


def cancel_call_timeout(channel_id: str):
    """Cancela o watchdog quando o canal atende ou termina antes do limite."""
    task = call_timeout_tasks_by_channel.pop(channel_id, None)
    if task and not task.done():
        task.cancel()


async def _place_calls(db, contacts, campaign_id, db_path, broadcast):
    """Origina chamadas para uma lista de contatos."""
    placed = []
    for contact in contacts:
        contact_id = contact["id"]
        phone = contact["phone"]
        name = contact["name"]

        # Só uma task pode tomar cada contato; iniciar a campanha duas vezes
        # não pode gerar duas chamadas para a mesma pessoa.
        # Incrementa tentativas no claim (cada discagem conta).
        claim = await db.execute(
            "UPDATE contacts SET status = 'calling', called_at = ?, "
            "tentativas = COALESCE(tentativas, 0) + 1 "
            "WHERE id = ? AND status = 'pending'",
            (datetime.now().isoformat(), contact_id),
        )
        await db.commit()
        if claim.rowcount != 1:
            continue

        await broadcast(
            {
                "event": "calling",
                "contact_id": contact_id,
                "name": name,
                "phone": phone,
                "campaign_id": campaign_id,
            }
        )

        try:
            channel_id = await originate_call(phone, contact_id, campaign_id)
            from calls import criar_chamada

            await criar_chamada(contact_id, campaign_id)
            placed.append(contact_id)
            cfg = await _get_dial_config()
            _schedule_call_timeout(
                db_path,
                contact_id,
                campaign_id,
                channel_id,
                cfg["DIAL_TIMEOUT"],
                broadcast,
            )
        except Exception as e:
            from calls import registrar_falha_originacao

            await registrar_falha_originacao(contact_id, campaign_id, str(e))
            # Uma tentativa pertence a uma única passagem da lista. Falhas de
            # origem ficam para revisão/reciclagem manual pelo operador; nunca
            # retornam silenciosamente à fila automática.
            await db.execute(
                "UPDATE contacts SET status = 'error', result = ?, proxima_tentativa = NULL "
                "WHERE id = ?",
                (str(e), contact_id),
            )
            await db.commit()
            await broadcast({"event": "error", "contact_id": contact_id, "message": str(e)})

    return placed


async def run_campaign(campaign_id: int, db_path: str, broadcast: callable):
    """Loop principal da campanha."""
    async with aiosqlite.connect(db_path) as db:
        db.row_factory = aiosqlite.Row
        next_origin_at = 0.0
        observed_completion = campaign_last_completion.get(campaign_id, 0.0)
        # Depois que uma chamada de uma rodada termina, aguarda as demais
        # ligações já originadas concluírem antes de repor a capacidade. Sem
        # essa barreira, uma nova origem podia ultrapassar o segundo canal que
        # ainda estava tocando e cair novamente no agente recém-liberado.
        draining_wave = False

        while True:
            # Verifica se campanha ainda está ativa
            async with db.execute(
                "SELECT status FROM campaigns WHERE id = ?", (campaign_id,)
            ) as cur:
                row = await cur.fetchone()
                if not row or row["status"] != "running":
                    break

            from agents import get_mode, get_campaign_capacity
            from recycle import contatos_elegiveis_para_discagem

            mode = get_mode()
            # Pacing 1:1: só abre uma nova ligação quando houver capacidade
            # livre. O status em_atendimento mantém o limite mesmo depois de
            # o lead atender, até o corretor desligar.
            # Campanha sem escala dedicada devolve AGENTES_ATIVOS, como antes.
            capacidade = await get_campaign_capacity(campaign_id) if mode == "multi" else 1
            em_andamento = await _inflight_count(db, campaign_id)

            # Cada encerramento reinicia a pausa antes da próxima chamada.
            # Também mantemos o pacing entre origens para impedir rajadas no
            # modo multi quando vários atendentes estão livres.
            latest_completion = campaign_last_completion.get(campaign_id, 0.0)
            if latest_completion > observed_completion:
                completion_wait = await random_interval()
                next_origin_at = max(
                    next_origin_at, latest_completion + completion_wait
                )
            draining_wave, observed_completion = _wave_drain_state(
                draining_wave, observed_completion, latest_completion, em_andamento
            )

            if draining_wave:
                if em_andamento > 0:
                    await _wait_campaign_activity(campaign_id, timeout=5)
                    continue

            batch_size = max(0, capacidade - em_andamento)
            if batch_size == 0:
                await _wait_campaign_activity(campaign_id, timeout=5)
                continue

            # O intervalo vale entre cada origem, inclusive com vários
            # atendentes livres. Eventos podem acordar a espera, mas uma nova
            # origem só passa quando o prazo monotônico realmente termina.
            remaining = next_origin_at - asyncio.get_running_loop().time()
            if remaining > 0:
                await _wait_campaign_activity(campaign_id, timeout=remaining)
                continue

            # Uma origem por ciclo garante pacing individual. Outras chamadas
            # podem continuar simultaneamente quando o intervalo configurado
            # for menor que a duração delas e houver capacidade livre.
            contacts = await contatos_elegiveis_para_discagem(db, campaign_id, 1)

            if not contacts:
                if em_andamento:
                    await _wait_campaign_activity(campaign_id, timeout=5)
                    continue
                # Ainda há pending bloqueados por cooldown? Não finaliza a campanha.
                async with db.execute(
                    "SELECT COUNT(*) FROM contacts WHERE campaign_id = ? AND status = 'pending'",
                    (campaign_id,),
                ) as cur:
                    (ainda_pending,) = await cur.fetchone()
                if ainda_pending:
                    await _wait_campaign_activity(campaign_id, timeout=30)
                    continue
                await db.execute(
                    "UPDATE campaigns SET status = 'finished', "
                    "active_elapsed_seconds = COALESCE(active_elapsed_seconds, 0) + "
                    "CASE WHEN active_since IS NOT NULL THEN "
                    "MAX(0, strftime('%s', 'now') - strftime('%s', active_since)) ELSE 0 END, "
                    "active_since = NULL WHERE id = ?",
                    (campaign_id,),
                )
                await db.commit()
                await broadcast({"event": "campaign_finished", "campaign_id": campaign_id})
                break

            # Origina chamadas
            placed = await _place_calls(db, contacts, campaign_id, db_path, broadcast)

            # Agenda a próxima origem a partir desta tentativa, tenha ela sido
            # aceita pelo ARI ou terminado em erro de originação.
            wait = await random_interval()
            next_origin_at = asyncio.get_running_loop().time() + wait
            await broadcast(
                {
                    "event": "waiting",
                    "seconds": wait,
                    "contact_id": placed[-1] if placed else 0,
                }
            )
            await asyncio.sleep(wait)

    running_campaigns.pop(campaign_id, None)
    campaign_activity_events.pop(campaign_id, None)
    campaign_last_completion.pop(campaign_id, None)


def start_campaign(campaign_id: int, db_path: str, broadcast: callable):
    existing = running_campaigns.get(campaign_id)
    if existing and not existing.done():
        return existing
    task = asyncio.create_task(run_campaign(campaign_id, db_path, broadcast))
    running_campaigns[campaign_id] = task
    return task


async def stop_campaign(campaign_id: int):
    """Cancela uma campanha e aguarda o fechamento da conexão do discador."""
    task = running_campaigns.pop(campaign_id, None)
    if task:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
    campaign_activity_events.pop(campaign_id, None)
    campaign_last_completion.pop(campaign_id, None)
