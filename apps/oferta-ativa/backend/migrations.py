"""Migrações versionadas do banco SQLite do Oferta Ativa."""

from __future__ import annotations

import os
from collections.abc import Awaitable, Callable

import aiosqlite

SCHEMA_VERSION = 5
Migration = Callable[[aiosqlite.Connection], Awaitable[None]]


async def _columns(db: aiosqlite.Connection, table: str) -> set[str]:
    async with db.execute(f'PRAGMA table_info("{table}")') as cursor:
        return {str(row[1]) for row in await cursor.fetchall()}


async def _ensure_columns(
    db: aiosqlite.Connection,
    table: str,
    definitions: tuple[tuple[str, str], ...],
) -> None:
    existing = await _columns(db, table)
    if not existing:
        raise RuntimeError(f"tabela obrigatória ausente durante migração: {table}")
    for name, definition in definitions:
        if name not in existing:
            await db.execute(f'ALTER TABLE "{table}" ADD COLUMN "{name}" {definition}')


async def _migration_1(db: aiosqlite.Connection) -> None:
    """Normaliza bancos legados para o esquema já usado pela versão 1.0.4-rc1."""
    await _ensure_columns(
        db,
        "agentes",
        (
            ("usuario", "TEXT"),
            ("senha_hash", "TEXT"),
            ("senha_salt", "TEXT"),
            ("aprovado", "INTEGER DEFAULT 1"),
            ("numero", "TEXT"),
            ("creci", "TEXT"),
            ("role", "TEXT DEFAULT 'atendente'"),
            ("activation_token_hash", "TEXT"),
            ("activation_token_created_at", "TIMESTAMP"),
            ("criado_por", "TEXT"),
        ),
    )
    await _ensure_columns(
        db,
        "contacts",
        (
            ("tentativas", "INTEGER DEFAULT 0"),
            ("proxima_tentativa", "TIMESTAMP"),
        ),
    )
    await _ensure_columns(db, "whatsapp_contacts", (("owner_agent_id", "INTEGER"),))
    await _ensure_columns(db, "sessions", (("last_seen", "TIMESTAMP"),))
    await _ensure_columns(
        db,
        "chamadas",
        (("atendida_em", "TIMESTAMP"), ("causa_erro", "TEXT")),
    )
    await _ensure_columns(
        db,
        "campaigns",
        (
            ("started_at", "TIMESTAMP"),
            ("active_elapsed_seconds", "INTEGER DEFAULT 0"),
            ("active_since", "TIMESTAMP"),
        ),
    )

    await db.execute(
        "UPDATE campaigns SET started_at = CURRENT_TIMESTAMP "
        "WHERE status = 'running' AND started_at IS NULL"
    )
    await db.execute(
        "UPDATE campaigns SET active_since = started_at "
        "WHERE status = 'running' AND active_since IS NULL AND started_at IS NOT NULL"
    )
    await db.execute(
        "CREATE INDEX IF NOT EXISTS idx_contacts_campaign_status "
        "ON contacts(campaign_id, status)"
    )
    await db.execute(
        "CREATE INDEX IF NOT EXISTS idx_contacts_pending_dial "
        "ON contacts(campaign_id, status, tentativas, proxima_tentativa)"
    )
    await db.execute(
        "CREATE INDEX IF NOT EXISTS idx_chamadas_campaign ON chamadas(campanha_id)"
    )
    await db.execute("CREATE INDEX IF NOT EXISTS idx_sessions_created ON sessions(created_at)")
    await db.execute(
        "CREATE INDEX IF NOT EXISTS idx_bridge_cleanup_runs_started "
        "ON bridge_cleanup_runs(iniciada_em)"
    )
    for key, value in (
        ("RECYCLE_MAX_TENTATIVAS", os.getenv("RECYCLE_MAX_TENTATIVAS", "3")),
        ("RECYCLE_COOLDOWN_HOURS", os.getenv("RECYCLE_COOLDOWN_HOURS", "2")),
    ):
        await db.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
            (key, str(value)),
        )


async def _migration_2(db: aiosqlite.Connection) -> None:
    """Escala opcional por campanha (agentes dedicados).

    A tabela nasce vazia de propósito: campanha sem linha aqui continua
    usando a escala global (`AGENTES_ATIVOS`), exatamente como antes desta
    migração. Nenhuma campanha existente muda de comportamento.
    """
    await db.execute(
        """
        CREATE TABLE IF NOT EXISTS campaign_agents (
            campaign_id INTEGER NOT NULL,
            agent_id    INTEGER NOT NULL,
            created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (campaign_id, agent_id),
            FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
            FOREIGN KEY (agent_id) REFERENCES agentes(id)
        )
        """
    )
    await db.execute(
        "CREATE INDEX IF NOT EXISTS idx_campaign_agents_agent "
        "ON campaign_agents(agent_id)"
    )


async def _migration_3(db: aiosqlite.Connection) -> None:
    """Índice de leitura para relatórios por período; não altera chamadas."""
    await db.execute(
        "CREATE INDEX IF NOT EXISTS idx_chamadas_iniciada_em ON chamadas(iniciada_em)"
    )


async def _migration_4(db: aiosqlite.Connection) -> None:
    """Registra a disposição manual antes do desligamento da chamada."""
    await _ensure_columns(
        db,
        "chamadas",
        (
            ("disposicao_manual", "TEXT"),
            ("disposicao_em", "TIMESTAMP"),
        ),
    )


async def _migration_5(db: aiosqlite.Connection) -> None:
    """Bloqueio de campanha: só o superadmin pode travar/destravar.

    Campanha travada não pode ser iniciada, pausada, parada, editada,
    excluída, reciclada ou ter contatos/agentes alterados por um gerente.
    Não afeta o fluxo de discagem/roteamento de uma campanha já em execução.
    """
    await _ensure_columns(
        db,
        "campaigns",
        (
            ("locked", "INTEGER DEFAULT 0"),
            ("locked_at", "TIMESTAMP"),
        ),
    )


MIGRATIONS: dict[int, Migration] = {
    1: _migration_1,
    2: _migration_2,
    3: _migration_3,
    4: _migration_4,
    5: _migration_5,
}


async def run_migrations(db: aiosqlite.Connection) -> int:
    """Aplica migrações pendentes atomicamente e retorna a versão final."""
    row = await (await db.execute("PRAGMA user_version")).fetchone()
    current = int(row[0])
    if current > SCHEMA_VERSION:
        raise RuntimeError(
            f"banco na versão {current}, superior à suportada {SCHEMA_VERSION}"
        )

    for version in range(current + 1, SCHEMA_VERSION + 1):
        migration = MIGRATIONS.get(version)
        if migration is None:
            raise RuntimeError(f"migração obrigatória ausente para versão {version}")
        try:
            await db.execute("BEGIN IMMEDIATE")
            await migration(db)
            await db.execute(f"PRAGMA user_version={version}")
            await db.commit()
        except Exception:
            await db.rollback()
            raise
    return SCHEMA_VERSION
