"""Escala dedicada por campanha (agentes selecionados).

A garantia central destes testes é de não-regressão: campanha sem agente
selecionado precisa continuar se comportando exatamente como antes do
recurso existir. Os demais casos cobrem os três pontos de risco levantados
na análise — agente fora de serviço, teto do trunk e agente compartilhado
entre campanhas.
"""

from __future__ import annotations

import sys
from pathlib import Path

import aiosqlite
import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

# Reaproveita a fixture de aplicação já validada pelos smoke tests.
from test_smoke import client, _admin_login  # noqa: F401,E402


async def _add_agent(db_path: str, nome: str, extensao: str,
                     status: str = "livre", role: str = "atendente",
                     token: str | None = "token") -> int:
    async with aiosqlite.connect(db_path) as db:
        cur = await db.execute(
            "INSERT INTO agentes "
            "(nome, extensao, senha_sip, status, ativo, aprovado, role, activation_token_hash) "
            "VALUES (?, ?, 'x', ?, 1, 1, ?, ?)",
            (nome, extensao, status, role, token),
        )
        await db.commit()
        return int(cur.lastrowid)


async def _add_campaign(db_path: str, nome: str) -> int:
    async with aiosqlite.connect(db_path) as db:
        cur = await db.execute("INSERT INTO campaigns (name) VALUES (?)", (nome,))
        await db.commit()
        return int(cur.lastrowid)


async def _set_setting(db_path: str, key: str, value: str) -> None:
    async with aiosqlite.connect(db_path) as db:
        await db.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (key, value)
        )
        await db.commit()


# ─── Não-regressão: campanha sem seleção ──────────────────────────────────

@pytest.mark.asyncio
async def test_campanha_sem_selecao_usa_escala_global(client):
    """Sem agente selecionado, a capacidade é exatamente AGENTES_ATIVOS."""
    _, _, _, models = client
    import agents

    for index in (1, 2, 3):
        await _add_agent(models.DB_PATH, f"Agente {index}", f"agent{index}")
    await _set_setting(models.DB_PATH, "AGENTES_ATIVOS", "3")
    campaign_id = await _add_campaign(models.DB_PATH, "Sem escala dedicada")

    assert await agents.get_campaign_agent_ids(campaign_id) == set()
    assert await agents.get_campaign_capacity(campaign_id) == 3
    assert await agents.get_campaign_capacity(campaign_id) == (
        await agents.get_agentes_ativos_count()
    )


@pytest.mark.asyncio
async def test_claim_sem_escala_mantem_rodizio_global(client):
    """allowed_ids vazio precisa cair no caminho original, pelo menor id."""
    _, _, _, models = client
    import agents

    first = await _add_agent(models.DB_PATH, "Agente 1", "agent1")
    await _add_agent(models.DB_PATH, "Agente 2", "agent2")
    await _set_setting(models.DB_PATH, "AGENTES_ATIVOS", "2")

    # Conjunto vazio e None precisam ser equivalentes ao comportamento antigo.
    claimed = await agents.claim_available_agent(set(), set())
    assert claimed["id"] == first
    await agents.set_agent_status(first, "livre")
    assert (await agents.claim_available_agent())["id"] == first


# ─── Seleção restringe o roteamento ───────────────────────────────────────

@pytest.mark.asyncio
async def test_claim_respeita_agentes_selecionados(client):
    """Com escala dedicada, o rodízio ignora quem está fora dela."""
    _, _, _, models = client
    import agents

    first = await _add_agent(models.DB_PATH, "Agente 1", "agent1")
    second = await _add_agent(models.DB_PATH, "Agente 2", "agent2")
    third = await _add_agent(models.DB_PATH, "Agente 3", "agent3")
    await _set_setting(models.DB_PATH, "AGENTES_ATIVOS", "3")
    campaign_id = await _add_campaign(models.DB_PATH, "Só o agente 2")

    await agents.set_campaign_agents(campaign_id, [second])
    allowed = await agents.get_campaign_agent_ids(campaign_id)
    assert allowed == {second}

    # Mesmo com o agente 1 livre e de id menor, a campanha usa o selecionado.
    claimed = await agents.claim_available_agent(set(), allowed)
    assert claimed["id"] == second
    assert claimed["id"] not in (first, third)


@pytest.mark.asyncio
async def test_escala_dedicada_nao_e_cortada_por_agentes_ativos(client):
    """A seleção é o limite da campanha; AGENTES_ATIVOS não a encurta."""
    _, _, _, models = client
    import agents

    await _add_agent(models.DB_PATH, "Agente 1", "agent1", status="em_chamada")
    second = await _add_agent(models.DB_PATH, "Agente 2", "agent2")
    await _set_setting(models.DB_PATH, "AGENTES_ATIVOS", "1")
    campaign_id = await _add_campaign(models.DB_PATH, "Escala dedicada")

    await agents.set_campaign_agents(campaign_id, [second])
    allowed = await agents.get_campaign_agent_ids(campaign_id)

    # Com LIMIT 1 global o agente 2 ficaria de fora; na escala dedicada não.
    claimed = await agents.claim_available_agent(set(), allowed)
    assert claimed is not None and claimed["id"] == second


@pytest.mark.asyncio
async def test_limpar_selecao_volta_para_escala_global(client):
    """Lista vazia devolve a campanha ao comportamento padrão."""
    _, _, _, models = client
    import agents

    agent_id = await _add_agent(models.DB_PATH, "Agente 1", "agent1")
    await _set_setting(models.DB_PATH, "AGENTES_ATIVOS", "1")
    campaign_id = await _add_campaign(models.DB_PATH, "Volta ao global")

    await agents.set_campaign_agents(campaign_id, [agent_id])
    assert await agents.get_campaign_agent_ids(campaign_id) == {agent_id}

    await agents.set_campaign_agents(campaign_id, [])
    assert await agents.get_campaign_agent_ids(campaign_id) == set()
    assert await agents.get_campaign_capacity(campaign_id) == 1


# ─── Ponto 1: agente selecionado fora de serviço ──────────────────────────

@pytest.mark.asyncio
async def test_capacidade_conta_apenas_selecionados_em_servico(client):
    """Posição offline/pausada não é capacidade — não pode gerar discagem."""
    _, _, _, models = client
    import agents

    livre = await _add_agent(models.DB_PATH, "Livre", "agent1", status="livre")
    offline = await _add_agent(models.DB_PATH, "Offline", "agent2", status="offline")
    pausado = await _add_agent(models.DB_PATH, "Pausado", "agent3", status="pausado")
    await _set_setting(models.DB_PATH, "AGENTES_ATIVOS", "3")
    campaign_id = await _add_campaign(models.DB_PATH, "Escala parcial")

    await agents.set_campaign_agents(campaign_id, [livre, offline, pausado])
    assert await agents.get_campaign_capacity(campaign_id) == 1


@pytest.mark.asyncio
async def test_campanha_nao_disca_quando_nenhum_selecionado_esta_em_servico(client):
    """Capacidade zero faz a campanha esperar em vez de queimar leads."""
    _, _, _, models = client
    import agents

    offline = await _add_agent(models.DB_PATH, "Offline", "agent1", status="offline")
    await _add_agent(models.DB_PATH, "Outro livre", "agent2", status="livre")
    await _set_setting(models.DB_PATH, "AGENTES_ATIVOS", "2")
    campaign_id = await _add_campaign(models.DB_PATH, "Escala derrubada")

    await agents.set_campaign_agents(campaign_id, [offline])
    # O agente 2 está livre, mas não pertence a esta campanha.
    assert await agents.get_campaign_capacity(campaign_id) == 0


# ─── Ponto 2: teto do trunk entre campanhas ───────────────────────────────

@pytest.mark.asyncio
async def test_campanha_unica_nao_muda_com_o_teto_do_trunk(client):
    """Com uma campanha só no ar o resultado é idêntico ao anterior."""
    _, _, _, models = client
    import agents

    for index in (1, 2):
        await _add_agent(models.DB_PATH, f"Agente {index}", f"agent{index}")
    await _set_setting(models.DB_PATH, "AGENTES_ATIVOS", "2")
    await _set_setting(models.DB_PATH, "SIP_TRUNK_CHANNELS", "2")
    campaign_id = await _add_campaign(models.DB_PATH, "Campanha única")

    assert await agents.get_campaign_capacity(campaign_id) == 2


@pytest.mark.asyncio
async def test_teto_do_trunk_desconta_ligacoes_de_outra_campanha(client):
    """Duas campanhas simultâneas não podem estourar os canais do trunk."""
    _, _, _, models = client
    import agents

    for index in (1, 2):
        await _add_agent(models.DB_PATH, f"Agente {index}", f"agent{index}")
    await _set_setting(models.DB_PATH, "AGENTES_ATIVOS", "2")
    await _set_setting(models.DB_PATH, "SIP_TRUNK_CHANNELS", "2")
    primeira = await _add_campaign(models.DB_PATH, "Primeira")
    segunda = await _add_campaign(models.DB_PATH, "Segunda")

    async with aiosqlite.connect(models.DB_PATH) as db:
        await db.execute(
            "INSERT INTO contacts (campaign_id, name, phone, status) "
            "VALUES (?, 'Lead', '11999990000', 'calling')",
            (segunda,),
        )
        await db.commit()

    # A segunda campanha já ocupa um canal: sobra um para a primeira.
    assert await agents.get_campaign_capacity(primeira) == 1


# ─── Ponto 3: agente compartilhado entre campanhas ────────────────────────

@pytest.mark.asyncio
async def test_agente_em_duas_campanhas_nunca_e_reservado_duas_vezes(client):
    """A reserva atômica impede dupla alocação do mesmo agente."""
    _, _, _, models = client
    import agents

    compartilhado = await _add_agent(models.DB_PATH, "Compartilhado", "agent1")
    await _set_setting(models.DB_PATH, "AGENTES_ATIVOS", "1")
    primeira = await _add_campaign(models.DB_PATH, "Primeira")
    segunda = await _add_campaign(models.DB_PATH, "Segunda")

    await agents.set_campaign_agents(primeira, [compartilhado])
    await agents.set_campaign_agents(segunda, [compartilhado])

    permitidos_a = await agents.get_campaign_agent_ids(primeira)
    permitidos_b = await agents.get_campaign_agent_ids(segunda)

    primeiro_claim = await agents.claim_available_agent(set(), permitidos_a)
    assert primeiro_claim is not None and primeiro_claim["id"] == compartilhado

    # A segunda campanha não recebe o mesmo agente enquanto ele está ocupado.
    segundo_claim = await agents.claim_available_agent(set(), permitidos_b)
    assert segundo_claim is None


# ─── Validação da seleção ─────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_selecao_recusa_posicao_invalida(client):
    """Id inexistente ou não ativável é recusado inteiro, não em silêncio."""
    _, _, _, models = client
    import agents

    gerente = await _add_agent(
        models.DB_PATH, "Gerente", "agent1", role="gerente", token=None
    )
    campaign_id = await _add_campaign(models.DB_PATH, "Validação")

    with pytest.raises(agents.ValidationError):
        await agents.set_campaign_agents(campaign_id, [gerente])
    with pytest.raises(agents.ValidationError):
        await agents.set_campaign_agents(campaign_id, [9999])

    # Nenhuma escala parcial pode ter sido gravada pela tentativa recusada.
    assert await agents.get_campaign_agent_ids(campaign_id) == set()


@pytest.mark.asyncio
async def test_remover_agente_limpa_a_escala_das_campanhas(client):
    """Posição excluída não pode deixar a campanha com escala fantasma."""
    _, _, _, models = client
    import agents

    agent_id = await _add_agent(models.DB_PATH, "Agente 1", "agent1")
    campaign_id = await _add_campaign(models.DB_PATH, "Escala órfã")
    await agents.set_campaign_agents(campaign_id, [agent_id])

    await agents.delete_agent(agent_id)
    assert await agents.get_campaign_agent_ids(campaign_id) == set()


# ─── Checagem de SIP no início da campanha ────────────────────────────────

@pytest.mark.asyncio
async def test_checagem_sip_restringe_aos_agentes_selecionados(client, monkeypatch):
    """O /start não pode liberar a campanha por causa de agente de outra equipe."""
    _, _, _, models = client
    import agents

    selecionado = await _add_agent(models.DB_PATH, "Selecionado", "agent1")
    de_fora = await _add_agent(models.DB_PATH, "De fora", "agent2")
    await _set_setting(models.DB_PATH, "AGENTES_ATIVOS", "2")
    campaign_id = await _add_campaign(models.DB_PATH, "Checagem SIP")
    await agents.set_campaign_agents(campaign_id, [selecionado])

    online = {de_fora: True, selecionado: False}
    extensao_por_id = {selecionado: "agent1", de_fora: "agent2"}

    async def fake_sip(extensao):
        for agent_id, ext in extensao_por_id.items():
            if ext == extensao:
                return online[agent_id]
        return False

    monkeypatch.setattr(agents, "is_agent_sip_online", fake_sip)

    allowed = await agents.get_campaign_agent_ids(campaign_id)
    # O agente de fora está online, mas não conta para esta campanha.
    assert await agents.has_online_available_agent(allowed) is False
    # Sem escala dedicada, o mesmo agente online libera a checagem global.
    assert await agents.has_online_available_agent() is True


# ─── Endpoints ────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_endpoint_escala_exige_autenticacao(client):
    ac, _, _, models = client
    campaign_id = await _add_campaign(models.DB_PATH, "Protegida")

    res = await ac.post(f"/campaigns/{campaign_id}/agentes", json={"agent_ids": []})
    assert res.json().get("error") == "Não autorizado"


@pytest.mark.asyncio
async def test_endpoint_define_e_le_a_escala(client):
    ac, _, _, models = client
    await _admin_login(ac)

    agent_id = await _add_agent(models.DB_PATH, "Agente 1", "agent1")
    campaign_id = await _add_campaign(models.DB_PATH, "Com escala")

    salvo = await ac.post(
        f"/campaigns/{campaign_id}/agentes", json={"agent_ids": [agent_id]}
    )
    assert salvo.json() == {"campaign_id": campaign_id, "agent_ids": [agent_id]}

    lido = await ac.get(f"/campaigns/{campaign_id}/agentes")
    assert lido.json()["agent_ids"] == [agent_id]

    # A listagem de campanhas expõe a escala para o painel.
    listagem = await ac.get("/campaigns")
    campanha = next(c for c in listagem.json() if c["id"] == campaign_id)
    assert campanha["agent_ids"] == [agent_id]

    limpo = await ac.post(f"/campaigns/{campaign_id}/agentes", json={"agent_ids": []})
    assert limpo.json()["agent_ids"] == []


@pytest.mark.asyncio
async def test_endpoint_recusa_campanha_inexistente_e_payload_invalido(client):
    ac, _, _, models = client
    await _admin_login(ac)
    campaign_id = await _add_campaign(models.DB_PATH, "Payload")

    ausente = await ac.post("/campaigns/999999/agentes", json={"agent_ids": []})
    assert ausente.json()["error"] == "Campanha não encontrada"

    invalido = await ac.post(f"/campaigns/{campaign_id}/agentes", json={"agent_ids": 5})
    assert invalido.json()["error"] == "Envie agent_ids como lista"


@pytest.mark.asyncio
async def test_cleanup_remove_escala_de_campanha_ja_apagada(client):
    """A retenção apaga campanhas antigas; a escala não pode ficar órfã."""
    _, _, _, models = client
    import agents
    import cleanup

    agent_id = await _add_agent(models.DB_PATH, "Agente 1", "agent1")
    campaign_id = await _add_campaign(models.DB_PATH, "Antiga")
    await agents.set_campaign_agents(campaign_id, [agent_id])

    # Simula a campanha removida pela retenção, sem passar pelo endpoint.
    async with aiosqlite.connect(models.DB_PATH) as db:
        await db.execute("DELETE FROM campaigns WHERE id = ?", (campaign_id,))
        await db.commit()

    resultado = await cleanup.run_cleanup_once()
    assert resultado["escalas_removidas"] == 1
    assert await agents.get_campaign_agent_ids(campaign_id) == set()


@pytest.mark.asyncio
async def test_excluir_campanha_remove_a_escala(client):
    ac, _, _, models = client
    await _admin_login(ac)

    agent_id = await _add_agent(models.DB_PATH, "Agente 1", "agent1")
    campaign_id = await _add_campaign(models.DB_PATH, "Descartável")
    await ac.post(f"/campaigns/{campaign_id}/agentes", json={"agent_ids": [agent_id]})

    await ac.delete(f"/campaigns/{campaign_id}")

    async with aiosqlite.connect(models.DB_PATH) as db:
        async with db.execute(
            "SELECT COUNT(*) FROM campaign_agents WHERE campaign_id = ?", (campaign_id,)
        ) as cur:
            (total,) = await cur.fetchone()
    assert total == 0
