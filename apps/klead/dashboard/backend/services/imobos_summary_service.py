"""
Resumos operacionais somente leitura v1 para o imobOS Neural (Mobo).
Zero segredos, zero tokens, zero telefones/e-mails/BSUIDs e zero IDs completos de conta.
"""

from __future__ import annotations

import hashlib
import re
import threading
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Callable

import requests

from services.meta_graph_service import (
    META_BASE_URL,
    get_cached_ad_accounts_tree,
)

BRT = timezone(timedelta(hours=-3))
ALLOWED_DATE_PRESETS = {"today", "yesterday", "last_7d", "last_14d", "last_30d"}
_ADS_CACHE_TTL_SECONDS = 120
_ads_summary_cache: dict[tuple[str, str, str, str], tuple[float, dict[str, Any]]] = {}
_ads_summary_lock = threading.Lock()


def clear_ads_summary_cache() -> None:
    with _ads_summary_lock:
        _ads_summary_cache.clear()


def _parse_iso_dt(raw: Any) -> datetime | None:
    text = str(raw or "").strip()
    if not text:
        return None
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _primeiro_nome(raw: Any) -> str:
    clean = str(raw or "").strip()
    if not clean:
        return "Lead"
    first = clean.split()[0]
    # Evita devolver telefone ou e-mail caso o campo nome esteja preenchido errado
    if "@" in first or sum(ch.isdigit() for ch in first) >= 6:
        return "Lead"
    return first[:40]


def _normalize_act_id(raw: Any) -> str:
    val = str(raw or "").strip()
    if not val:
        return ""
    return val if val.startswith("act_") else f"act_{val}"


def _mask_ad_account(act_id: str) -> str:
    digits = re.sub(r"\D+", "", str(act_id or ""))
    if len(digits) >= 4:
        return f"…{digits[-4:]}"
    return "…" if digits else ""


def _sanitize_error(msg: Any, secrets: list[str] | None = None) -> str:
    out = str(msg or "erro")
    for s in secrets or []:
        if s and len(s) >= 6:
            out = out.replace(s, "[redacted]")
    out = re.sub(r"EAA[0-9A-Za-z_-]{10,}", "[redacted]", out)
    out = re.sub(r"AIza[0-9A-Za-z_-]{10,}", "[redacted]", out)
    return out[:220]


def _safe_float(val: Any) -> float:
    try:
        return float(val or 0.0)
    except (TypeError, ValueError):
        return 0.0


def _safe_int(val: Any) -> int:
    try:
        return int(float(val or 0))
    except (TypeError, ValueError):
        return 0


def _is_unassigned(lead: dict[str, Any]) -> bool:
    return not str(lead.get("assigned_to") or "").strip() and str(
        lead.get("assignment_status") or "unassigned"
    ).strip() != "assigned"


def build_leads_summary(
    leads: list[dict[str, Any]],
    columns: list[dict[str, Any]],
    hours: int = 24,
    instance_id: str = "",
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Agrega contagem de leads novos sem expor PII (telefone, e-mail, BSUID)."""
    clamped_hours = max(1, min(168, int(hours or 24)))
    ref_utc = (now_utc or datetime.now(timezone.utc)).astimezone(timezone.utc)
    ref_brt = ref_utc.astimezone(BRT)
    hoje_inicio_utc = datetime(ref_brt.year, ref_brt.month, ref_brt.day, tzinfo=BRT).astimezone(timezone.utc)
    janela_inicio_utc = ref_utc - timedelta(hours=clamped_hours)

    inst_filter = str(instance_id or "").strip()
    col_names = {str(c.get("id") or ""): str(c.get("name") or "") for c in (columns or [])}

    scoped = [
        l for l in (leads or [])
        if isinstance(l, dict) and (not inst_filter or str(l.get("instancia_id") or "") == inst_filter)
    ]

    novos_hoje = 0
    novos_periodo = 0
    sem_atribuicao_periodo = 0
    total_sem_atribuicao = 0
    por_instancia_map: dict[str, dict[str, Any]] = {}
    por_origem: dict[str, int] = {}
    por_coluna_map: dict[str, dict[str, Any]] = {}
    recentes_raw: list[tuple[datetime, dict[str, Any]]] = []

    for lead in scoped:
        inst = str(lead.get("instancia_id") or "geral").strip() or "geral"
        inst_bucket = por_instancia_map.setdefault(
            inst,
            {"instancia_id": inst, "novos_hoje": 0, "novos_periodo": 0, "total": 0},
        )
        inst_bucket["total"] += 1

        unassigned = _is_unassigned(lead)
        if unassigned:
            total_sem_atribuicao += 1

        created_dt = _parse_iso_dt(lead.get("created_at"))
        in_today = bool(created_dt and created_dt >= hoje_inicio_utc)
        in_window = bool(created_dt and created_dt >= janela_inicio_utc)

        if in_today:
            novos_hoje += 1
            inst_bucket["novos_hoje"] += 1
        if in_window:
            novos_periodo += 1
            inst_bucket["novos_periodo"] += 1
            if unassigned:
                sem_atribuicao_periodo += 1
            origem = str(lead.get("origem") or "desconhecida").strip() or "desconhecida"
            por_origem[origem] = por_origem.get(origem, 0) + 1
            col_id = str(lead.get("coluna_id") or "").strip()
            col_nome = col_names.get(col_id) or (col_id if col_id else "Sem coluna")
            cb = por_coluna_map.setdefault(
                col_id or "sem_coluna",
                {"coluna_id": col_id, "nome": col_nome, "count": 0},
            )
            cb["count"] += 1
            if created_dt is not None:
                recentes_raw.append((created_dt, lead))

    recentes_raw.sort(key=lambda item: item[0], reverse=True)
    recentes = []
    for dt, lead in recentes_raw[:5]:
        col_id = str(lead.get("coluna_id") or "").strip()
        recentes.append(
            {
                "primeiro_nome": _primeiro_nome(lead.get("nome")),
                "instancia_id": str(lead.get("instancia_id") or ""),
                "origem": str(lead.get("origem") or ""),
                "campanha": str(lead.get("campanha") or "")[:80],
                "coluna": col_names.get(col_id) or col_id,
                "criado_em": dt.isoformat(),
                "score": lead.get("score"),
                "assignment_status": str(lead.get("assignment_status") or "unassigned"),
            }
        )

    por_instancia = sorted(
        por_instancia_map.values(),
        key=lambda x: (x["novos_periodo"], x["novos_hoje"], x["total"]),
        reverse=True,
    )
    por_coluna = sorted(por_coluna_map.values(), key=lambda x: x["count"], reverse=True)

    alertas: list[str] = []
    if sem_atribuicao_periodo > 0:
        alertas.append(
            f"Há {sem_atribuicao_periodo} lead(s) novo(s) nas últimas {clamped_hours}h aguardando atribuição."
        )

    return {
        "contract_version": "1.0.0",
        "module": "klead",
        "observed_at": ref_utc.isoformat(),
        "timezone": "America/Sao_Paulo",
        "hours": clamped_hours,
        "instancia_filtro": inst_filter or None,
        "novos_hoje": novos_hoje,
        "novos_periodo": novos_periodo,
        "sem_atribuicao_periodo": sem_atribuicao_periodo,
        "total_sem_atribuicao": total_sem_atribuicao,
        "total_leads": len(scoped),
        "por_instancia": por_instancia,
        "por_origem": por_origem,
        "por_coluna": por_coluna,
        "recentes": recentes,
        "alertas": alertas,
    }


def fetch_ad_level_insights(ad_account: str, token: str, date_preset: str) -> list[dict[str, Any]]:
    """Consulta insights ativos em nível de anúncio na Graph API."""
    safe_preset = date_preset if date_preset in ALLOWED_DATE_PRESETS else "last_7d"
    norm_account = _normalize_act_id(ad_account)
    resp = requests.get(
        f"{META_BASE_URL}/{norm_account}/insights",
        params={
            "fields": (
                "ad_id,ad_name,adset_name,campaign_name,"
                "impressions,clicks,spend,actions,cpm,cpc,reach,frequency,quality_ranking"
            ),
            "date_preset": safe_preset,
            "level": "ad",
            "filtering": (
                '[{"field":"campaign.effective_status","operator":"IN","value":["ACTIVE"]},'
                '{"field":"adset.effective_status","operator":"IN","value":["ACTIVE"]},'
                '{"field":"ad.effective_status","operator":"IN","value":["ACTIVE"]}]'
            ),
            "access_token": token,
            "limit": 200,
        },
        timeout=15,
    )
    if resp.status_code != 200:
        raise RuntimeError(_sanitize_error(f"Meta API HTTP {resp.status_code}: {resp.text[:160]}", [token]))

    raw_rows = resp.json().get("data", []) or []
    ads: list[dict[str, Any]] = []
    for row in raw_rows:
        actions = row.get("actions") or []
        leads = next((_safe_int(a.get("value")) for a in actions if a.get("action_type") == "lead"), 0)
        spend = round(_safe_float(row.get("spend")), 2)
        clicks = _safe_int(row.get("clicks"))
        impressions = _safe_int(row.get("impressions"))
        ctr = round((clicks / impressions) * 100, 2) if impressions > 0 else 0.0
        cpl = round(spend / leads, 2) if leads > 0 else None
        ads.append(
            {
                "ad_id": str(row.get("ad_id") or ""),
                "ad_name": str(row.get("ad_name") or "")[:120],
                "adset_name": str(row.get("adset_name") or "")[:120],
                "campaign_name": str(row.get("campaign_name") or "")[:120],
                "impressions": impressions,
                "reach": _safe_int(row.get("reach")),
                "frequency": round(_safe_float(row.get("frequency")), 2),
                "quality_ranking": str(row.get("quality_ranking") or ""),
                "clicks": clicks,
                "spend": spend,
                "leads": leads,
                "cpm": round(_safe_float(row.get("cpm")), 2),
                "cpc": round(_safe_float(row.get("cpc")), 2),
                "ctr": ctr,
                "cpl": cpl,
            }
        )
    return ads


def rank_ads_performance(ads: list[dict[str, Any]]) -> dict[str, Any]:
    """Classifica os anúncios ativos e gera alertas objetivos de performance."""
    rows = list(ads or [])
    total_spend = round(sum(_safe_float(a.get("spend")) for a in rows), 2)
    total_leads = sum(_safe_int(a.get("leads")) for a in rows)
    total_clicks = sum(_safe_int(a.get("clicks")) for a in rows)
    avg_cpl = round(total_spend / total_leads, 2) if total_leads > 0 else None

    com_lead = [a for a in rows if _safe_int(a.get("leads")) > 0]
    sem_lead = [a for a in rows if _safe_int(a.get("leads")) == 0]

    def _lead_sort_key(a: dict[str, Any]):
        cpl_val = a.get("cpl")
        if cpl_val is None:
            leads_val = _safe_int(a.get("leads"))
            cpl_val = (_safe_float(a.get("spend")) / leads_val) if leads_val > 0 else float("inf")
        return (float(cpl_val), -_safe_int(a.get("leads")), -_safe_float(a.get("ctr")))

    com_lead_sorted = sorted(com_lead, key=_lead_sort_key)
    sem_lead_sorted = sorted(
        sem_lead,
        key=lambda a: (-_safe_int(a.get("clicks")), -_safe_float(a.get("ctr")), _safe_float(a.get("spend"))),
    )
    ordenados = com_lead_sorted + sem_lead_sorted

    melhor_anuncio: dict[str, Any] | None = None
    if com_lead_sorted:
        best = dict(com_lead_sorted[0])
        best["sem_leads_ainda"] = False
        melhor_anuncio = best
    elif sem_lead_sorted:
        best = dict(sem_lead_sorted[0])
        best["sem_leads_ainda"] = True
        melhor_anuncio = best

    pior_anuncio_alerta: dict[str, Any] | None = None
    gastando_sem_lead = sorted(
        [a for a in sem_lead if _safe_float(a.get("spend")) >= 30.0],
        key=lambda a: -_safe_float(a.get("spend")),
    )
    if gastando_sem_lead:
        worst = dict(gastando_sem_lead[0])
        worst["motivo"] = "spend_sem_lead"
        pior_anuncio_alerta = worst
    elif len(com_lead_sorted) >= 2 and avg_cpl is not None and avg_cpl > 0:
        highest = com_lead_sorted[-1]
        h_cpl = _safe_float(highest.get("cpl"))
        if h_cpl > 1.8 * avg_cpl:
            worst = dict(highest)
            worst["motivo"] = "cpl_acima_da_media"
            pior_anuncio_alerta = worst

    alertas: list[str] = []
    if melhor_anuncio:
        if melhor_anuncio.get("sem_leads_ainda"):
            alertas.append(
                f"Nenhum lead registrado nos anúncios ativos no período. "
                f"Maior engajamento: '{melhor_anuncio.get('ad_name')}' com {melhor_anuncio.get('clicks')} clique(s)."
            )
        else:
            cpl_txt = (
                f"R$ {melhor_anuncio.get('cpl'):.2f}".replace(".", ",")
                if melhor_anuncio.get("cpl") is not None
                else "n/d"
            )
            alertas.append(
                f"Melhor anúncio: '{melhor_anuncio.get('ad_name')}' com "
                f"{melhor_anuncio.get('leads')} lead(s) a CPL {cpl_txt}."
            )
    if pior_anuncio_alerta:
        if pior_anuncio_alerta.get("motivo") == "spend_sem_lead":
            spend_txt = f"R$ {_safe_float(pior_anuncio_alerta.get('spend')):.2f}".replace(".", ",")
            alertas.append(
                f"Atenção: anúncio '{pior_anuncio_alerta.get('ad_name')}' gastou {spend_txt} sem gerar leads no período."
            )
        else:
            cpl_txt = f"R$ {_safe_float(pior_anuncio_alerta.get('cpl')):.2f}".replace(".", ",")
            avg_txt = f"R$ {avg_cpl:.2f}".replace(".", ",") if avg_cpl is not None else "n/d"
            alertas.append(
                f"Atenção: anúncio '{pior_anuncio_alerta.get('ad_name')}' está com CPL {cpl_txt} (média {avg_txt})."
            )

    return {
        "totais": {
            "anuncios_ativos": len(rows),
            "total_spend": total_spend,
            "total_leads": total_leads,
            "total_clicks": total_clicks,
            "avg_cpl": avg_cpl,
        },
        "melhor_anuncio": melhor_anuncio,
        "pior_anuncio_alerta": pior_anuncio_alerta,
        "top_anuncios": ordenados[:5],
        "alertas": alertas,
    }


def _find_first_active_account(instance_id: str, token: str) -> str:
    ok, businesses, _allowed, _err = get_cached_ad_accounts_tree(instance_id, token)
    if not ok:
        return ""
    for biz in businesses or []:
        for acc in biz.get("ad_accounts") or biz.get("accounts") or []:
            acc_id = _normalize_act_id(acc.get("id") or acc.get("account_id"))
            if acc_id:
                return acc_id
    return ""


def build_ads_summary(
    instances_snapshot: dict[str, dict[str, Any]],
    date_preset: str = "last_7d",
    instance_id: str = "",
    fetcher: Callable[[str, str, str], list[dict[str, Any]]] | None = None,
    account_resolver: Callable[[str, str], str] | None = None,
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Retorna ranking de performance dos anúncios ativos sem expor tokens ou IDs completos."""
    safe_preset = date_preset if date_preset in ALLOWED_DATE_PRESETS else "last_7d"
    ref_utc = (now_utc or datetime.now(timezone.utc)).astimezone(timezone.utc)
    inst_filter = str(instance_id or "").strip()

    chosen_id = ""
    chosen_inst: dict[str, Any] | None = None
    if inst_filter:
        cand = instances_snapshot.get(inst_filter)
        if cand and str(cand.get("meta_token") or "").strip():
            chosen_id = inst_filter
            chosen_inst = cand
    else:
        # Prioriza instância com token + conta de anúncios preenchida
        for iid, cfg in instances_snapshot.items():
            if not isinstance(cfg, dict):
                continue
            if str(cfg.get("meta_token") or "").strip() and str(cfg.get("meta_ad_account_id") or "").strip():
                chosen_id = iid
                chosen_inst = cfg
                break
        if chosen_inst is None:
            for iid, cfg in instances_snapshot.items():
                if not isinstance(cfg, dict):
                    continue
                if str(cfg.get("meta_token") or "").strip():
                    chosen_id = iid
                    chosen_inst = cfg
                    break

    if not chosen_inst:
        return {
            "contract_version": "1.0.0",
            "module": "klead",
            "observed_at": ref_utc.isoformat(),
            "configurado": False,
            "disponivel": True,
            "date_preset": safe_preset,
            "instancia_id": None,
            "ad_account_masked": None,
            "motivo": "Nenhuma instância com Meta Ads configurado no CRM.",
            "totais": {"anuncios_ativos": 0, "total_spend": 0.0, "total_leads": 0, "total_clicks": 0, "avg_cpl": None},
            "melhor_anuncio": None,
            "pior_anuncio_alerta": None,
            "top_anuncios": [],
            "alertas": [],
        }

    token = str(chosen_inst.get("meta_token") or "").strip()
    ad_account = _normalize_act_id(chosen_inst.get("meta_ad_account_id"))
    if not ad_account:
        resolver = account_resolver or _find_first_active_account
        try:
            ad_account = _normalize_act_id(resolver(chosen_id, token))
        except Exception:
            ad_account = ""

    if not ad_account:
        return {
            "contract_version": "1.0.0",
            "module": "klead",
            "observed_at": ref_utc.isoformat(),
            "configurado": False,
            "disponivel": True,
            "date_preset": safe_preset,
            "instancia_id": chosen_id,
            "ad_account_masked": None,
            "motivo": "Token Meta salvo, mas nenhuma conta de anúncios vinculada foi encontrada.",
            "totais": {"anuncios_ativos": 0, "total_spend": 0.0, "total_leads": 0, "total_clicks": 0, "avg_cpl": None},
            "melhor_anuncio": None,
            "pior_anuncio_alerta": None,
            "top_anuncios": [],
            "alertas": ["Vincule uma conta de anúncios Meta nas credenciais do CRM."],
        }

    token_fp = hashlib.sha256(token.encode("utf-8")).hexdigest()[:12]
    cache_key = (chosen_id, ad_account, safe_preset, token_fp)
    now_mono = time.monotonic()

    if fetcher is None:
        with _ads_summary_lock:
            cached = _ads_summary_cache.get(cache_key)
            if cached and (now_mono - cached[0]) < _ADS_CACHE_TTL_SECONDS:
                return dict(cached[1])

    run_fetch = fetcher or fetch_ad_level_insights
    try:
        ads = run_fetch(ad_account, token, safe_preset)
        ranked = rank_ads_performance(ads)
        payload: dict[str, Any] = {
            "contract_version": "1.0.0",
            "module": "klead",
            "observed_at": ref_utc.isoformat(),
            "configurado": True,
            "disponivel": True,
            "date_preset": safe_preset,
            "instancia_id": chosen_id,
            "ad_account_masked": _mask_ad_account(ad_account),
            **ranked,
        }
        if fetcher is None:
            with _ads_summary_lock:
                _ads_summary_cache[cache_key] = (now_mono, payload)
        return payload
    except Exception as exc:
        return {
            "contract_version": "1.0.0",
            "module": "klead",
            "observed_at": ref_utc.isoformat(),
            "configurado": True,
            "disponivel": False,
            "date_preset": safe_preset,
            "instancia_id": chosen_id,
            "ad_account_masked": _mask_ad_account(ad_account),
            "erro": _sanitize_error(exc, [token, ad_account]),
            "totais": {"anuncios_ativos": 0, "total_spend": 0.0, "total_leads": 0, "total_clicks": 0, "avg_cpl": None},
            "melhor_anuncio": None,
            "pior_anuncio_alerta": None,
            "top_anuncios": [],
            "alertas": ["Não foi possível consultar a Meta API agora. Verifique o token no CRM."],
        }
