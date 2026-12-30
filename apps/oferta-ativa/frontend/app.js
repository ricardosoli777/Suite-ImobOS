// Detecta automaticamente o host — funciona em localhost e no domínio
const IS_SECURE = location.protocol === 'https:';
const API = `${location.protocol}//${location.host}`;
const WS_URL = `${IS_SECURE ? 'wss' : 'ws'}://${location.host}/events-ws`;
let ws = null;
let allContacts = [];
let activeCampaignId = null;
let sessionCount = 0;
let activeTestChannelId = null;
let activeTestChannelSlot = null;
let campaignListRefreshTimer = null;
const campaignMetricsCache = new Map();

function refreshCampaignListSoon() {
  clearTimeout(campaignListRefreshTimer);
  campaignListRefreshTimer = setTimeout(() => loadCampaigns(), 250);
}

// ─── WebSocket ───────────────────────────────────────────────────────────────

function connectWS() {
  ws = new WebSocket(WS_URL);

  ws.onopen = () => {
    setWS(true);
  };

  ws.onclose = () => {
    setWS(false);
    setTimeout(connectWS, 3000);
  };

  ws.onmessage = (evt) => {
    const data = JSON.parse(evt.data);
    handleEvent(data);
  };
}

function setWS(on) {
  const dot  = document.getElementById('ws-dot');
  const txt  = document.getElementById('ws-status');
  if (dot) dot.className = 'ws-dot ' + (on ? 'on' : 'off');
  if (txt) txt.textContent = on ? 'Sistema conectado' : 'Sistema desconectado';
}

// ─── Eventos ─────────────────────────────────────────────────────────────────

function handleEvent(data) {
  if (data.event === 'init') {
    if (Array.isArray(data.agents)) applyAgentesTotal(data.agents.length);
    if (typeof data.agentes_ativos === 'number') applyAgentesAtivos(data.agentes_ativos);
    return;
  }
  if (data.event === 'agentes_ativos_changed') { applyAgentesAtivos(data.agentes_ativos); return; }
  if (data.event === 'agent_created' || data.event === 'agent_deleted') {
    refreshAgentesTotal();
    return;
  }

  if (data.event === 'calling') {
    refreshActiveCallsBadge();
    sessionCount++;
    const sessionCounter = document.getElementById('cb-count');
    if (sessionCounter) sessionCounter.textContent = sessionCount;
    showCallingBanner(data.name, data.phone);
    addLogItem(data.contact_id, data.name, data.phone, 'calling');
    if (activeCampaignId === data.campaign_id) {
      const contact = allContacts.find(item => item.id === data.contact_id);
      if (contact) {
        contact.status = 'calling';
        contact.called_at = new Date().toISOString();
        contact.tentativas = Number(contact.tentativas || 0) + 1;
      }
      updateStat('pending', -1);
      updateStat('calling', 1);
      renderFilteredContacts();
      updateLiveDialingIndicator(data.contact_id, data.name, data.phone);
      loadMetricas(activeCampaignId);
    }
    return;
  }

  if (data.event === 'call_ended') {
    refreshActiveCallsBadge();
    hideCallingBanner();
    updateLogItem(data.contact_id, data.result);
    const contact = allContacts.find(item => item.id === data.contact_id);
    if (contact) {
      updateStat('calling', -1);
      updateStat(data.result, 1);
      setContactStatus(data.contact_id, data.result);
      clearLiveDialingIndicator(data.contact_id);
    }
    if (activeCampaignId && contact) campaignMetricsCache.delete(activeCampaignId);
    refreshCampaignListSoon();
    if (activeCampaignId && contact) loadMetricas(activeCampaignId); // atualiza discadas/atendidas/não atendidas sozinho
    return;
  }

  if (data.event === 'waiting') {
    showWaiting(data.seconds);
    return;
  }

  if (data.event === 'campaign_finished') {
    hideCallingBanner();
    stopWaiting();
    loadCampaigns();
    return;
  }

  if (data.event === 'campaign_renamed') {
    const el = document.getElementById(`cs-name-${data.campaign_id}`);
    if (el) el.textContent = data.name;
    return;
  }

  if (data.event === 'campaign_agents_changed') {
    refreshCampaignListSoon();
    return;
  }

  if (data.event === 'campaign_locked' || data.event === 'campaign_unlocked') {
    refreshCampaignListSoon();
    return;
  }

  if (data.event === 'campaign_paused_by_agent' || data.event === 'campaign_resumed_by_agent') {
    // O atendente pausou/retomou pelo softphone — reflete no dashboard sem
    // precisar de F5. O botão pausar/retomar do atendente é o mesmo da
    // campanha (escala dedicada de 1 atendente por campanha).
    refreshCampaignListSoon();
    return;
  }
}

// ─── Calling Banner ───────────────────────────────────────────────────────────

function showCallingBanner(name, phone) {
  const banner = document.getElementById('calling-banner');
  if (!banner) return;
  const nameEl = document.getElementById('cb-name');
  const phoneEl = document.getElementById('cb-phone');
  if (nameEl) nameEl.textContent = name || 'Desconhecido';
  if (phoneEl) phoneEl.textContent = fmtPhone(phone);
  banner.classList.add('active');
}

function hideCallingBanner() {
  const banner = document.getElementById('calling-banner');
  if (banner) banner.classList.remove('active');
  stopWaiting();
}

// ─── Waiting countdown ────────────────────────────────────────────────────────

let waitInterval = null;

function showWaiting(seconds) {
  const box = document.getElementById('waiting-box');
  const cd  = document.getElementById('waiting-countdown');
  const banner = document.getElementById('calling-banner');
  if (!box || !cd || !banner) return;
  banner.classList.add('active');
  box.style.display = 'block';

  let remaining = seconds;
  cd.textContent = remaining;

  clearInterval(waitInterval);
  waitInterval = setInterval(() => {
    remaining--;
    if (remaining <= 0) { clearInterval(waitInterval); return; }
    cd.textContent = remaining;
  }, 1000);
}

function stopWaiting() {
  clearInterval(waitInterval);
  const box = document.getElementById('waiting-box');
  if (box) box.style.display = 'none';
}

// ─── Log de acionamentos ─────────────────────────────────────────────────────

const logItems = {}; // contact_id → element
const APP_TIME_ZONE = 'America/Sao_Paulo';

// O SQLite devolve CURRENT_TIMESTAMP em UTC no formato "YYYY-MM-DD HH:mm:ss",
// sem o sufixo Z. O backend também pode enviar ISO sem offset. Sem explicitar
// UTC, o navegador interpreta esses valores como hora local e exibe +3h.
function parseBackendUtcDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text);
  const normalized = text.includes(' ') ? text.replace(' ', 'T') : text;
  const date = new Date(hasTimezone ? normalized : `${normalized}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatBackendTime(value) {
  const date = parseBackendUtcDate(value);
  if (!date) return '—';
  return date.toLocaleTimeString('pt-BR', { timeZone: APP_TIME_ZONE });
}

function addLogItem(id, name, phone, status) {
  const list = document.getElementById('log-list');

  // Remove estado vazio
  const empty = list.querySelector('.empty-state');
  if (empty) empty.remove();

  const icon = statusIcon(status);
  const div = document.createElement('div');
  div.className = 'log-item';
  div.id = `log-${id}`;
  div.innerHTML = `
    <div class="log-phone-icon ${status}">${icon}</div>
    <div>
      <div class="log-name">${escapeHtml(name || 'Desconhecido')}</div>
      <div class="log-phone">${fmtPhone(phone)}</div>
    </div>
    <div class="log-time">${new Date().toLocaleTimeString('pt-BR', { timeZone: APP_TIME_ZONE })}</div>
  `;
  list.insertBefore(div, list.firstChild);
  logItems[id] = div;
}

function updateLogItem(id, result) {
  const el = logItems[id];
  if (!el) return;
  const iconEl = el.querySelector('.log-phone-icon');
  iconEl.className = `log-phone-icon ${result}`;
  iconEl.textContent = statusIcon(result);
}

function clearLog() {
  document.getElementById('log-list').innerHTML =
    '<div class="empty-state"><div class="icon">📋</div><p>Nenhuma chamada ainda</p></div>';
  Object.keys(logItems).forEach(k => delete logItems[k]);
  sessionCount = 0;
  const sessionCounter = document.getElementById('cb-count');
  if (sessionCounter) sessionCounter.textContent = '0';
}

function statusIcon(s) {
  return { calling: '', answered: '✅', no_answer: '❌', pending: '⏳', error: '⚠️' }[s] || '';
}

// ─── Stats ───────────────────────────────────────────────────────────────────

function updateStat(key, delta) {
  const el = document.getElementById(`st-${key}`);
  if (el && delta !== 0) el.textContent = Math.max(0, parseInt(el.textContent || '0') + delta);
  const el2 = document.getElementById(`st-${key}-wa`);
  if (el2 && delta !== 0) el2.textContent = Math.max(0, parseInt(el2.textContent || '0') + delta);
}

function setStats(stats) {
  const total = Object.values(stats).reduce((a, b) => a + b, 0);
  const map = { 'st-total': total, 'st-pending': stats.pending || 0, 'st-answered': stats.atendeu || 0, 'st-no_answer': stats.no_answer || 0 };
  for (const [id, val] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
    const el2 = document.getElementById(id + '-wa');
    if (el2) el2.textContent = val;
  }
}

function applyAgentesTotal(total, sipTrunkChannels) {
  const el = document.getElementById('agentes-total');
  if (el) el.textContent = total;
  const range = document.getElementById('agentes-ativos-range');
  if (range) range.max = Math.min(total, sipTrunkChannels || total);
  const hint = document.getElementById('agentes-ativos-hint');
  if (hint) hint.textContent = sipTrunkChannels ? `Limitado a ${sipTrunkChannels} pelo trunk SIP contratado (Configurações).` : '';
}

function applyAgentesAtivos(n) {
  const range = document.getElementById('agentes-ativos-range');
  const val = document.getElementById('agentes-ativos-val');
  if (range) range.value = n;
  if (val) val.textContent = n;
}

async function refreshAgentesTotal() {
  try {
    const res = await fetch(`${API}/agentes/ativos`);
    const data = await res.json();
    applyAgentesTotal(data.total_agentes, data.sip_trunk_channels);
    applyAgentesAtivos(data.agentes_ativos);
  } catch (e) { /* ignora — WS reconecta e reenvia init */ }
}

async function setAgentesAtivos(n) {
  const res = await fetch(`${API}/agentes/ativos/${n}`, { method: 'POST', headers: adminHeaders() });
  const data = await res.json();
  if (data.error) {
    alert('Só o administrador pode mudar isso. Clique em ⚙ e faça login primeiro.');
    refreshAgentesTotal(); // desfaz o arrasto do slider na tela
  }
}

// ─── Campanhas ───────────────────────────────────────────────────────────────

// O backend guarda sessão em memória — todo deploy/restart derruba os
// tokens ativos sem avisar. Se uma chamada autenticada voltar "Não
// autorizado" mas a gente tinha um token salvo, é sessão morta: desloga
// e pede login de novo em vez de falhar calado.
function handleAuthError(data) {
  if (data && data.error === 'Não autorizado' && isAuthenticated) {
    adminLogout();
    alert('Sua sessão expirou (o servidor foi atualizado). Faça login de novo em ⚙.');
    return true;
  }
  return false;
}

async function loadCampaigns() {
  const res  = await fetch(`${API}/campaigns`, { headers: adminHeaders() });
  const data = await res.json();
  if (handleAuthError(data)) return;
  if (!Array.isArray(data)) return; // não autorizado (corretor não vê campanhas)

  const campaigns = await Promise.all(data.map(async (campaign) => {
    let metricas = campaignMetricsCache.get(campaign.id);
    if (!metricas) {
      try {
        const response = await fetch(`${API}/campaigns/${campaign.id}/metricas`, { headers: adminHeaders() });
        const payload = await response.json();
        if (!payload.error) campaignMetricsCache.set(campaign.id, metricas = payload);
      } catch (_) { /* mantém a tabela disponível */ }
    }
    return { ...campaign, metricas };
  }));
  renderSidebarCampaigns(campaigns);
  renderMainCampaigns(campaigns);
}

function renderSidebarCampaigns(data) {
  const list = document.getElementById('camp-sidebar-list');

  if (!data.length) {
    list.innerHTML = '<div style="color:var(--muted);font-size:12px;text-align:center;padding:12px 0;">Nenhuma campanha</div>';
    return;
  }

  list.innerHTML = data.map(c => {
    const s     = c.stats || {};
    const total = Object.values(s).reduce((a, b) => a + b, 0);
    const done  = (s.atendeu || 0) + (s.no_answer || 0) + (s.error || 0);
    const pct   = total ? Math.round((done / total) * 100) : 0;
    const isActive = activeCampaignId === c.id;
    const restrictForGerente = !!c.locked && !isSuperAdmin;

    const safeName = escapeHtml(c.name);
    const nameArg = encodeURIComponent(c.name || '');
    return `
      <div class="camp-sidebar-item ${isActive ? 'active-camp' : ''}"
           id="cs-item-${c.id}"
            onclick="showContacts(${c.id},decodeURIComponent('${nameArg}'))">
        <div class="camp-sidebar-top">
          <span class="camp-sidebar-name" id="cs-name-${c.id}">${safeName}</span>
          ${c.locked ? '<span title="Campanha bloqueada pelo superadmin">🔒</span>' : ''}
          <input class="camp-sidebar-name-input" id="cs-input-${c.id}"
                 style="display:none;" value="${safeName}"
                 onclick="event.stopPropagation()"
                 onkeydown="if(event.key==='Enter') saveCampaignName(${c.id})">
          <div class="camp-sidebar-acts" onclick="event.stopPropagation()">
            <button class="icon-btn" id="cs-edit-${c.id}" ${restrictForGerente ? 'disabled' : ''}
                    title="Editar" onclick="editCampaignName(${c.id})">✏️</button>
            <button class="icon-btn save-btn" id="cs-save-${c.id}"
                    style="display:none;" title="Salvar"
                    onclick="saveCampaignName(${c.id})">✓</button>
            <button class="icon-btn del-btn" ${restrictForGerente ? 'disabled' : ''}
                    title="Excluir" onclick="deleteCampaign(${c.id})">🗑</button>
          </div>
        </div>
        <div class="camp-sidebar-meta">
          <span class="camp-mini-badge ${c.status}">${statusLabel(c.status)}</span>
          <span class="camp-mini-count">${total} contatos</span>
          <div class="camp-mini-bar">
            <div class="camp-mini-bar-fill" style="width:${pct}%"></div>
          </div>
          <span style="font-size:10px;color:var(--muted)">${pct}%</span>
        </div>
      </div>`;
  }).join('');
}

function renderMainCampaigns(data) {
  const tbody = document.getElementById('camp-body');
  const sidebarTable = document.getElementById('sidebar-camp-table');

  if (!data.length) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="icon">📂</div><p>Nenhuma campanha ainda</p></div></td></tr>`;
    if (sidebarTable) sidebarTable.innerHTML = '<div style="color:var(--muted);font-size:12px;text-align:center;padding:12px 0;">Nenhuma campanha</div>';
    return;
  }

  if (tbody) {
    tbody.innerHTML = data.map(c => {
      const s = c.stats || {}; const total = Object.values(s).reduce((a, b) => a + b, 0);
      const metricas = c.metricas || {};
      const atendidas = Number.isFinite(metricas.atendidas) ? metricas.atendidas : (s.atendeu || 0);
      const naoAtendidas = Number.isFinite(metricas.nao_atendidas) ? metricas.nao_atendidas : (s.no_answer || 0);
      const done = (s.atendeu || 0) + (s.no_answer || 0) + (s.error || 0);
      const pct = total ? Math.round((done / total) * 100) : 0;
      const running = c.status === 'running';
      const paused  = c.status === 'paused';
      const jaComecou = total > (s.pending || 0); // já discou pelo menos um contato antes
      const statsJson = JSON.stringify(s).replace(/"/g, '&quot;');

      const isLocked = !!c.locked;
      const restrictForGerente = isLocked && !isSuperAdmin;

      const canIniciar = !jaComecou && !running && !restrictForGerente;
      const canParar    = running && !restrictForGerente;
      const canEncerrar = (running || paused) && !restrictForGerente;
      const canRetomar  = paused && !restrictForGerente;

      const btn = (enabled, cls, onclick, icon, label, title) =>
        `<button class="btn-act ${cls}" ${enabled ? `onclick="${onclick}"` : 'disabled'} title="${title}">${icon} ${label}</button>`;

      const lockButton = isSuperAdmin
        ? `<button class="btn-act" title="${isLocked ? 'Desbloquear campanha' : 'Bloquear campanha (gerente não poderá mais mexer)'}" onclick="${isLocked ? 'unlockCampaign' : 'lockCampaign'}(${c.id})">${isLocked ? '🔒' : '🔓'}</button>`
        : (isLocked ? `<span class="btn-act" style="cursor:default;opacity:.75;" title="Campanha bloqueada pelo superadmin">🔒</span>` : '');

      const safeName = escapeHtml(c.name);
      const nameArg = encodeURIComponent(c.name || '');
      const actionButtons =
        btn(canIniciar, 'start', `startCampaign(${c.id},decodeURIComponent('${nameArg}'),${statsJson})`, '▶', 'Iniciar', 'Começa a discar do primeiro contato') +
        btn(canParar,   'pause', `stopCampaign(${c.id})`,  '⏸', 'Parar', 'Interrompe e permite retomar de onde parou') +
        btn(canEncerrar,'del',   `finishCampaign(${c.id})`,'⏹', 'Encerrar', 'Finaliza a campanha e impede retomá-la diretamente') +
        btn(canRetomar, 'start', `startCampaign(${c.id},decodeURIComponent('${nameArg}'),${statsJson})`, '▶', 'Retomar', 'Continua discando os contatos pendentes');

      const escalaLabel = campaignAgentsLabel(c.agent_ids);
      const escalaTitle = (c.agent_ids && c.agent_ids.length)
        ? 'Esta campanha usa apenas os agentes selecionados. Clique para alterar.'
        : 'Esta campanha usa a escala geral (agentes ativos). Clique para dedicar agentes.';
      return `<tr><td><strong>${safeName}</strong> ${isLocked ? '<span title="Campanha bloqueada pelo superadmin">🔒</span>' : ''}<br><span style="font-size:11px;color:var(--muted)">#${c.id}</span></td><td><span class="badge badge-${c.status}">${statusLabel(c.status)}</span></td><td>${total}</td><td style="color:var(--green);font-weight:700;">${atendidas}</td><td style="color:var(--red);font-weight:700;">${naoAtendidas}</td><td><div style="display:flex;align-items:center;gap:8px;"><div style="flex:1;height:4px;background:var(--border);border-radius:2px;overflow:hidden;"><div style="width:${pct}%;height:100%;background:linear-gradient(90deg,var(--accent),var(--green));border-radius:2px;"></div></div><span style="font-size:11px;color:var(--muted);white-space:nowrap;">${pct}%</span></div></td><td><div class="actions-cell" style="flex-wrap:wrap;">${actionButtons}<button class="btn-act" ${restrictForGerente ? 'disabled' : ''} title="${escalaTitle}" onclick="openCampaignAgents(${c.id},decodeURIComponent('${nameArg}'))">🎧 ${escalaLabel}</button><button class="btn-act" onclick="showContacts(${c.id},decodeURIComponent('${nameArg}'))">📋 Lista</button><button class="btn-act del" ${restrictForGerente ? 'disabled' : ''} onclick="deleteCampaign(${c.id})">🗑</button>${lockButton}</div></td></tr>`;
    }).join('');
  }

  if (sidebarTable) {
    // Sidebar só mostra visão rápida (sem botões — todos os comandos ficam
    // só na tabela principal "Campanhas", pra não duplicar em dois lugares).
    sidebarTable.innerHTML = '<table><thead><tr><th>Nome</th><th>Sts</th><th>Tot</th></tr></thead><tbody>' +
      data.map(c => {
        const s = c.stats || {}; const total = Object.values(s).reduce((a, b) => a + b, 0);
        const nameArg = encodeURIComponent(c.name || '');
        return `<tr style="cursor:pointer;" onclick="showContacts(${c.id},decodeURIComponent('${nameArg}'))"><td><strong>${escapeHtml(c.name)}</strong></td><td><span class="badge badge-${c.status}">${statusLabel(c.status)}</span></td><td>${total}</td></tr>`;
      }).join('') + '</tbody></table>';
  }
}

function statusLabel(s) {
  return { paused: 'Pausada', running: 'Rodando', finished: 'Finalizada', stopped: 'Encerrada' }[s] || s;
}

// ─── Agentes da campanha (escala dedicada) ───────────────────────────────────
// Nenhum agente marcado = campanha usa a escala geral (agentes ativos), que é
// o comportamento padrão do discador.

let campaignAgentsId = null;

function campaignAgentsLabel(agentIds) {
  if (!agentIds || !agentIds.length) return 'Escala geral';
  return agentIds.length === 1 ? '1 agente' : `${agentIds.length} agentes`;
}

async function openCampaignAgents(campaignId, campaignName) {
  campaignAgentsId = campaignId;
  const list   = document.getElementById('ca-list');
  const status = document.getElementById('ca-status');
  const title  = document.getElementById('ca-title');
  if (title) title.textContent = `Agentes — ${campaignName || `Campanha #${campaignId}`}`;
  if (status) status.textContent = '';
  list.innerHTML = '<div style="color:var(--muted);">Carregando…</div>';
  document.getElementById('modal-campaign-agents').classList.add('open');

  try {
    const [agentsRes, escalaRes] = await Promise.all([
      fetch(`${API}/agents`, { headers: adminHeaders() }),
      fetch(`${API}/campaigns/${campaignId}/agentes`, { headers: adminHeaders() }),
    ]);
    const agents = await agentsRes.json();
    const escala = await escalaRes.json();
    if (handleAuthError(agents) || handleAuthError(escala)) return;
    if (!Array.isArray(agents)) { list.innerHTML = '<div style="color:var(--red);">Não autorizado.</div>'; return; }

    // Só posições de atendimento ativáveis podem receber chamada.
    const posicoes = agents.filter(a =>
      a.role === 'atendente' && a.ativo && a.activation_token_created_at);
    if (!posicoes.length) {
      list.innerHTML = '<div style="color:var(--muted);">Nenhuma posição de atendimento cadastrada.</div>';
      return;
    }

    const selecionados = new Set(escala.agent_ids || []);
    const statusIcon = { livre: '🟢 conectado', em_chamada: '🔴 em chamada',
                         pausado: '🟡 pausado', offline: '⚪ offline' };
    list.innerHTML = posicoes.map(a => `
      <label style="display:flex;align-items:center;gap:8px;padding:6px 0;cursor:pointer;border-bottom:1px solid var(--border);">
        <input type="checkbox" class="ca-check" value="${a.id}" ${selecionados.has(a.id) ? 'checked' : ''}>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(a.nome)}</span>
        <span style="font-size:11px;color:var(--muted);white-space:nowrap;">${statusIcon[a.status] || a.status}</span>
      </label>`).join('');
  } catch (e) {
    list.innerHTML = `<div style="color:var(--red);">Erro ao carregar: ${escapeHtml(e.message)}</div>`;
  }
}

function closeCampaignAgents() {
  document.getElementById('modal-campaign-agents').classList.remove('open');
  campaignAgentsId = null;
}

async function persistCampaignAgents(agentIds) {
  const status = document.getElementById('ca-status');
  try {
    const res = await fetch(`${API}/campaigns/${campaignAgentsId}/agentes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify({ agent_ids: agentIds }),
    });
    const data = await res.json();
    if (handleAuthError(data)) return;
    if (data.error) { status.style.color = 'var(--red)'; status.textContent = data.error; return; }
    closeCampaignAgents();
    await loadCampaigns();
  } catch (e) {
    status.style.color = 'var(--red)';
    status.textContent = `Erro ao salvar: ${e.message}`;
  }
}

async function saveCampaignAgents() {
  if (!campaignAgentsId) return;
  const marcados = [...document.querySelectorAll('.ca-check:checked')]
    .map(el => Number(el.value));
  await persistCampaignAgents(marcados);
}

async function clearCampaignAgents() {
  if (!campaignAgentsId) return;
  await persistCampaignAgents([]);
}

function editCampaignName(id) {
  document.getElementById(`cs-name-${id}`).style.display  = 'none';
  document.getElementById(`cs-input-${id}`).style.display = '';
  document.getElementById(`cs-edit-${id}`).style.display  = 'none';
  document.getElementById(`cs-save-${id}`).style.display  = '';
  document.getElementById(`cs-input-${id}`).focus();
  document.getElementById(`cs-input-${id}`).select();
}

async function saveCampaignName(id) {
  const input = document.getElementById(`cs-input-${id}`);
  const name  = input.value.trim();
  if (!name) return;

  await fetch(`${API}/campaigns/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify({ name })
  });

  document.getElementById(`cs-name-${id}`).textContent    = name;
  document.getElementById(`cs-name-${id}`).style.display  = '';
  document.getElementById(`cs-input-${id}`).style.display = 'none';
  document.getElementById(`cs-edit-${id}`).style.display  = '';
  document.getElementById(`cs-save-${id}`).style.display  = 'none';

  // Atualiza título se estiver vendo os contatos desta campanha
  const title = document.getElementById('contacts-title');
  if (activeCampaignId === id && title) title.textContent = name;
}

async function startCampaign(id, name, stats) {
  const res = await fetch(`${API}/campaigns/${id}/start`, { method: 'POST', headers: adminHeaders() });
  const data = await res.json();
  if (handleAuthError(data)) return;
  if (data.error) { alert('Erro ao iniciar campanha: ' + data.error); return; }
  activeCampaignId = id;
  campaignPaused = false;
  setCampaignPauseBtn(false);
  setStats(stats);
  // Sincroniza softphone
  if (typeof setCampaignInfoAgent === 'function') {
    setCampaignInfoAgent(id, name, true);
  }
  loadCampaigns();
}

async function pauseCampaign(id) {
  try {
    const res = await fetch(`${API}/campaigns/${id}/pause`, { method: 'POST', headers: adminHeaders() });
    if (!res.ok) { alert(`Erro ao parar campanha (HTTP ${res.status}). Tente de novo.`); return; }
    const data = await res.json();
    if (handleAuthError(data)) return;
    if (data.error) { alert('Erro ao parar campanha: ' + data.error); return; }
    hideCallingBanner();
    setCampaignPauseBtn(false);
    if (typeof setCampaignInfoAgent === 'function') {
      const nameEl = document.getElementById('camp-name-agent');
      setCampaignInfoAgent(id, nameEl ? nameEl.textContent : 'Campanha pausada', false);
    }
  } catch (e) {
    alert('Erro ao parar campanha: ' + e.message);
  } finally {
    loadCampaigns();
  }
}

async function stopCampaign(id) {
  try {
    const res = await fetch(`${API}/campaigns/${id}/stop`, { method: 'POST', headers: adminHeaders() });
    if (!res.ok) { alert(`Erro ao parar campanha (HTTP ${res.status}). Tente de novo.`); return; }
    const data = await res.json();
    if (handleAuthError(data)) return;
    if (data.error) { alert('Erro ao parar campanha: ' + data.error); return; }
    hideCallingBanner();
    setCampaignPauseBtn(false);
  } catch (e) {
    alert('Erro ao parar campanha: ' + e.message);
  } finally {
    loadCampaigns();
  }
}

async function finishCampaign(id) {
  if (!confirm('Encerrar esta campanha definitivamente? Ela não poderá ser retomada diretamente.')) return;
  try {
    const res = await fetch(`${API}/campaigns/${id}/finish`, { method: 'POST', headers: adminHeaders() });
    if (!res.ok) { alert(`Erro ao encerrar campanha (HTTP ${res.status}). Tente de novo.`); return; }
    const data = await res.json();
    if (handleAuthError(data)) return;
    if (data.error) { alert('Erro ao encerrar campanha: ' + data.error); return; }
    hideCallingBanner();
    setCampaignPauseBtn(false);
  } catch (e) {
    alert('Erro ao encerrar campanha: ' + e.message);
  } finally {
    loadCampaigns();
  }
}

let campaignPaused = false;

async function toggleCampaignPause() {
  if (!activeCampaignId) return;
  if (!campaignPaused) {
    await fetch(`${API}/campaigns/${activeCampaignId}/pause`, { method: 'POST', headers: adminHeaders() });
    campaignPaused = true;
    stopWaiting();
    setCampaignPauseBtn(true);
    const pauseLabel = document.getElementById('cb-label');
    const pauseIcon = document.getElementById('phone-pulse-icon');
    if (pauseLabel) pauseLabel.textContent = 'Campanha pausada';
    if (pauseIcon) pauseIcon.style.animationPlayState = 'paused';
    if (typeof setCampaignInfoAgent === 'function') {
      const nameEl = document.getElementById('camp-name-agent');
      setCampaignInfoAgent(activeCampaignId, nameEl ? nameEl.textContent : 'Campanha pausada', false);
    }
  } else {
    await fetch(`${API}/campaigns/${activeCampaignId}/start`, { method: 'POST', headers: adminHeaders() });
    campaignPaused = false;
    setCampaignPauseBtn(false);
    const resumeLabel = document.getElementById('cb-label');
    const resumeIcon = document.getElementById('phone-pulse-icon');
    if (resumeLabel) resumeLabel.textContent = 'Ligando para';
    if (resumeIcon) resumeIcon.style.animationPlayState = 'running';
    if (typeof setCampaignInfoAgent === 'function') {
      const nameEl = document.getElementById('camp-name-agent');
      setCampaignInfoAgent(activeCampaignId, nameEl ? nameEl.textContent : 'Campanha', true);
    }
  }
  loadCampaigns();
}

function setCampaignPauseBtn(paused) {
  const btn = document.getElementById('btn-pause-campaign');
  if (!btn) return;
  if (paused) {
    btn.textContent = '▶ Continuar';
    btn.style.background = '#1a1a2a';
    btn.style.borderColor = '#2a2a5c';
    btn.style.color = 'var(--accent)';
  } else {
    btn.textContent = '⏸ Pausar';
    btn.style.background = '#1a2a1a';
    btn.style.borderColor = '#2a5c2a';
    btn.style.color = 'var(--green)';
  }
}

async function deleteCampaign(id) {
  if (!confirm('Excluir esta campanha e todos seus contatos?')) return;
  const res = await fetch(`${API}/campaigns/${id}`, { method: 'DELETE', headers: adminHeaders() });
  const data = await res.json();
  if (handleAuthError(data)) return;
  if (activeCampaignId === id) { hideCallingBanner(); activeCampaignId = null; }
  closeContacts();
  if (typeof setCampaignInfoAgent === 'function') setCampaignInfoAgent(null, 'Nenhuma campanha iniciada', false);
  loadCampaigns();
}

async function lockCampaign(id) {
  if (!confirm('Bloquear esta campanha? O gerente não poderá mais iniciar, pausar, parar, editar, excluir, reciclar ou mudar a escala dela até você desbloquear.')) return;
  const res = await fetch(`${API}/campaigns/${id}/lock`, { method: 'POST', headers: adminHeaders() });
  const data = await res.json();
  if (handleAuthError(data)) return;
  if (data.error) { alert(data.error); return; }
  loadCampaigns();
}

async function unlockCampaign(id) {
  const res = await fetch(`${API}/campaigns/${id}/unlock`, { method: 'POST', headers: adminHeaders() });
  const data = await res.json();
  if (handleAuthError(data)) return;
  if (data.error) { alert(data.error); return; }
  loadCampaigns();
}

async function deleteAll() {
  if (!confirm('Excluir TODAS as campanhas e contatos?')) return;
  const res = await fetch(`${API}/campaigns`, { method: 'DELETE', headers: adminHeaders() });
  const data = await res.json();
  if (handleAuthError(data)) return;
  hideCallingBanner();
  activeCampaignId = null;
  closeContacts();
  if (typeof setCampaignInfoAgent === 'function') setCampaignInfoAgent(null, 'Nenhuma campanha iniciada', false);
  loadCampaigns();
}

// ─── Upload CSV/TXT ──────────────────────────────────────────────────────────

document.getElementById('csv-input').addEventListener('change', (e) => {
  const f = e.target.files[0];
  document.getElementById('file-label-txt').textContent = f ? f.name : 'Selecionar CSV, TXT ou Excel';
  document.getElementById('file-name').textContent = f ? `✓ ${f.name}` : '';
});

document.getElementById('btn-create').addEventListener('click', async () => {
  const name = document.getElementById('camp-name').value.trim();
  const file = document.getElementById('csv-input').files[0];
  if (!name) { alert('Informe o nome da campanha.'); return; }
  if (!file) { alert('Selecione um arquivo CSV ou TXT.'); return; }

  const btn = document.getElementById('btn-create');
  btn.disabled = true; btn.textContent = 'Criando...';

  const form = new FormData();
  form.append('name', name);
  form.append('file', file);

  try {
    const res  = await fetch(`${API}/campaigns`, { method: 'POST', body: form, headers: adminHeaders() });
    const data = await res.json();
    if (handleAuthError(data)) return;
    if (data.error) { alert('Erro ao criar campanha: ' + data.error + (isAuthenticated ? '' : ' (faça login em ⚙ primeiro)')); return; }
    const resumo = data.importacao || {};
    alert(`Campanha criada! ${data.total_contacts} contatos válidos importados.` +
      (resumo.duplicados ? `\n${resumo.duplicados} duplicado(s) removido(s).` : '') +
      (resumo.invalidos ? `\n${resumo.invalidos} número(s) inválido(s) ou sem DDD ignorado(s).` : ''));
    document.getElementById('camp-name').value  = '';
    document.getElementById('csv-input').value  = '';
    document.getElementById('file-label-txt').textContent = 'Selecionar CSV, TXT ou Excel';
    document.getElementById('file-name').textContent = '';
    loadCampaigns();
  } catch (e) {
    alert('Erro: ' + e.message);
  } finally {
    btn.disabled = false; btn.textContent = 'Criar Campanha';
  }
});

// ─── Contatos ────────────────────────────────────────────────────────────────

async function showContacts(id, name) {
  activeCampaignId = id;

  // Marca ativo na sidebar
  document.querySelectorAll('.camp-sidebar-item').forEach(el => el.classList.remove('active-camp'));
  const active = document.getElementById(`cs-item-${id}`);
  if (active) active.classList.add('active-camp');

  const res = await fetch(`${API}/campaigns/${id}/contacts`, { headers: adminHeaders() });
  allContacts = await res.json();
  document.getElementById('contacts-title').textContent = name;
  document.getElementById('contacts-section').style.display = 'block';
  activeContactFilter = 'operacionais';
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelector('.tab[data-filter="operacionais"]')?.classList.add('active');
  renderFilteredContacts();
  loadMetricas(id);
  document.getElementById('contacts-section').scrollIntoView({ behavior: 'smooth' });
}

async function loadMetricas(campaignId) {
  const bar = document.getElementById('metricas-bar');
  if (!bar) return;
  bar.innerHTML = 'Carregando métricas...';
  try {
    const res = await fetch(`${API}/campaigns/${campaignId}/metricas`, { headers: adminHeaders() });
    const m = await res.json();
    if (m.error) { bar.innerHTML = ''; return; }
    campaignMetricsCache.set(campaignId, m);
    const seconds = (value) => `${Math.floor((value || 0) / 60)}m ${String((value || 0) % 60).padStart(2, '0')}s`;
    const card = (label, value, help, color = 'var(--text)') =>
      `<div title="${help}" style="min-width:104px;flex:1;background:var(--surface2);border:1px solid var(--border);border-radius:9px;padding:9px 10px;">
        <div style="font-size:10px;text-transform:uppercase;letter-spacing:.6px;color:var(--muted);">${label} ⓘ</div>
        <div style="margin-top:3px;font-size:17px;font-weight:800;color:${color};">${value}</div>
      </div>`;
    const intervaloConfigurado = `${m.intervalo_configurado_min_segundos ?? '—'}–${m.intervalo_configurado_max_segundos ?? '—'}s`;
    const intervaloReal = m.ultimo_intervalo_real_segundos == null
      ? 'Aguardando 2ª chamada'
      : `${m.ultimo_intervalo_real_segundos}s`;
    const intervalosFora = m.intervalos_abaixo_minimo || 0;
    const timeoutConfigurado = m.timeout_configurado_segundos ?? '—';
    const acimaTimeout = m.chamadas_acima_timeout || 0;
    bar.innerHTML =
      card('Discadas', m.discadas, 'Tentativas que o sistema enviou ao tronco SIP.') +
      card('Intervalo configurado', intervaloConfigurado, 'Faixa configurada entre origens de chamadas.') +
      card('Último intervalo real', intervaloReal, `Diferença entre as duas origens mais recentes. Média: ${m.intervalo_medio_real_segundos || 0}s.`, intervalosFora ? 'var(--red)' : 'var(--green)') +
      card('Abaixo do mínimo', intervalosFora, 'Quantidade de intervalos medidos menores que o mínimo configurado.', intervalosFora ? 'var(--red)' : 'var(--green)') +
      card('Timeout configurado', `${timeoutConfigurado}s`, 'Tempo máximo configurado para aguardar uma chamada sem resposta.') +
      card('Sem resposta: média', `${m.duracao_media_nao_atendida_segundos || 0}s`, `Média das chamadas encerradas sem resposta. Maior duração: ${m.duracao_maxima_nao_atendida_segundos || 0}s.`) +
      card('Acima do timeout', acimaTimeout, 'Chamadas sem resposta cuja duração registrada ultrapassou o timeout configurado. Esta medição não interfere no canal.', acimaTimeout ? 'var(--red)' : 'var(--green)') +
      card('Atendimento', `${m.taxa_atendimento}%`, 'Percentual de tentativas que chegaram a uma conversa com atendente.', 'var(--green)') +
      card('Conversas', m.atendidas, 'Chamadas que o atendente recebeu e encerrou.', 'var(--green)') +
      card('Caixas postais', m.caixas_postais || 0, 'Chamadas classificadas manualmente como caixa postal.', 'var(--yellow)') +
      card('Não atenderam', m.nao_atendidas, 'Chamadas que ultrapassaram o timeout sem atendimento.', 'var(--yellow)') +
      card('Abandono', `${m.taxa_abandono || 0}%`, 'Leads humanos sem corretor livre ÷ (conversas + sem agente). Meta operacional: manter baixo.', (m.taxa_abandono || 0) > 5 ? 'var(--red)' : 'var(--text)') +
      card('Até atender', seconds(m.tempo_medio_ate_atender_segundos), 'Tempo médio entre iniciar a chamada e o atendente atender.') +
      card('Conversa média', seconds(m.tempo_medio_conversa_segundos), 'Tempo médio de conversa após o atendente atender.') +
      card('Retentativas', m.retentativas, 'Tentativas além do primeiro contato de cada número. Mantenha este número baixo e com consentimento.') +
      card('Média tentativas', m.media_tentativas_contato ?? '—', 'Média de tentativas por contato na campanha.') +
      card('No limite', m.contatos_no_limite_tentativas || 0, 'Contatos que já bateram o teto de tentativas e não voltam à fila automaticamente.', (m.contatos_no_limite_tentativas || 0) ? 'var(--yellow)' : 'var(--text)') +
      card('AMD humano', m.amd_humano || 0, 'Detecções AMD classificadas como humano (quando o campo está preenchido).') +
      card('AMD máquina', m.amd_maquina || 0, 'Detecções AMD classificadas como caixa postal/máquina.') +
      card('Chamadas ≤ 6s', m.chamadas_curtas, 'Chamadas muito curtas podem sinalizar operação abusiva. Investigue antes de aumentar o volume.', m.chamadas_curtas ? 'var(--yellow)' : 'var(--text)') +
      card('Sem atendente', m.sem_agente, 'Contatos que atenderam, mas não encontraram um atendente livre.', 'var(--red)') +
      `<div style="width:100%;padding:7px 2px;color:var(--muted);font-size:11px;">⏱ Retomada: ao encerrar uma chamada, o atendente fica disponível e o próximo contato entra após o intervalo aleatório configurado.</div>` +
      `<button class="btn-sm" title="Lista os números que não atenderam para retorno em outro horário." onclick="verNaoAtendidos(${campaignId})">📋 Não atendidos</button>` +
      `<button class="btn-sm" title="Lista contatos removidos da cadência." onclick="verDescartados(${campaignId})">🗑 Descartados</button>` +
      `<button class="btn-sm" title="Baixa CSV com status, tentativas e resultados da campanha." onclick="exportarCampanha(${campaignId})">⬇ Exportar CSV</button>` +
      `<button class="btn-sm" title="Baixa somente os contatos atendidos." onclick="baixarContatosPorStatus('atendeu')">⬇ Atendidos</button>` +
      `<button class="btn-sm" title="Baixa somente as caixas postais." onclick="baixarContatosPorStatus('caixa_postal')">⬇ Caixas postais</button>` +
      `<button class="btn-sm" title="Baixa somente os contatos não atendidos." onclick="baixarContatosPorStatus('no_answer')">⬇ Não atendidos</button>`;
  } catch (e) { bar.innerHTML = ''; }
}

let naoAtendidosCampaignId = null;
let naoAtendidosList = [];
let activeContactFilter = 'operacionais';

function contatosOperacionais() { return allContacts.filter(c => !['atendeu', 'caixa_postal'].includes(c.status)); }

function originalContactPosition(contactId) {
  const index = allContacts.findIndex(contact => contact.id === contactId);
  return index >= 0 ? index + 1 : null;
}

function updateLiveDialingIndicator(contactId, name, phone) {
  const live = document.getElementById('discando-agora');
  if (!live) return;
  const contact = allContacts.find(item => item.id === contactId);
  const position = originalContactPosition(contactId);
  const positionText = position ? `Contato ${position} de ${allContacts.length}` : 'Contato fora da lista aberta';
  const attemptText = `tentativa ${Number(contact?.tentativas || 1)}`;
  live.dataset.contactId = String(contactId);
  live.textContent = `🔴 Discando agora: ${name || 'Sem nome'} — ${fmtPhone(phone)} • ${positionText} • ${attemptText}`;
}

function clearLiveDialingIndicator(contactId) {
  const live = document.getElementById('discando-agora');
  if (live?.dataset.contactId === String(contactId)) {
    live.textContent = '';
    delete live.dataset.contactId;
  }
}

function campoCsv(value) {
  const text = String(value ?? '');
  const protegido = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${protegido.replace(/"/g, '""')}"`;
}

function baixarContatosPorStatus(status) {
  if (!activeCampaignId) {
    alert('Abra uma campanha antes de baixar os contatos.');
    return;
  }
  const contatos = allContacts.filter(contato => contato.status === status);
  const nomes = {
    atendeu: ['atendidos', 'atendido'],
    caixa_postal: ['caixas_postais', 'classificado como caixa postal'],
    no_answer: ['nao_atendidos', 'não atendido'],
  };
  const [nomeLista, descricao] = nomes[status] || [status, status];
  if (!contatos.length) {
    alert(`Nenhum contato ${descricao} nesta campanha.`);
    return;
  }
  const csv = [
    ['nome', 'telefone', 'status', 'tentativas', 'resultado', 'ultima_chamada'],
    ...contatos.map(contato => [
      contato.name || '', contato.phone || '', contato.status || '', contato.tentativas || 0,
      contato.result || '', contato.called_at || '',
    ]),
  ].map(linha => linha.map(campoCsv).join(';')).join('\r\n');
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `campanha_${activeCampaignId}_${nomeLista}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function renderFilteredContacts() {
  const list = activeContactFilter === 'operacionais' ? contatosOperacionais()
    : activeContactFilter === 'all' ? allContacts : allContacts.filter(c => c.status === activeContactFilter);
  renderContacts(list);
}

async function verNaoAtendidos(campaignId) {
  const res = await fetch(`${API}/campaigns/${campaignId}/nao-atendidos`, { headers: adminHeaders() });
  const list = await res.json();
  if (!Array.isArray(list) || list.length === 0) { alert('Nenhum contato não atendido nessa campanha.'); return; }

  naoAtendidosCampaignId = campaignId;
  naoAtendidosList = list;

  const campanhaNome = document.getElementById('contacts-title').textContent || '';
  document.getElementById('na-title').textContent = `${list.length} não atendido(s)`;
  document.getElementById('na-list').innerHTML =
    list.map(c => `${escapeHtml(c.name || 'Sem nome')} — ${escapeHtml(fmtPhone(c.phone))}`).join('<br>');
  document.getElementById('na-nome-input').value = `${campanhaNome} - outro turno`;
  document.getElementById('modal-naoatendidos').classList.add('open');
}

function closeNaoAtendidos() {
  document.getElementById('modal-naoatendidos').classList.remove('open');
}

async function reciclarNaoAtendidos() {
  const campaignId = naoAtendidosCampaignId;
  try {
    const res = await fetch(`${API}/campaigns/${campaignId}/reciclar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify({ statuses: ['no_answer', 'sem_agente', 'error', 'machine', 'caixa_postal', 'busy'] }),
    });
    const data = await res.json();
    if (data.error) { alert(data.error); return; }
    closeNaoAtendidos();
    const bloqueados = data.bloqueados_limite || 0;
    let msg = `${data.reciclados || 0} contato(s) de volta na fila pendente.`;
    if (bloqueados) {
      msg += `\n${bloqueados} ficaram de fora (limite de ${data.max_tentativas} tentativas).`;
    }
    alert(msg);
    showContacts(campaignId, document.getElementById('contacts-title').textContent);
  } catch (e) {
    alert('Erro ao reciclar: ' + e.message);
  }
}

async function exportarCampanha(campaignId) {
  try {
    const res = await fetch(`${API}/campaigns/${campaignId}/export`, { headers: adminHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      alert(err.error || 'Falha ao exportar');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/);
    a.href = url;
    a.download = match ? match[1] : `campanha_${campaignId}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (e) {
    alert('Erro ao exportar: ' + e.message);
  }
}

function initializeCallsReportDates() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 7);
  const localValue = date => {
    const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return shifted.toISOString().slice(0, 16);
  };
  const startInput = document.getElementById('report-start');
  const endInput = document.getElementById('report-end');
  if (startInput && !startInput.value) startInput.value = localValue(start);
  if (endInput && !endInput.value) endInput.value = localValue(end);
}

async function loadCallsReportFilters() {
  const status = document.getElementById('calls-report-metrics');
  try {
    const response = await fetch(`${API}/reports/calls/filters`, { headers: adminHeaders() });
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error || 'Falha ao carregar filtros');
    const campaignSelect = document.getElementById('report-campaign');
    const attendantSelect = document.getElementById('report-agent');
    campaignSelect.innerHTML = '<option value="">Todas as campanhas</option>' +
      data.campaigns.map(c => `<option value="${c.id}">${escapeHtml(c.name || `Campanha #${c.id}`)}</option>`).join('');
    attendantSelect.innerHTML = '<option value="">Todos os atendentes</option>' +
      data.attendants.map(a => `<option value="${a.id}">${escapeHtml(a.nome || `Atendente #${a.id}`)}</option>`).join('');
  } catch (error) {
    status.textContent = `Não foi possível carregar campanhas e atendentes: ${error.message}`;
  }
}

function callsReportQuery() {
  const params = new URLSearchParams({
    start: document.getElementById('report-start').value,
    end: document.getElementById('report-end').value,
  });
  const campaign = document.getElementById('report-campaign').value;
  const agent = document.getElementById('report-agent').value;
  if (campaign) params.set('campaign_id', campaign);
  if (agent) params.set('agent_id', agent);
  return params;
}

function reportDuration(seconds) {
  const value = Number(seconds || 0);
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const secs = value % 60;
  return hours ? `${hours}h ${minutes}min` : `${minutes}min ${secs}s`;
}

function callsReportCard(label, value, title, color = 'var(--text)') {
  return `<div title="${escapeHtml(title)}" style="background:var(--surface2);border:1px solid var(--border);border-radius:8px;padding:8px 12px;min-width:105px;cursor:help;">
    <div style="color:var(--muted);font-size:10px;">${escapeHtml(label)}</div>
    <strong style="color:${color};font-size:15px;">${escapeHtml(value)}</strong>
  </div>`;
}

async function loadCallsReport() {
  const metrics = document.getElementById('calls-report-metrics');
  if (!document.getElementById('report-start').value || !document.getElementById('report-end').value) {
    metrics.textContent = 'Informe o início e o fim do período.';
    return;
  }
  metrics.textContent = 'Consultando…';
  try {
    const res = await fetch(`${API}/reports/calls?${callsReportQuery()}`, { headers: adminHeaders() });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Falha ao consultar o relatório.');
    metrics.innerHTML = callsReportCard('Feitas', data.feitas, 'Todas as tentativas iniciadas no período.') +
      callsReportCard('Atendidas', data.atendidas, 'Tentativas conectadas a um atendente.', 'var(--green)') +
      callsReportCard('Caixas postais', data.caixas_postais || 0, 'Tentativas classificadas manualmente como caixa postal.', 'var(--yellow)') +
      callsReportCard('Não atendidas', data.nao_atendidas, 'Tentativas encerradas sem conexão.', 'var(--yellow)') +
      callsReportCard('Em andamento', data.em_andamento, 'Tentativas ainda não encerradas.') +
      callsReportCard('Taxa de atendimento', `${data.taxa_atendimento}%`, 'Atendidas sobre o total de tentativas.') +
      callsReportCard('Conversa média', reportDuration(data.conversa_media_segundos), 'Média após a conexão ao atendente.') +
      callsReportCard('Tempo de conversa', reportDuration(data.conversa_total_segundos), 'Soma do tempo conectado no período.');
  } catch (error) {
    metrics.textContent = `Não foi possível consultar o relatório: ${error.message}`;
  }
}

async function downloadCallsReport() {
  try {
    const res = await fetch(`${API}/reports/calls/export?${callsReportQuery()}`, { headers: adminHeaders() });
    if (!res.ok) { const data = await res.json(); alert(data.error || 'Falha ao exportar'); return; }
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = 'relatorio_ligacoes.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (e) { alert('Erro ao exportar: ' + e.message); }
}

async function salvarNovaListaNaoAtendidos() {
  const nomeCampanha = document.getElementById('na-nome-input').value.trim();
  if (!nomeCampanha) { alert('Digite um nome pra nova lista.'); return; }
  const res2 = await fetch(`${API}/campaigns/${naoAtendidosCampaignId}/nao-atendidos/nova-lista`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify({ name: nomeCampanha })
  });
  const data2 = await res2.json();
  if (data2.error) { alert(data2.error); return; }
  closeNaoAtendidos();
  alert(`Nova campanha "${data2.name}" criada com ${data2.total_contacts} contatos.`);
  loadCampaigns();
}

async function verDescartados(campaignId) {
  const res = await fetch(`${API}/campaigns/${campaignId}/descartados`, { headers: adminHeaders() });
  const list = await res.json();
  if (!Array.isArray(list) || list.length === 0) { alert('Nenhum contato descartado nessa campanha.'); return; }
  const nomes = list.map(c => `${c.name || 'Sem nome'} — ${fmtPhone(c.phone)}`).join('\n');
  alert(`${list.length} contato(s) descartado(s):\n\n${nomes}`);
}

function closeContacts() {
  document.getElementById('contacts-section').style.display = 'none';
}

function renderContacts(list) {
  const done = list.filter(c => ['atendeu','caixa_postal','no_answer','error'].includes(c.status)).length;
  const pct  = list.length ? Math.round((done / list.length) * 100) : 0;
  document.getElementById('contacts-progress').style.width = pct + '%';

  const tbody = document.getElementById('contacts-body');
  // Reconstruir a tabela some/adiciona linhas conforme o status muda a cada
  // ligação, mudando a altura da página. Sem preservar o scroll, o navegador
  // ajusta a posição sozinho e a tela "pula" a cada chamada.
  const scrollEl = document.getElementById('admin-main');
  const scrollTop = scrollEl ? scrollEl.scrollTop : 0;
  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state"><div class="icon">📋</div><p>Nenhum contato</p></div></td></tr>';
    if (scrollEl) scrollEl.scrollTop = scrollTop;
    return;
  }
  tbody.innerHTML = list.map(c => {
    const originalPosition = originalContactPosition(c.id);
    const activeStyle = ['calling', 'em_atendimento'].includes(c.status)
      ? 'background:rgba(255,193,7,.10);outline:1px solid var(--yellow);outline-offset:-1px;'
      : '';
    return `
    <tr id="contact-row-${c.id}" style="${activeStyle}">
      <td style="color:var(--muted)" title="Posição original na lista">${originalPosition ?? '—'}</td>
      <td>${c.name ? escapeHtml(c.name) : '<span style="color:var(--muted)">—</span>'}</td>
      <td style="font-variant-numeric:tabular-nums">${fmtPhone(c.phone)}</td>
      <td><span class="badge badge-${c.status}">${contactStatusLabel(c.status)}</span></td>
      <td style="text-align:center;font-variant-numeric:tabular-nums;" title="Tentativas de discagem">${c.tentativas ?? 0}</td>
      <td>${c.status === 'descartado' ? '<span class="badge badge-descartado">Sim</span>' : '<span style="color:var(--muted)">—</span>'}</td>
      <td style="color:var(--muted);font-size:12px;">${formatBackendTime(c.called_at)}</td>
    </tr>`;
  }).join('');
  if (scrollEl) scrollEl.scrollTop = scrollTop;
}

function contactStatusLabel(s) {
  return { pending:'Pendente', calling:'Discando', em_atendimento:'Em atendimento', atendeu:'Atendeu', answered:'Atendeu', caixa_postal:'Caixa postal', no_answer:'Não Atendeu', sem_agente:'Sem agente', error:'Erro', descartado:'Descartado' }[s] || s;
}

function filterContacts(status, el) {
  activeContactFilter = status;
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  renderFilteredContacts();
}

function setContactStatus(id, status) {
  const c = allContacts.find(x => x.id === id);
  if (c) { c.status = status; renderFilteredContacts(); }
}

async function clearContacts() {
  if (!activeCampaignId) return;
  if (!confirm('Limpar todos os contatos desta campanha?')) return;
  await fetch(`${API}/campaigns/${activeCampaignId}/contacts`, { method: 'DELETE', headers: adminHeaders() });
  allContacts = [];
  renderContacts([]);
  loadCampaigns();
}

// ─── Modal adicionar contato ─────────────────────────────────────────────────

function openAddContact() {
  document.getElementById('add-name').value  = '';
  document.getElementById('add-phone').value = '';
  document.getElementById('modal-add').classList.add('open');
  document.getElementById('add-phone').focus();
}

function closeAddContact() {
  document.getElementById('modal-add').classList.remove('open');
}

async function submitAddContact() {
  if (!activeCampaignId) return;
  const name  = document.getElementById('add-name').value.trim();
  const phone = document.getElementById('add-phone').value.trim();
  if (!phone) { alert('Informe o telefone.'); return; }

  const res  = await fetch(`${API}/campaigns/${activeCampaignId}/contacts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify({ name, phone })
  });
  const data = await res.json();
  if (data.error) { alert(data.error); return; }

  allContacts.push({ id: data.id, name, phone, status: 'pending', called_at: null });
  renderFilteredContacts();
  loadCampaigns();
  closeAddContact();
}

// Fechar modal clicando fora
document.getElementById('modal-add').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeAddContact();
});

// ─── Autenticação de admin / gerente ────────────────────────────────────────

// Sessão vive só no cookie httpOnly (session_token), guardado pelo backend
// na tabela `sessions` — sem armazenamento de credenciais no navegador.
// Esses dois booleans são só cache de UI em memória, recalculados via
// /auth/me a cada carregamento de página.
let isAuthenticated = false;
let isSuperAdmin = false;

function adminHeaders() {
  return {}; // cookie same-origin já vai junto em todo fetch
}

function switchLoginTab(tab) {
  ['superadmin', 'gerente', 'corretor'].forEach(t => {
    const active = t === tab;
    const fields = document.getElementById(`login-fields-${t}`);
    const tabEl = document.getElementById(`tab-${t}`);
    if (fields) fields.style.display = active ? 'block' : 'none';
    if (tabEl) {
      tabEl.style.borderColor = active ? 'var(--accent)' : 'var(--border)';
      tabEl.style.color = active ? 'var(--text)' : 'var(--muted)';
    }
  });
  const status = document.getElementById('admin-login-status');
  if (status) status.textContent = '';
}

async function adminLogin() {
  const email = document.getElementById('admin-login-email').value.trim();
  const senha = document.getElementById('admin-login-pass').value;
  const res = await fetch(`${API}/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, senha })
  });
  const data = await res.json();
  const status = document.getElementById('admin-login-status');
  if (data.error) { status.textContent = data.error; return; }
  isAuthenticated = true;
  isSuperAdmin = true;
  loggedInLabel = `${data.nome} — superadmin`;
  status.textContent = '';
  await showAdminPanel();
}

async function gerenteLogin() {
  const usuario = document.getElementById('gerente-login-usuario').value.trim();
  const senha = document.getElementById('gerente-login-senha').value;
  const res = await fetch(`${API}/auth/corretor/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario, senha })
  });
  const data = await res.json();
  const status = document.getElementById('admin-login-status');
  if (data.error) { status.textContent = data.error; return; }
  if (data.role !== 'gerente') { status.textContent = 'Esse usuário não é gerente.'; return; }
  isAuthenticated = true;
  isSuperAdmin = false;
  loggedInLabel = `${data.nome} — gerente`;
  status.textContent = '';
  await showAdminPanel();
}

async function corretorLoginRedirect() {
  const usuario = document.getElementById('corretor-login-usuario').value.trim();
  const senha = document.getElementById('corretor-login-senha').value;
  const status = document.getElementById('admin-login-status');
  const res = await fetch(`${API}/auth/corretor/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario, senha })
  });
  const data = await res.json();
  if (data.error) { status.textContent = data.error; return; }
  // Sessão já foi gravada no cookie httpOnly pela resposta do login —
  // atendimento.html descobre quem está logado via /auth/me.
  window.location.href = 'atendimento.html';
}

let loggedInLabel = '';

function setAuthenticatedView(authenticated) {
  document.body.classList.toggle('public-state', !authenticated);
  const headerButton = document.getElementById('header-settings-btn');
  const headerIcon = document.getElementById('header-settings-icon');
  const headerLabel = document.getElementById('header-settings-label');
  if (headerIcon) headerIcon.textContent = authenticated ? '⚙' : '🔐';
  if (headerLabel) headerLabel.textContent = authenticated ? 'Configurações' : 'Entrar';
  if (headerButton) headerButton.title = authenticated ? 'Abrir configurações do sistema' : 'Entrar na área administrativa';
  const welcome = document.getElementById('public-welcome');
  const adminMain = document.getElementById('admin-main');
  if (welcome) welcome.style.display = authenticated ? 'none' : 'flex';
  if (adminMain) adminMain.style.display = authenticated ? 'flex' : 'none';
}

function setAdminModalMode(authenticated) {
  const title = document.getElementById('admin-modal-title');
  if (title) title.textContent = authenticated ? '⚙ Configurações' : '🔐 Login administrativo';
}

async function showAdminPanel() {
  setAuthenticatedView(true);
  setAdminModalMode(true);
  initializeCallsReportDates();
  void loadCallsReportFilters();
  document.getElementById('admin-login-gate').style.display = 'none';
  document.getElementById('admin-panel-content').style.display = 'block';
  const idEl = document.getElementById('logged-in-as');
  if (idEl) {
    const label = loggedInLabel || (isSuperAdmin ? 'superadmin' : 'gerente');
    const nome = label.split(' — ')[0];
    idEl.innerHTML = avatarHtml(nome, 28) + `<span style="margin-left:8px;">Logado como: ${label}</span>`;
    idEl.style.display = 'flex';
    idEl.style.alignItems = 'center';
  }
  document.getElementById('superadmin-only-section').style.display = isSuperAdmin ? 'block' : 'none';
  const agentManagement = document.getElementById('agent-management');
  const agentListManagement = document.getElementById('agent-list-management');
  if (agentManagement) agentManagement.style.display = isSuperAdmin ? '' : 'none';
  if (agentListManagement) agentListManagement.style.display = isSuperAdmin ? '' : 'none';
  document.getElementById('gerente-notice').style.display = isSuperAdmin ? 'none' : 'block';
  const roleOpt = document.getElementById('nc-role-gerente-opt');
  if (roleOpt) roleOpt.style.display = isSuperAdmin ? '' : 'none';
  toggleAgentCreateFields();
  await loadCorretoresList();
  if (isSuperAdmin) {
    await Promise.all([loadSettingsFields(), loadBridgeCleanupReport()]);
  }
  const testButton = document.getElementById('btn-test-call');
  const testStatus = document.getElementById('test-sip-status');
  // Ligação direta pode ser usada pelo superadmin e pelo gerente autenticado.
  if (testButton) testButton.disabled = !isAuthenticated;
  if (testStatus) {
    testStatus.textContent = isAuthenticated
      ? 'Tronco SIP pronto para teste' : 'Faça login para usar a ligação direta';
    testStatus.classList.toggle('ok', isAuthenticated);
  }
  if (isAuthenticated) await refreshTestCallChannels();

  // Login validado — revela a sidebar de campanhas (escondida por padrão).
  document.getElementById('admin-sidebar').style.display = '';
  const activeCallsBadge = document.getElementById('active-calls-badge');
  if (activeCallsBadge) activeCallsBadge.style.display = 'flex';
  await loadCampaigns();
  await refreshAgentesTotal();
  await refreshActiveCallsBadge();
}

async function refreshActiveCallsBadge() {
  const dot = document.getElementById('active-calls-dot');
  const text = document.getElementById('active-calls-text');
  if (!dot || !text) return;
  try {
    const res = await fetch(`${API}/calls/active-count`, { headers: adminHeaders() });
    const data = await res.json();
    if (data.error) return;
    const n = Number(data.active_calls || 0);
    dot.className = 'ws-dot ' + (n > 0 ? 'on' : 'idle');
    text.textContent = n === 1 ? '1 ligação ativa' : `${n} ligações ativas`;
  } catch (e) { /* mantém o último valor conhecido em falha pontual */ }
}

async function criarCorretor() {
  const status = document.getElementById('criar-corretor-status');
  const role = document.getElementById('nc-role').value;
  const body = {
    nome: document.getElementById('nc-nome').value.trim(),
    role,
  };
  if (role === 'gerente') {
    body.numero = document.getElementById('nc-numero').value.trim();
    body.creci = document.getElementById('nc-creci').value.trim();
    body.usuario = document.getElementById('nc-usuario').value.trim();
    body.senha = document.getElementById('nc-senha').value;
  }
  const res = await fetch(`${API}/agentes/criar-corretor`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (data.error) { status.style.color = 'var(--red)'; status.textContent = data.error; return; }
  status.style.color = 'var(--green)';
  status.textContent = role === 'atendente' ? 'Posição criada. Copie a chave abaixo.' : `Gerente criado! Login: ${body.usuario}`;
  const tokenResult = document.getElementById('atendente-token-result');
  const tokenInput = document.getElementById('atendente-token');
  if (tokenResult) tokenResult.style.display = data.activation_token ? 'block' : 'none';
  if (tokenInput && data.activation_token) tokenInput.value = data.activation_token;
  ['nc-nome', 'nc-numero', 'nc-creci', 'nc-usuario', 'nc-senha'].forEach(id => document.getElementById(id).value = '');
  await loadCorretoresList();
  refreshAgentesTotal();
}

async function makeTestCall() {
  if (!isAuthenticated) { alert('Faça login para usar a ligação direta.'); return; }
  const phone = document.getElementById('test-phone').value.trim();
  const channel = Number(document.getElementById('test-channel').value);
  if (!phone) { alert('Informe o telefone de teste com DDD.'); return; }
  if (!Number.isInteger(channel) || channel < 1) { alert('Selecione um canal livre.'); return; }
  if (!confirm('Fazer uma ligação para este número?')) return;
  const button = document.getElementById('btn-test-call');
  const endButton = document.getElementById('btn-end-test-call');
  const status = document.getElementById('test-sip-status');
  button.disabled = true;
  status.classList.remove('ok');
  status.textContent = 'Iniciando ligação...';
  try {
    const res = await fetch(`${API}/trunk/test-call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify({ phone, channel })
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Falha ao iniciar teste');
    activeTestChannelId = data.channel_id || null;
    activeTestChannelSlot = channel;
    if (endButton) endButton.disabled = !activeTestChannelId;
    status.classList.add('ok');
    status.textContent = `Ligação no canal ${channel}. Use “Encerrar ligação” para finalizar.`;
    await refreshTestCallChannels();
  } catch (e) {
    status.textContent = `Erro no teste: ${e.message}`;
  } finally {
    button.disabled = false;
  }
}

async function endTestCall() {
  if (!activeTestChannelId) return;
  const button = document.getElementById('btn-end-test-call');
  const status = document.getElementById('test-sip-status');
  let finished = false;
  button.disabled = true;
  try {
    const res = await fetch(`${API}/trunk/test-call/${encodeURIComponent(activeTestChannelId)}`, {
      method: 'DELETE', headers: adminHeaders()
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Falha ao encerrar teste');
    status.classList.remove('ok');
    status.textContent = data.ended ? 'Chamada de teste encerrada.' : 'A chamada de teste já havia terminado.';
    finished = true;
  } catch (e) {
    status.textContent = `Erro ao encerrar: ${e.message}`;
  } finally {
    button.disabled = false;
    if (finished) {
      activeTestChannelId = null;
      activeTestChannelSlot = null;
      button.disabled = true;
      await refreshTestCallChannels();
    }
  }
}

async function refreshTestCallChannels() {
  const select = document.getElementById('test-channel');
  const callButton = document.getElementById('btn-test-call');
  if (!select || !isAuthenticated) return;
  try {
    const res = await fetch(`${API}/trunk/test-call/channels`, { headers: adminHeaders() });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Falha ao carregar canais');
    const previous = Number(select.value);
    const channels = Array.isArray(data.channels) ? data.channels : [];
    select.innerHTML = channels.map(item =>
      `<option value="${item.id}" ${item.available ? '' : 'disabled'}>${item.label} — ${item.available ? 'livre' : 'ocupado'}</option>`
    ).join('') || '<option value="">Nenhum canal disponível</option>';
    const chosen = channels.find(item => item.id === activeTestChannelSlot && !item.available)
      || channels.find(item => item.id === previous && item.available)
      || channels.find(item => item.available);
    if (chosen) select.value = String(chosen.id);
    select.disabled = !chosen || Boolean(activeTestChannelId);
    if (callButton) callButton.disabled = !chosen || Boolean(activeTestChannelId);
  } catch (e) {
    select.innerHTML = '<option value="">Canais indisponíveis</option>';
    select.disabled = true;
    if (callButton) callButton.disabled = true;
  }
}

function toggleAgentCreateFields() {
  const isManager = document.getElementById('nc-role')?.value === 'gerente';
  document.querySelectorAll('[data-manager-field]').forEach(el => {
    el.style.display = isManager ? '' : 'none';
  });
}

async function loadCorretoresList() {
  const box = document.getElementById('pending-agents-list');
  try {
    const res = await fetch(`${API}/agents`);
    const agents = await res.json();
    const corretores = agents.filter(a => a.usuario || a.activation_token_created_at);
    if (corretores.length === 0) {
      box.innerHTML = '<div style="color:var(--muted);font-size:12px;">Nenhuma posição cadastrada ainda.</div>';
      return;
    }
    box.innerHTML = corretores.map(a => `
      <div style="display:flex;align-items:center;justify-content:space-between;background:var(--surface2);border:1px solid var(--border);border-radius:8px;padding:8px 10px;gap:8px;">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          ${avatarHtml(a.nome, 30)}
          <div style="min-width:0;">
            <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(a.nome)} ${a.role === 'gerente' ? '👑' : '🎧'}</div>
            <div style="font-size:11px;color:var(--muted);">${a.role === 'atendente' ? `posição · ${escapeHtml(a.criado_por || 'sem responsável')}` : `${escapeHtml(a.numero || 'sem tel.')} · gerente`} · ${a.ativo ? 'ativo' : 'desativado'}</div>
          </div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-shrink:0;">
          ${a.role === 'atendente' ? `<button onclick="regenerarChaveAtendente(${a.id})" style="background:none;border:1px solid var(--border);color:var(--muted);border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer;">Nova chave</button>` : `<button onclick="editarCorretor(${a.id})" style="background:none;border:1px solid var(--border);color:var(--muted);border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer;">Editar</button>`}
          <button onclick="toggleAtivoCorretor(${a.id}, ${a.ativo ? 'false' : 'true'})" style="background:var(--surface);border:1px solid var(--border);color:var(--text);border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer;">${a.ativo ? 'Desativar' : 'Ativar'}</button>
          <button onclick="rejectAgent(${a.id})" style="background:var(--danger-bg);border:1px solid var(--danger-border);color:var(--red);border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer;">Excluir</button>
        </div>
      </div>
    `).join('');
  } catch (e) {
    box.innerHTML = '<div style="color:var(--red);font-size:12px;">Erro ao carregar corretores.</div>';
  }
}

async function regenerarChaveAtendente(id) {
  if (!confirm('Gerar uma nova chave? A ativação anterior desta posição será desconectada.')) return;
  const res = await fetch(`${API}/atendentes/${id}/regenerar-chave`, { method: 'POST', headers: adminHeaders() });
  const data = await res.json();
  if (data.error) { alert(data.error); return; }
  prompt('Copie a nova chave de ativação agora:', data.activation_token);
}

async function editarCorretor(id) {
  const nome = prompt('Novo nome (deixe em branco pra não mudar):');
  const numero = prompt('Novo telefone (deixe em branco pra não mudar):');
  const creci = prompt('Novo CRECI (deixe em branco pra não mudar):');
  const body = {};
  if (nome) body.nome = nome;
  if (numero) body.numero = numero;
  if (creci) body.creci = creci;
  if (isSuperAdmin) {
    const role = prompt('Papel (atendente ou gerente — deixe em branco pra não mudar):');
    if (role === 'atendente' || role === 'gerente') body.role = role;
  }
  if (Object.keys(body).length > 0) {
    await fetch(`${API}/agentes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify(body)
    });
  }
  const novaSenha = prompt('Redefinir senha? Digite a nova senha (mín. 6 caracteres) ou deixe em branco:');
  if (novaSenha && novaSenha.length >= 6) {
    await fetch(`${API}/agentes/${id}/redefinir-senha`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify({ senha: novaSenha })
    });
  }
  await loadCorretoresList();
}

async function toggleAtivoCorretor(id, novoAtivo) {
  await fetch(`${API}/agentes/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify({ ativo: novoAtivo })
  });
  await loadCorretoresList();
  refreshAgentesTotal();
}

async function rejectAgent(id) {
  if (!confirm('Excluir este atendente? Essa ação não pode ser desfeita.')) return;
  const res = await fetch(`${API}/agentes/${id}`, { method: 'DELETE', headers: adminHeaders() });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    alert(data.error || 'Não foi possível excluir o atendente.');
    return;
  }
  await loadCorretoresList();
  refreshAgentesTotal();
}

// ─── Configurações (área admin) ─────────────────────────────────────────────

async function openSettings() {
  const modal = document.getElementById('modal-settings');
  modal.classList.add('open');
  // Descobre via cookie quem está logado (se ninguém, /auth/me devolve error).
  try {
    const res = await fetch(`${API}/auth/me`);
    const data = await res.json();
    isAuthenticated = !data.error && (data.role === 'superadmin' || data.role === 'gerente');
    isSuperAdmin = data.role === 'superadmin';
    if (isAuthenticated) loggedInLabel = `${data.nome} — ${isSuperAdmin ? 'superadmin' : 'gerente'}`;
  } catch (e) { isAuthenticated = false; isSuperAdmin = false; }

  if (isAuthenticated) {
    await showAdminPanel();
  } else {
    setAuthenticatedView(false);
    setAdminModalMode(false);
    document.getElementById('admin-login-gate').style.display = 'block';
    document.getElementById('admin-panel-content').style.display = 'none';
  }
}

async function adminLogout() {
  try { await fetch(`${API}/auth/logout?scope=admin`, { method: 'POST' }); } catch (e) { /* limpa a UI mesmo se o servidor estiver fora */ }
  isAuthenticated = false;
  isSuperAdmin = false;
  setAdminModalMode(false);
  document.getElementById('admin-login-gate').style.display = 'block';
  document.getElementById('admin-panel-content').style.display = 'none';
  document.getElementById('admin-sidebar').style.display = 'none';
  setAuthenticatedView(false);
}

async function loadSettingsFields() {
  document.getElementById('cfg-status').textContent = 'Carregando...';
  try {
    const res  = await fetch(`${API}/settings`, { headers: adminHeaders() });
    const data = await res.json();
    if (data.error) { document.getElementById('cfg-status').textContent = data.error; return; }
    document.getElementById('cfg-sip-host').value    = data.SIP_HOST          || '';
    document.getElementById('cfg-sip-user').value    = data.SIP_USER          || '';
    document.getElementById('cfg-sip-pass').value    = data.SIP_PASS          || '';
    document.getElementById('cfg-caller-id').value   = data.CALLER_ID         || '';
    document.getElementById('cfg-sip-dial-format').value = data.SIP_DIAL_FORMAT || 'original';
    document.getElementById('cfg-sip-local-ddd').value = data.SIP_LOCAL_DDD || '';
    document.getElementById('cfg-interval-min').value = data.DIAL_INTERVAL_MIN || '45';
    document.getElementById('cfg-interval-max').value = data.DIAL_INTERVAL_MAX || '120';
    document.getElementById('cfg-timeout').value     = data.DIAL_TIMEOUT      || '30';
    document.getElementById('cfg-agent-ring-timeout').value = data.AGENT_RING_TIMEOUT || '20';
    document.getElementById('cfg-trunk-channels').value = data.SIP_TRUNK_CHANNELS || '';
    const recycleMax = document.getElementById('cfg-recycle-max');
    const recycleCooldown = document.getElementById('cfg-recycle-cooldown');
    if (recycleMax) recycleMax.value = data.RECYCLE_MAX_TENTATIVAS || '3';
    if (recycleCooldown) recycleCooldown.value = data.RECYCLE_COOLDOWN_HOURS || '2';
    document.getElementById('cfg-status').textContent = '';
  } catch (e) {
    document.getElementById('cfg-status').textContent = 'Erro ao carregar configurações.';
  }
}

function formatBridgeCleanupDate(value) {
  const date = parseBackendUtcDate(value);
  if (!date) return '—';
  return date.toLocaleString('pt-BR', {
    timeZone: APP_TIME_ZONE,
    dateStyle: 'short',
    timeStyle: 'short'
  });
}

async function loadBridgeCleanupReport() {
  const status = document.getElementById('bridge-cleanup-status');
  const when = document.getElementById('bridge-cleanup-when');
  const counts = document.getElementById('bridge-cleanup-counts');
  const reason = document.getElementById('bridge-cleanup-reason');
  const next = document.getElementById('bridge-cleanup-next');
  if (!status || !when || !counts || !reason || !next) return;

  status.textContent = 'Carregando…';
  try {
    const res = await fetch(`${API}/admin/bridge-cleanup`, { headers: adminHeaders() });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Falha ao carregar');

    const latest = Array.isArray(data.runs) ? data.runs[0] : null;
    next.textContent = `Próxima execução: ${formatBridgeCleanupDate(data.schedule?.next_run_at)}`;
    if (!latest) {
      status.textContent = 'Aguardando primeira execução';
      when.textContent = 'O job roda diariamente às 03:00.';
      counts.textContent = 'Nenhuma limpeza registrada ainda.';
      reason.textContent = '';
      return;
    }

    const labels = {
      sucesso: 'Sucesso',
      abortado: 'Abortado com segurança',
      erro: 'Erro',
      executando: 'Em execução'
    };
    status.textContent = labels[latest.status] || latest.status;
    status.style.color = latest.status === 'sucesso'
      ? 'var(--green)'
      : (latest.status === 'erro' ? 'var(--red)' : 'var(--muted)');
    when.textContent = `Última execução: ${formatBridgeCleanupDate(latest.iniciada_em)}`;
    counts.textContent =
      `${latest.bridges_encontrados || 0} encontrados · ` +
      `${latest.bridges_elegiveis || 0} elegíveis · ` +
      `${latest.bridges_removidos || 0} removidos`;
    reason.textContent = latest.motivo ? `Motivo: ${latest.motivo}` : '';
  } catch (error) {
    status.textContent = 'Relatório indisponível';
    when.textContent = '';
    counts.textContent = '';
    reason.textContent = error.message;
    next.textContent = '';
  }
}

function closeSettings() {
  document.getElementById('modal-settings').classList.remove('open');
}

async function saveSettings() {
  const btn = document.querySelector('#modal-settings button[onclick="saveSettings()"]');
  btn.disabled = true;
  btn.textContent = 'Salvando...';
  document.getElementById('cfg-status').textContent = '';

  const data = {
    SIP_HOST:          document.getElementById('cfg-sip-host').value.trim(),
    SIP_USER:          document.getElementById('cfg-sip-user').value.trim(),
    SIP_PASS:          document.getElementById('cfg-sip-pass').value,
    CALLER_ID:         document.getElementById('cfg-caller-id').value.trim(),
    SIP_DIAL_FORMAT:   document.getElementById('cfg-sip-dial-format').value,
    SIP_LOCAL_DDD:     document.getElementById('cfg-sip-local-ddd').value.trim(),
    DIAL_INTERVAL_MIN: document.getElementById('cfg-interval-min').value,
    DIAL_INTERVAL_MAX: document.getElementById('cfg-interval-max').value,
    DIAL_TIMEOUT:      document.getElementById('cfg-timeout').value,
    AGENT_RING_TIMEOUT: document.getElementById('cfg-agent-ring-timeout').value,
    SIP_TRUNK_CHANNELS: document.getElementById('cfg-trunk-channels').value,
    RECYCLE_MAX_TENTATIVAS: (document.getElementById('cfg-recycle-max') || {}).value || '3',
    RECYCLE_COOLDOWN_HOURS: (document.getElementById('cfg-recycle-cooldown') || {}).value || '2',
  };

  try {
    const res  = await fetch(`${API}/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    const status = document.getElementById('cfg-status');
    if (result.ok) {
      status.style.color = 'var(--green)';
      status.textContent = result.reloaded
        ? 'Salvo! Asterisk recarregado.'
        : 'Salvo! Reinicie o Asterisk para aplicar o SIP.';
      refreshAgentesTotal();
    } else {
      status.style.color = 'var(--red)';
      status.textContent = result.error || 'Erro ao salvar.';
    }
  } catch (e) {
    document.getElementById('cfg-status').style.color = 'var(--red)';
    document.getElementById('cfg-status').textContent = 'Erro: ' + e.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Salvar & Aplicar';
  }
}

document.getElementById('modal-settings').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeSettings();
});
document.getElementById('modal-naoatendidos').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeNaoAtendidos();
});
document.getElementById('modal-campaign-agents').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeCampaignAgents();
});

// ─── Init ────────────────────────────────────────────────────────────────────

connectWS();

const _SSO_ERROR_MESSAGES = {
  acesso_nao_vinculado: 'Sua conta imobOS ainda não está vinculada a este módulo.',
  estado_invalido: 'Sessão de login único expirada ou inválida. Tente novamente.',
  token_invalido: 'Não foi possível validar sua sessão no Keycloak. Tente novamente.',
  cancelado: 'Login único cancelado.',
  indisponivel: 'Serviço de login único (Keycloak) indisponível no momento.',
};

async function initOidcUi() {
  const params = new URLSearchParams(window.location.search);
  const ssoError = params.get('sso_error');
  if (ssoError) {
    const msg = _SSO_ERROR_MESSAGES[ssoError] || 'Falha ao validar login único. Tente novamente.';
    const publicErr = document.getElementById('public-sso-error');
    if (publicErr) {
      publicErr.textContent = msg;
      publicErr.style.display = 'block';
    }
    const modalErr = document.getElementById('admin-login-status');
    if (modalErr) modalErr.textContent = msg;
    params.delete('sso_error');
    const qs = params.toString();
    window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
  }
  try {
    const res = await fetch(`${API}/auth/oidc/config`);
    if (!res.ok) return;
    const data = await res.json();
    if (data && data.enabled) {
      const box = document.getElementById('oidc-sso-box');
      if (box) box.style.display = 'block';
      const pubWrap = document.getElementById('public-sso-wrap');
      if (pubWrap) pubWrap.style.display = 'block';
    }
  } catch (e) { /* SSO opcional: mantém login local disponível */ }
}

async function initAdminSidebar() {
  void initOidcUi();
  try {
    const res = await fetch(`${API}/auth/me`);
    const data = await res.json();
    isAuthenticated = !data.error && (data.role === 'superadmin' || data.role === 'gerente');
    isSuperAdmin = data.role === 'superadmin';
    if (isAuthenticated) loggedInLabel = `${data.nome} — ${isSuperAdmin ? 'superadmin' : 'gerente'}`;
  } catch (e) { isAuthenticated = false; isSuperAdmin = false; }

  if (!isAuthenticated) { setAuthenticatedView(false); return; }
  setAuthenticatedView(true);
  document.getElementById('admin-sidebar').style.display = '';
  initializeCallsReportDates();
  void loadCallsReportFilters();
  await loadCampaigns();
  await refreshAgentesTotal();
}

initAdminSidebar();
