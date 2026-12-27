/* agent.js — Softphone SIP.js (1 agente) + controle de campanha + WhatsApp sidebar */

const API_AGENT = `${location.protocol}//${location.host}`;

// ─── Estado ─────────────────────────────────────────────────────────────────
let ua = null, registerer = null, session = null, muted = false;
let sipRefreshTimer = null;
let timerInterval = null, callStart = null;
let currentCampaignId = null, campPaused = false;
let currentName = '', currentPhone = '';
let waSidebarOpen = false;
let selectedAgentId = null;
let corretorToken = null;
let heartbeatInterval = null;
let sipReconnectTimer = null;
let sipReconnectAttempt = 0;
let sipManualDisconnect = false;
let activitySocket = null;
let activityReconnectTimer = null;
let activityStatus = null;
let activityElapsedSeconds = 0;
let activityTimerStartedAt = null;
let activityTimerInterval = null;
let agentManuallyPaused = false;
let visibleCampaignStatus = null;
let waTemplates = [];
let waContactsCache = [];
let waEditingContactId = null;

// ─── Posição de atendimento — ativada uma vez por computador ───────────────

function showCorretorLoginBox(title, msg) {
  const box = document.getElementById('corretor-login-box');
  if (!box) return;
  box.style.display = 'flex';
  document.getElementById('softphone-panel').style.display = 'none';
  const t = document.getElementById('corretor-login-title');
  const m = document.getElementById('corretor-login-msg');
  if (t) t.textContent = title;
  if (m) m.textContent = msg;
}

function corretorAuthMsg(msg) {
  const el = document.getElementById('corretor-auth-status');
  if (el) el.textContent = msg || '';
}

async function loadAttendantPositions() {
  const select = document.getElementById('cl-atendente');
  if (!select) return;
  select.innerHTML = '<option value="">Carregando posições…</option>';
  try {
    const res = await fetch(`${API_AGENT}/atendentes/disponiveis`);
    const positions = await res.json();
    select.innerHTML = '<option value="">Selecione a posição</option>' + positions.map(p =>
      `<option value="${p.id}">${escapeHtml(p.nome)}${p.criado_por ? ` — criada por ${escapeHtml(p.criado_por)}` : ''}</option>`
    ).join('');
  } catch (e) {
    select.innerHTML = '<option value="">Não foi possível carregar posições</option>';
  }
}

async function ativarAtendente() {
  const agentId = document.getElementById('cl-atendente').value;
  const token = document.getElementById('cl-token').value.trim();
  corretorAuthMsg('');
  if (!agentId || !token) { corretorAuthMsg('Selecione a posição e informe a chave.'); return; }
  const res = await fetch(`${API_AGENT}/atendentes/${agentId}/ativar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token })
  });
  const data = await res.json();
  if (data.error) { corretorAuthMsg(data.error); return; }
  selectedAgentId = data.id;
  await afterCorretorLogin();
}

async function afterCorretorLogin() {
  const res = await fetch(`${API_AGENT}/agentes/me/webrtc-session`, {
    method: 'POST',
    headers: {}
  });
  const data = await res.json();
  if (data.error) { showCorretorLoginBox('Ativar posição de atendimento', 'Selecione a posição deste computador e informe a chave fornecida pelo gerente.'); await loadAttendantPositions(); return; }
  selectedAgentId = data.id;
  document.getElementById('sip-user').value = data.sip_user;
  document.getElementById('sip-pass').value = data.sip_password;
  document.getElementById('sip-domain').value = data.sip_domain;
  document.getElementById('sip-ws').value = data.sip_ws;

  const card = document.getElementById('corretor-profile-card');
  if (card) {
    card.innerHTML = avatarHtml(data.nome, 36) +
      `<div><div style="font-size:13px;font-weight:600;">Agente conectado: ${escapeHtml(data.nome)}</div>` +
      `<div style="font-size:11px;color:var(--muted);">Ramal ${escapeHtml(data.sip_user)}</div></div>`;
  }

  document.getElementById('corretor-login-box').style.display = 'none';
  document.getElementById('softphone-panel').style.display = 'flex';
  const activityPanel = document.getElementById('activity-panel');
  if (activityPanel) activityPanel.style.display = 'flex';
  document.getElementById('sp-sip-config').style.display = 'none';
  loadWhatsAppData();

  // A tela de atendente não abre /events-ws (aquele stream é administrativo
  // e contém dados de campanha). A sessão HTTP já foi validada acima, então
  // o cabeçalho não deve permanecer no texto inicial "Conectando ao sistema".
  setWS(true);
  connectActivityWS();
  initializeOwnReportPeriod();

  // Softphone conecta sozinho — corretor não vê nem toca em configuração de SIP.
  sipManualDisconnect = false;
  connectSIP();
}

async function setSelectedAgentStatus(status) {
  if (!selectedAgentId) return;
  try {
    const res = await fetch(`${API_AGENT}/agents/${selectedAgentId}/status/${status}`, {
      method: 'POST',
      headers: {}
    });
    const data = await res.json().catch(() => ({}));
    if (data.error && status === 'livre') {
      setSIPStatus(data.error, false);
      setState('offline');
    }
  } catch (e) { /* ignora falha pontual */ }
}

function startHeartbeat() {
  stopHeartbeat();
  if (!selectedAgentId) return;
  heartbeatInterval = setInterval(() => {
    fetch(`${API_AGENT}/agentes/${selectedAgentId}/heartbeat`, {
      method: 'POST',
      headers: {}
    }).catch(() => {});
    // Revalida também a disponibilidade SIP. O health-check do backend pode
    // recuperar uma posição durante uma reconexão sem que a UI tenha recebido
    // o erro transitório que a deixou com a mensagem antiga. Nunca durante uma
    // chamada: isso reanunciava "livre" pro backend a cada 30s mesmo em
    // atendimento, o router despachava uma segunda ligação pro mesmo corretor
    // e o encerramento dela (timeout/cancel) derrubava a UI da chamada
    // original — mesmo com o bridge original ainda vivo no Asterisk.
    if (ua && registerer && !sipManualDisconnect && !session && !agentManuallyPaused) {
      fetch(`${API_AGENT}/agents/${selectedAgentId}/status/livre`, {
        method: 'POST', headers: {}
      }).then((res) => res.json().catch(() => ({}))).then((data) => {
        if (!data.error) setSIPStatus('Conectado', true);
      }).catch(() => {});
    }
  }, 30000);
}

function stopHeartbeat() {
  if (heartbeatInterval) { clearInterval(heartbeatInterval); heartbeatInterval = null; }
}

function scheduleSIPReconnect() {
  if (sipManualDisconnect || !selectedAgentId || sipReconnectTimer) return;
  const delay = Math.min(15000, 1000 * (2 ** sipReconnectAttempt));
  sipReconnectAttempt += 1;
  setSIPStatus(`Reconectando em ${Math.ceil(delay / 1000)}s...`, false);
  sipReconnectTimer = setTimeout(() => {
    sipReconnectTimer = null;
    if (!sipManualDisconnect) connectSIP();
  }, delay);
}

function clearSIPReconnect() {
  if (sipReconnectTimer) clearTimeout(sipReconnectTimer);
  sipReconnectTimer = null;
  sipReconnectAttempt = 0;
}

function clearSIPRefresh() {
  if (sipRefreshTimer) { clearInterval(sipRefreshTimer); sipRefreshTimer = null; }
}

// ─── Quadro sanitizado de atividade (independente do SIP/ARI) ───────────────

function formatActivityElapsed() {
  const runningSeconds = activityTimerStartedAt
    ? Math.floor((Date.now() - activityTimerStartedAt) / 1000)
    : 0;
  const elapsed = Math.max(0, activityElapsedSeconds + runningSeconds);
  const hours = String(Math.floor(elapsed / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0');
  const seconds = String(elapsed % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

function renderActivityTitle() {
  const title = document.getElementById('activity-title');
  if (!title || !activityStatus) return;
  title.textContent = `${activityStatus} ${formatActivityElapsed()}`;
  title.classList.remove('is-waiting', 'is-dialing');
  title.classList.add(activityStatus === 'DISCANDO' ? 'is-dialing' : 'is-waiting');
}

function setActivityTitle(label, className, elapsedSeconds = 0, timerRunning = false) {
  const title = document.getElementById('activity-title');
  if (!title) return;
  activityStatus = label;
  activityElapsedSeconds = Math.max(0, Number(elapsedSeconds) || 0);
  activityTimerStartedAt = timerRunning ? Date.now() : null;
  renderActivityTitle();
  if (!activityTimerInterval) {
    activityTimerInterval = setInterval(() => {
      renderActivityTitle();
    }, 1000);
  }
}

function connectActivityWS() {
  if (activitySocket &&
      (activitySocket.readyState === WebSocket.OPEN ||
       activitySocket.readyState === WebSocket.CONNECTING)) return;
  const secure = location.protocol === 'https:';
  activitySocket = new WebSocket(
    `${secure ? 'wss' : 'ws'}://${location.host}/atendimento-atividade-ws`
  );
  activitySocket.onopen = () => {
    if (activityReconnectTimer) clearTimeout(activityReconnectTimer);
    activityReconnectTimer = null;
  };
  activitySocket.onmessage = (event) => {
    try {
      renderActivityPanel(JSON.parse(event.data));
    } catch (error) {
      console.warn('[activity-view] atualização inválida:', error);
    }
  };
  activitySocket.onclose = () => {
    activitySocket = null;
    setActivityMessage('Atualizando atividade…');
    if (!activityReconnectTimer && selectedAgentId) {
      activityReconnectTimer = setTimeout(() => {
        activityReconnectTimer = null;
        connectActivityWS();
      }, 3000);
    }
  };
}

function setActivityMessage(message) {
  const state = document.getElementById('activity-state');
  const numbers = document.getElementById('activity-numbers');
  const overflow = document.getElementById('activity-overflow');
  if (state) state.textContent = message;
  setActivityTitle('PARADO', 'is-waiting');
  if (numbers) numbers.innerHTML = '';
  if (overflow) overflow.textContent = '';
}

function renderActivityPanel(data) {
  const state = document.getElementById('activity-state');
  const numbers = document.getElementById('activity-numbers');
  const overflow = document.getElementById('activity-overflow');
  const realizadas = document.getElementById('activity-realizadas');
  const atendidas = document.getElementById('activity-atendidas');
  const caixasPostais = document.getElementById('activity-caixas-postais');
  const naoAtendidas = document.getElementById('activity-nao-atendidas');
  if (!state || !numbers || !overflow || !realizadas || !atendidas || !caixasPostais || !naoAtendidas) return;

  realizadas.textContent = Number(data.realizadas || 0).toLocaleString('pt-BR');
  atendidas.textContent = Number(data.atendidas || 0).toLocaleString('pt-BR');
  caixasPostais.textContent = Number(data.caixas_postais || 0).toLocaleString('pt-BR');
  naoAtendidas.textContent = Number(data.nao_atendidas || 0).toLocaleString('pt-BR');
  visibleCampaignStatus = data.campaign_status || null;
  agentManuallyPaused = Boolean(data.agent_paused);
  updateAgentPauseButtons();
  numbers.innerHTML = '';
  overflow.textContent = '';

  if (!data.has_campaign) {
    currentCampaignId = null;
    visibleCampaignStatus = null;
    updateAgentPauseButtons();
    campPaused = false;
    setCampaignInfo(null, 'Nenhuma campanha', false);
    setActivityTitle('PARADO', 'is-waiting');
    state.textContent = 'Nenhuma campanha em andamento';
    return;
  }

  currentCampaignId = data.campaign_id || null;
  campPaused = !data.campaign_active;
  setCampaignInfo(
    currentCampaignId,
    data.campaign_name || (currentCampaignId ? `Campanha #${currentCampaignId}` : 'Nenhuma campanha'),
    Boolean(data.campaign_active),
  );

  const dialing = Array.isArray(data.dialing) ? data.dialing.slice(0, 10) : [];
  const recent = Array.isArray(data.recent) ? data.recent.slice(0, 10) : [];
  const visibleNumbers = dialing.length ? dialing : recent;
  const personallyActive = Boolean(data.campaign_active) && !agentManuallyPaused;
  setActivityTitle(
    agentManuallyPaused ? 'PAUSADO' : (data.campaign_active ? 'DISCANDO' : 'PARADO'),
    personallyActive ? 'is-dialing' : 'is-waiting',
    data.campaign_elapsed_seconds,
    Boolean(data.campaign_active),
  );
  if (agentManuallyPaused) {
    state.textContent = 'Seu atendimento está pausado; os demais continuam.';
  }
  if (!visibleNumbers.length) {
    if (!agentManuallyPaused) state.textContent = 'Aguardando próximas chamadas…';
    return;
  }

  if (!agentManuallyPaused) state.textContent = '';
  visibleNumbers.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'activity-number';
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '📞';
    const phone = document.createElement('span');
    phone.textContent = item.phone || 'Número protegido';
    row.append(icon, phone);
    numbers.appendChild(row);
  });

  const hiddenCount = Math.max(0, Number(data.dialing_count || 0) - visibleNumbers.length);
  if (hiddenCount) {
    overflow.textContent = `+ ${hiddenCount} chamada${hiddenCount === 1 ? '' : 's'} em andamento`;
  }
}

function setWS(on) {
  const dot = document.getElementById('ws-dot');
  const txt = document.getElementById('ws-status');
  if (dot) { dot.className = 'ws-dot ' + (on ? 'on' : 'off'); }
  if (txt) { txt.textContent = on ? 'Sistema conectado' : 'Sistema desconectado'; }
}

// ─── Toggle SIP Config ──────────────────────────────────────────────────────

function toggleSIPConfig() {
  const cfg = document.getElementById('sp-sip-config');
  const btn = document.getElementById('sp-sip-toggle-btn');
  if (!cfg) return;
  const open = cfg.classList.contains('open');
  cfg.classList.toggle('open', !open);
  if (btn) btn.textContent = open ? '⚙ Configurar' : '⚙ Ocultar';
}

// ─── SIP Conectar / Desconectar ─────────────────────────────────────────────

function connectSIP() {
  if (ua) { disconnectSIP(); return; }

  const ws     = document.getElementById('sip-ws').value;
  const user   = document.getElementById('sip-user').value;
  const pass   = document.getElementById('sip-pass').value;
  const domain = document.getElementById('sip-domain').value;

  setSIPStatus('Conectando...', false);

  try {
    ua = new SIP.UserAgent({
      uri: SIP.UserAgent.makeURI(`sip:${user}@${domain}`),
      transportOptions: { server: ws },
      authorizationUsername: user,
      authorizationPassword: pass,
      sessionDescriptionHandlerFactoryOptions: { constraints: { audio: true, video: false } },
      delegate: {
        onInvite(incoming) {
          console.info('[SIP] INVITE recebido do Asterisk', incoming.request?.callId || 'sem-call-id');
          // Sinaliza imediatamente. Nenhum erro de UI pode impedir o 180
          // Ringing e fazer o Asterisk concluir que o navegador está offline.
          incoming.progress().catch((error) => console.warn('[SIP] falha ao sinalizar toque:', error));
          try {
            session = incoming;
            let name = incoming.request.from.displayName || '';
            let num  = incoming.request.from.uri.user    || '';
            // O Caller-ID SIP carrega apenas o número (um Name-Addr completo
            // quebra o parser do SIP.js). O nome do lead vem desta rota, e ela
            // pode responder antes de o router publicar a identidade — por
            // isso a consulta insiste por alguns instantes em vez de desistir
            // no primeiro `active:false` e deixar "Desconhecido" na tela.
            const buscarIdentidadeDoLead = (tentativas) => {
              fetch(`${API_AGENT}/agentes/me/chamada-atual`)
              .then((response) => response.json())
              .then((lead) => {
                if (session !== incoming) return;
                if (!lead.active) {
                  if (tentativas > 0) {
                    setTimeout(() => buscarIdentidadeDoLead(tentativas - 1), 300);
                  }
                  return;
                }
                name = lead.name || name;
                num = lead.phone || num;
                document.getElementById('ci-name-agent').textContent = name || 'Desconhecido';
                document.getElementById('ci-phone-agent').textContent = fmtPhone(num);
                currentName = name;
                currentPhone = num;
                updateWALead(name, num);
                if (lead.campaign_id) {
                  currentCampaignId = lead.campaign_id;
                  campPaused = lead.campaign_status === 'paused';
                  setCampaignInfo(
                    lead.campaign_id,
                    lead.campaign_name || `Campanha #${lead.campaign_id}`,
                    lead.campaign_status === 'running'
                  );
                }
                setAvatar(incoming.state === SIP.SessionState.Established ? 'active' : 'ringing', name);
              })
              .catch((error) => {
                console.warn('[SIP] identidade do lead indisponível:', error);
                if (session === incoming && tentativas > 0) {
                  setTimeout(() => buscarIdentidadeDoLead(tentativas - 1), 300);
                }
              });
            };
            incoming.stateChange.addListener((state) => {
              console.info('[SIP] estado da chamada', state);
              if (state === SIP.SessionState.Established) {
                attachRemoteCallAudio(incoming);
                setState('active', name, num);
                setSelectedAgentStatus('em_chamada');
              }
              if (state === SIP.SessionState.Terminated) endCall();
            });
            setState('ringing', name, num);
            // Disparada depois do setState: o nome resolvido pela campanha
            // sempre chega por último e substitui o "Desconhecido" inicial.
            buscarIdentidadeDoLead(6);
            addLog(name, num, '📲');
            incoming.delegate = { onBye() { endCall(); } };
          } catch (error) {
            console.error('[SIP] erro ao processar INVITE na interface:', error);
          }
        }
      }
    });

    if (ua.transport?.stateChange?.addListener) {
      ua.transport.stateChange.addListener((state) => {
        const disconnected = String(state).toLowerCase().includes('disconnect');
        if (disconnected && !sipManualDisconnect) {
          ua = null;
          stopHeartbeat();
          scheduleSIPReconnect();
        }
      });
    }

    ua.start().then(() => {
      // O transporte WebSocket precisa estar aberto antes de enviar REGISTER.
      // Registrar antes de ua.start() faz o SIP.js falhar e entrar em ciclo
      // de reconexão, apesar de a posição estar ativada corretamente.
      // Renovação curta: se o Asterisk precisar recarregar o PJSIP, ele pode
      // perder o contato WebRTC atual. Com 60s o navegador se registra de
      // novo automaticamente, sem exigir novo login do corretor.
      registerer = new SIP.Registerer(ua, { expires: 60 });
      setSIPStatus('Registrando telefone...', false);
      return registerer.register();
    }).then(() => {
      // Só agora o Asterisk respondeu 200 OK ao REGISTER. Antes disso o
      // telefone não pode receber chamadas, mesmo com WebSocket aberto.
      clearSIPReconnect();
      clearSIPRefresh();
      // Mantém o REGISTER explicitamente renovado. Isso protege contra
      // versões do SIP.js/transporte WSS que não renovam o registro quando a
      // aba fica em segundo plano; o heartbeat HTTP não substitui o SIP.
      sipRefreshTimer = setInterval(() => {
        if (!registerer || !ua || sipManualDisconnect) return;
        registerer.register().then(() => {
          if (!registerer || !ua || sipManualDisconnect) return;
          setSIPStatus('Conectado', true);
          // Com chamada em andamento, não mexe no estado — só reanuncia
          // "livre" quando não há sessão ativa (recuperação de contato após
          // reload do Asterisk). Fazer isso incondicionalmente resetava a
          // tela pra "idle" no meio da ligação a cada renovação (30s). Da
          // mesma forma, nunca durante uma pausa manual: sem essa checagem,
          // a cada 30s essa renovação reanunciava "livre" pro backend e
          // desfazia a pausa do atendente sozinha.
          if (!session && !agentManuallyPaused) {
            setSelectedAgentStatus('livre');
            setState('idle');
          }
        }).catch((error) => {
          console.warn('[SIP] renovação do REGISTER falhou:', error);
          setSIPStatus('Registro SIP perdido', false);
          setSelectedAgentStatus('offline');
        });
      }, 30000);
      setSIPStatus('Conectado', true);
      const btn = document.getElementById('sp-sip-connect-btn');
      if (btn) btn.textContent = 'Desconectar SIP';
      setState('idle');
      setSelectedAgentStatus('livre');
      startHeartbeat();
    }).catch(e => {
      setSIPStatus('Erro: ' + e.message, false);
      if (ua) { try { ua.stop(); } catch (_) {} }
      clearSIPRefresh();
      ua = null;
      registerer = null;
      scheduleSIPReconnect();
    });
  } catch (e) {
    setSIPStatus('Erro: ' + e.message, false);
    ua = null;
    scheduleSIPReconnect();
  }
}

function disconnectSIP() {
  sipManualDisconnect = true;
  clearSIPReconnect();
  clearSIPRefresh();
  if (session) endCall();
  if (registerer) { try { registerer.unregister(); } catch(e){} registerer = null; }
  if (ua) { try { ua.stop(); } catch(e){} ua = null; }
  setSIPStatus('Desconectado', false);
  const btn = document.getElementById('sp-sip-connect-btn');
  if (btn) btn.textContent = 'Conectar SIP';
  setState('idle');
  setSelectedAgentStatus('offline');
  stopHeartbeat();
}

function setSIPStatus(msg, on) {
  const status = document.getElementById('sp-sip-status');
  const light = document.getElementById('sp-sip-light');
  if (status) status.textContent = msg;
  if (light) light.classList.toggle('on', on);

  const btnTest = document.getElementById('btn-test-call');
  const lblTest = document.getElementById('test-sip-status');
  if (btnTest) btnTest.disabled = !on;
  if (lblTest) {
    lblTest.textContent = on ? 'Telefone conectado — pronto para ligar' : 'Telefone conectando...';
    lblTest.classList.toggle('ok', on);
  }
}

// ─── Ações de Chamada ───────────────────────────────────────────────────────

function attachRemoteCallAudio(call) {
  const pc = call?.sessionDescriptionHandler?.peerConnection;
  if (!pc) return;
  if (!remoteCallAudio) {
    remoteCallAudio = new Audio();
    remoteCallAudio.autoplay = true;
  }
  const setRemoteStream = (stream) => {
    if (!stream) return;
    remoteCallAudio.srcObject = stream;
    remoteCallAudio.play().catch((error) => console.warn('[SIP] reprodução de áudio bloqueada:', error));
  };
  pc.ontrack = (event) => setRemoteStream(event.streams[0]);
  const tracks = pc.getReceivers().map((receiver) => receiver.track).filter(Boolean);
  if (tracks.length) setRemoteStream(new MediaStream(tracks));
}

async function answerCallAgent() {
  if (!session) return;
  hideDialingBanner();
  try {
    await session.accept({ sessionDescriptionHandlerOptions: { constraints: { audio: true, video: false } } });
  } catch (error) {
    console.error('[SIP] falha ao atender chamada:', error);
    alert('Não foi possível atender a chamada. O softphone será reconectado.');
    endCall();
  }
}

function hangupCallAgent() {
  if (!session) return;
  try { session.state === SIP.SessionState.Established ? session.bye() : session.reject(); } catch(e){}
  endCall();
}

function updateAgentPauseButtons() {
  const pause = document.getElementById('btn-agent-pause');
  const resume = document.getElementById('btn-agent-resume');
  const campaignPaused = visibleCampaignStatus === 'paused';
  if (pause) {
    // Não dependa do primeiro snapshot do WebSocket para liberar a pausa.
    // Ao entrar na tela o agente já pode estar livre enquanto o quadro ainda
    // carrega; nesse intervalo o botão precisa continuar acionável.
    pause.disabled = agentManuallyPaused;
    pause.classList.toggle('active', agentManuallyPaused);
  }
  if (resume) resume.disabled = !(agentManuallyPaused || campaignPaused);
}

async function changeOwnWorkStatus(status) {
  if (!selectedAgentId || session) {
    alert(session ? 'Encerre a chamada atual antes de pausar.' : 'Atendente não identificado.');
    return;
  }
  // Endpoint dedicado (não o genérico /agents/{id}/status/{status}, que
  // também é usado pelo heartbeat e pela renovação SIP automática a cada
  // 30s): só ele também pausa/retoma a campanha onde este atendente é
  // escala dedicada, espelhando os dois botões — softphone e dashboard.
  const path = status === 'pausado' ? 'pausar' : 'retomar';
  const options = { method: 'POST' };
  if (status === 'livre' && currentCampaignId) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify({ campaign_id: currentCampaignId });
  }
  const res = await fetch(`${API_AGENT}/agentes/me/${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(data.error || 'Não foi possível alterar o status');
  agentManuallyPaused = status === 'pausado';
  updateAgentPauseButtons();
  setSIPStatus(agentManuallyPaused ? 'Pausado pelo atendente' : 'Conectado', !agentManuallyPaused);
}

async function pauseOnlyThisAgent() {
  try { await changeOwnWorkStatus('pausado'); } catch (error) { alert(error.message); }
}

async function resumeOnlyThisAgent() {
  try { await changeOwnWorkStatus('livre'); } catch (error) { alert(error.message); }
}

function initializeOwnReportPeriod() {
  const end = new Date();
  const start = new Date(end); start.setHours(0, 0, 0, 0);
  const localValue = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const startInput = document.getElementById('agent-report-start');
  const endInput = document.getElementById('agent-report-end');
  if (startInput && !startInput.value) startInput.value = localValue(start);
  if (endInput && !endInput.value) endInput.value = localValue(end);
}

async function downloadOwnCallReport() {
  const start = document.getElementById('agent-report-start')?.value;
  const end = document.getElementById('agent-report-end')?.value;
  const status = document.getElementById('agent-report-status');
  if (!start || !end) { if (status) status.textContent = 'Informe início e fim.'; return; }
  const params = new URLSearchParams({ start, end });
  if (currentCampaignId) params.set('campaign_id', currentCampaignId);
  if (status) status.textContent = 'Gerando relatório…';
  try {
    const res = await fetch(`${API_AGENT}/agentes/me/relatorio/export?${params}`);
    if (!res.ok) { const data = await res.json(); throw new Error(data.error || 'Falha ao gerar relatório'); }
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a'); link.href = url; link.download = 'meu_relatorio_ligacoes.txt';
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    if (status) status.textContent = 'Relatório baixado.';
  } catch (error) { if (status) status.textContent = error.message; }
}

async function hangupAsVoicemailAgent() {
  if (!session || session.state !== SIP.SessionState.Established) return;
  const activeSession = session;
  setBtn('btn-voicemail-agent', true);
  setBtn('btn-hangup-agent', true);
  try {
    const res = await fetch(`${API_AGENT}/agentes/me/chamada-atual/caixa-postal`, {
      method: 'POST',
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Falha ao classificar a chamada');
    if (session === activeSession) {
      try { await activeSession.bye(); } catch (_) {}
      endCall('📭');
    }
  } catch (error) {
    alert(`Não foi possível marcar como caixa postal: ${error.message}`);
    if (session === activeSession) {
      setBtn('btn-voicemail-agent', false);
      setBtn('btn-hangup-agent', false);
    }
  }
}

function endCall(logIcon = '✅') {
  const name  = document.getElementById('ci-name-agent').textContent;
  const phone = document.getElementById('ci-phone-agent').textContent;
  addLog(name, phone, logIcon);
  session = null; muted = false;
  if (remoteCallAudio) {
    remoteCallAudio.pause();
    remoteCallAudio.srcObject = null;
    remoteCallAudio = null;
  }
  const btnMute = document.getElementById('btn-mute-agent');
  if (btnMute) {
    btnMute.classList.remove('muted');
    btnMute.textContent = '🔇';
    const lbl = btnMute.querySelector('.btn-lbl');
    if (lbl) lbl.textContent = 'Mudo';
  }
  hideDialingBanner();
  setState('idle');
  if (ua) setSelectedAgentStatus('livre');
}


// ─── Home bar (resetar tela) ────────────────────────────────────────────────

function resetPhoneScreen() {
  document.getElementById('phone-display').style.display = '';
  const cfg = document.getElementById('sp-sip-config');
  if (cfg) cfg.classList.remove('open');
  const btn = document.getElementById('sp-sip-toggle-btn');
  if (btn) btn.textContent = '⚙ Configurar';
}

// ─── Toggle histórico fora do softphone ─────────────────────────────────────

function togglePhoneLog() {
  const logView = document.getElementById('phone-log-view');
  if (!logView) return;
  logView.classList.toggle('hidden');
}

// ─── Avatar dinâmico ─────────────────────────────────────────────────────────

function setAvatar(state, name) {
  const avatar = document.getElementById('avatar-agent');
  if (!avatar) return;
}

function toggleMuteAgent() {
  if (!session) return;
  muted = !muted;
  const pc = session.sessionDescriptionHandler?.peerConnection;
  if (pc) pc.getSenders().forEach(s => { if (s.track) s.track.enabled = !muted; });
  const btn = document.getElementById('btn-mute-agent');
  if (!btn) return;
  btn.classList.toggle('muted', muted);
  btn.textContent = muted ? '🔊' : '🔇';
  const lbl = btn.querySelector('.btn-lbl');
  if (lbl) lbl.textContent = muted ? 'Ativar' : 'Mudo';
}

// ─── Teste de Chamada ───────────────────────────────────────────────────────

async function makeTestCall() {
  console.log('[makeTestCall] iniciando...');
  if (!ua) { console.warn('[makeTestCall] ua nulo'); alert('O telefone ainda está conectando. Aguarde alguns segundos e tente novamente.'); return; }
  if (session) { console.warn('[makeTestCall] session ativa'); alert('Já existe uma chamada ativa'); return; }
  if (typeof SIP === 'undefined') { alert('SIP.js não carregou. Recarregue a página.'); return; }

  const name  = document.getElementById('test-name').value.trim();
  const phone = document.getElementById('test-phone').value.trim().replace(/\D/g, '');
  console.log('[makeTestCall] nome:', name, 'telefone:', phone);
  if (!phone) { alert('Digite um telefone'); return; }

  const domain = document.getElementById('sip-domain').value || 'localhost';
  const target = SIP.UserAgent.makeURI(`sip:${phone}@${domain}`);
  console.log('[makeTestCall] target:', target);
  if (!target) { alert('Número inválido'); return; }

  try {
    const inviter = new SIP.Inviter(ua, target, {
      sessionDescriptionHandlerOptions: { constraints: { audio: true, video: false } }
    });

    session = inviter;
    currentName = name || 'Teste';
    currentPhone = phone;
    setState('ringing', currentName, currentPhone);
    addLog(currentName, currentPhone, '➡️');

    inviter.stateChange.addListener((newState) => {
      console.log('[makeTestCall] stateChange:', newState);
      if (newState === SIP.SessionState.Established) {
        attachRemoteCallAudio(inviter);
        setState('active', currentName, currentPhone);
        addLog(currentName, currentPhone, '✅');
      }
      if (newState === SIP.SessionState.Terminated) {
        endCall();
      }
    });

    await inviter.invite();
    console.log('[makeTestCall] invite enviado');
  } catch (e) {
    console.error('[makeTestCall] erro:', e);
    alert('Erro ao discar: ' + e.message);
    endCall();
  }
}

// ─── Estado Visual ──────────────────────────────────────────────────────────

// ─── Toque de chamada (avisa sonoramente quando alguém atende e a
// ligação chega pro corretor — sem precisar de arquivo de áudio) ──────────

let _ringInterval = null, _ringCtx = null;
// Mantém a saída de áudio viva durante toda a ligação. Um Audio criado só
// dentro do callback pode ser coletado pelo navegador e deixar a chamada muda.
let remoteCallAudio = null;

function playRingTone() {
  stopRingTone();
  try {
    _ringCtx = new (window.AudioContext || window.webkitAudioContext)();
    const beep = () => {
      if (!_ringCtx) return;
      const osc = _ringCtx.createOscillator();
      const gain = _ringCtx.createGain();
      osc.connect(gain); gain.connect(_ringCtx.destination);
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.001, _ringCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.2, _ringCtx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, _ringCtx.currentTime + 0.5);
      osc.start();
      osc.stop(_ringCtx.currentTime + 0.5);
    };
    beep();
    _ringInterval = setInterval(beep, 1000);
  } catch (e) { /* navegador sem suporte a Web Audio — segue só com o visual */ }
}

function stopRingTone() {
  if (_ringInterval) { clearInterval(_ringInterval); _ringInterval = null; }
  if (_ringCtx) { try { _ringCtx.close(); } catch (e) {} _ringCtx = null; }
}

function setState(state, name = '', phone = '') {
  const avatar = document.getElementById('avatar-agent');
  const panel  = document.getElementById('softphone-panel');
  const label  = document.getElementById('status-label-agent');
  const sub    = document.getElementById('sub-label-agent');
  const info   = document.getElementById('contact-info-agent');
  const timer  = document.getElementById('timer-agent');
  const btnWA  = document.getElementById('btn-wa-agent');
  const frame  = document.querySelector('.phone-frame');
  if (!avatar || !panel) return;

  avatar.className = 'sp-avatar';
  panel.className  = 'softphone-panel';

  if (state === 'idle') {
    label.textContent = ua ? 'Disponível' : 'Desconectado';
    sub.textContent   = ua ? 'Aguardando próxima chamada...' : 'Conectando telefone...';
    if (info) info.classList.remove('show');
    if (timer) timer.style.display = 'none';
    if (btnWA) btnWA.classList.remove('show');
    setBtn('btn-answer-agent', true); setBtn('btn-hangup-agent', true); setBtn('btn-voicemail-agent', true); setBtn('btn-mute-agent', true);
    stopRingTone();
    stopTimer();
    updateWALead('', '');
    setAvatar('idle');
    if (frame) frame.classList.remove('ringing');
  }
  if (state === 'ringing') {
    avatar.classList.add('ringing');
    panel.classList.add('ringing-call');
    // O status do atendente permanece visível no topo durante toda a ligação,
    // inclusive enquanto ela ainda está tocando.
    label.textContent = 'Em atendimento';
    sub.textContent   = 'Lead na linha — atenda agora';
    if (info) info.classList.add('show');
    document.getElementById('ci-name-agent').textContent  = name  || 'Desconhecido';
    setAvatar('ringing', name);
    if (frame) frame.classList.add('ringing');
    document.getElementById('ci-phone-agent').textContent = fmtPhone(phone);
    document.getElementById('ci-time-agent').textContent  = new Date().toLocaleTimeString('pt-BR');
    if (timer) timer.style.display = 'none';
    if (btnWA) btnWA.classList.remove('show');
    setBtn('btn-answer-agent', false); setBtn('btn-hangup-agent', false); setBtn('btn-voicemail-agent', true); setBtn('btn-mute-agent', true);
    updateWALead(name, phone);
    playRingTone();
  }
  if (state === 'active') {
    if (frame) frame.classList.remove('ringing');
    avatar.classList.add('active');
    panel.classList.add('active-call');
    label.textContent = 'Em atendimento';
    sub.textContent   = '';
    if (info) info.classList.add('show');
    if (timer) timer.style.display = 'block';
    if (btnWA) btnWA.classList.add('show');
    setBtn('btn-answer-agent', true); setBtn('btn-hangup-agent', false); setBtn('btn-voicemail-agent', false); setBtn('btn-mute-agent', false);
    stopRingTone();
    startTimer();
    currentName = name || document.getElementById('ci-name-agent').textContent;
    currentPhone = phone || document.getElementById('ci-phone-agent').textContent;
    updateWALead(currentName, currentPhone);
  }
}

function setBtn(id, disabled) {
  const el = document.getElementById(id);
  if (el) el.disabled = disabled;
}

function startTimer() {
  callStart = Date.now();
  timerInterval = setInterval(() => {
    const s = Math.floor((Date.now() - callStart) / 1000);
    document.getElementById('timer-agent').textContent = `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
  }, 1000);
}
function stopTimer() {
  clearInterval(timerInterval);
  const t = document.getElementById('timer-agent');
  if (t) t.textContent = '00:00';
}

// ─── Banner / WhatsApp / Util ───────────────────────────────────────────────

function showDialingBanner(name, phone) {
  const bn = document.getElementById('dialing-banner-agent');
  if (!bn) return;
  document.getElementById('db-name-agent').textContent = name || 'Desconhecido';
  document.getElementById('db-phone-agent').textContent = fmtPhone(phone);
  bn.classList.add('show');
  updateWALead(name, phone);
}
function hideDialingBanner() {
  const bn = document.getElementById('dialing-banner-agent');
  if (bn) bn.classList.remove('show');
}
function openWhatsAppAgent() {
  if (!waSidebarOpen) toggleWASidebar();
}

// ─── Campanha ───────────────────────────────────────────────────────────────

function activateCampaign(id, name) {
  currentCampaignId = id;
  campPaused = false;
  setCampaignInfo(id, name || `Campanha #${id}`, true);
}

function setCampaignInfo(id, label, running) {
  const info = document.getElementById('camp-info-agent');
  const span = document.getElementById('camp-name-agent');
  const btnStart = document.getElementById('btn-camp-start-agent');
  const btnP = document.getElementById('btn-camp-pause-agent');
  const btnR = document.getElementById('btn-camp-resume-agent');
  const btnS = document.getElementById('btn-camp-stop-agent');
  if (!info || !span) return;
  span.textContent = label;
  info.className = 'campaign-info-agent' + (running ? ' running' : (id ? ' paused' : ''));
  const hasCamp = !!id;
  if (btnS) btnS.disabled = !hasCamp;
  if (btnStart) btnStart.style.display = hasCamp ? 'none' : '';
  if (btnS) btnS.disabled = !hasCamp;
  if (running) {
    if (btnP) { btnP.style.display = ''; btnP.disabled = false; }
    if (btnR) btnR.style.display = 'none';
  } else {
    if (btnP) btnP.style.display = 'none';
    if (btnR) { btnR.style.display = campPaused ? '' : 'none'; btnR.disabled = !hasCamp; }
  }
}

// ─── Log ────────────────────────────────────────────────────────────────────

function addLog(name, phone, icon) {
  const list = document.getElementById('agent-log-list');
  if (!list) return;
  const empty = list.querySelector('.log-empty-agent');
  if (empty) empty.remove();
  const div = document.createElement('div');
  div.className = 'log-item-agent';
  div.innerHTML = `
    <span class="log-icon-agent">${icon}</span>
    <div>
      <div class="log-name-agent">${escapeHtml(name || 'Desconhecido')}</div>
      <div class="log-phone-agent">${escapeHtml(phone || '—')}</div>
    </div>
    <div class="log-time-agent">${new Date().toLocaleTimeString('pt-BR')}</div>`;
  list.insertBefore(div, list.firstChild);
}
function clearAgentLog() {
  const list = document.getElementById('agent-log-list');
  if (list) list.innerHTML = '<div class="log-empty-agent">Nenhuma chamada ainda</div>';
}

// ─── WhatsApp Sidebar ───────────────────────────────────────────────────────

function toggleWASidebar() {
  const sidebar = document.getElementById('sidebar-wa');
  const fab = document.getElementById('wa-fab');
  if (!sidebar) return;
  // A aba é fixa; a função permanece por compatibilidade com chamadas
  // antigas do softphone, mas nunca a oculta.
  waSidebarOpen = true;
  sidebar.classList.remove('closed');
  if (fab) fab.style.display = 'none';
}

async function loadWhatsAppData() {
  try {
    const [tplRes, ctRes] = await Promise.all([
      fetch(`${API_AGENT}/whatsapp/templates`),
      fetch(`${API_AGENT}/whatsapp/contacts`)
    ]);
    const templates = await tplRes.json();
    const contacts = await ctRes.json();
    waTemplates = Array.isArray(templates) ? templates : [];
    waContactsCache = Array.isArray(contacts) ? contacts : [];
    populateWAContactTemplates(templates);
    renderWATemplates(templates);
    renderWAContacts(contacts);
  } catch (e) { console.error('Erro WhatsApp:', e); }
}

function renderWATemplates(templates) {
  const list = document.getElementById('wa-template-list');
  if (!list) return;
  if (!templates?.length) { list.innerHTML = '<div class="wa-empty">Nenhum template</div>'; return; }
  list.replaceChildren();
  templates.forEach((template) => {
    const item = document.createElement('div');
    item.className = 'wa-tpl-item';

    const title = document.createElement('div');
    title.className = 'wa-tpl-title';
    title.textContent = template.title || '';

    const message = document.createElement('div');
    message.className = 'wa-tpl-msg';
    message.textContent = template.message || '';

    item.append(title, message);
    item.addEventListener('click', () => copyTemplate(template.message || ''));
    list.appendChild(item);
  });
}
function populateWAContactTemplates(templates) {
  const select = document.getElementById('wa-contact-template');
  if (!select) return;
  select.innerHTML = '<option value="">Sem template (abrir WhatsApp)</option>' +
    (Array.isArray(templates) ? templates : []).map(t =>
      `<option value="${escapeHtml(t.message || '')}">${escapeHtml(t.title || 'Template')}</option>`
    ).join('');
}
function renderWAContacts(contacts) {
  const list = document.getElementById('wa-contact-list');
  if (!list) return;
  if (!contacts?.length) { list.innerHTML = '<div class="wa-empty">Nenhum contato</div>'; return; }
  list.innerHTML = contacts.map(c => `
    <div class="wa-contact-item">
      <div>
        <div class="wa-contact-name">${escapeHtml(c.name || 'Desconhecido')}</div>
        <div class="wa-contact-phone">${fmtPhone(c.phone)}</div>
      </div>
      <div class="wa-contact-date">${c.status === 'sent' ? 'Enviado' : 'Pendente'}</div>
      <div class="wa-contact-actions">
        <button type="button" onclick="openWhatsAppContact(${c.id})">💬 Enviar</button>
        <button type="button" onclick="editWAContact(${c.id})">Editar</button>
        <button type="button" onclick="deleteWAContact(${c.id})">Excluir</button>
      </div>
    </div>
  `).join('');
}
function copyTemplate(msg) {
  navigator.clipboard.writeText(msg).then(() => alert('Template copiado!')).catch(() => {
    const ta = document.createElement('textarea');
    ta.value = msg; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); document.body.removeChild(ta);
    alert('Template copiado!');
  });
}
function openWhatsAppNumber(phone, message = '') {
  const num = (phone || '').replace(/\D/g, '');
  if (!num) return;
  const suffix = message ? `?text=${encodeURIComponent(message)}` : '';
  window.open(`https://wa.me/55${num}${suffix}`, '_blank');
}
function waContactFormValues() {
  const ddd = (document.getElementById('wa-contact-ddd')?.value || '').replace(/\D/g, '');
  const number = (document.getElementById('wa-contact-number')?.value || '').replace(/\D/g, '');
  return {
    name: (document.getElementById('wa-contact-name')?.value || '').trim(),
    phone: `${ddd}${number}`,
    template_used: document.getElementById('wa-contact-template')?.value || '',
    note: (document.getElementById('wa-contact-note')?.value || '').trim(),
  };
}
function clearWAContactForm() {
  waEditingContactId = null;
  document.getElementById('wa-contact-form')?.reset();
  const submit = document.getElementById('wa-contact-submit');
  if (submit) submit.textContent = 'Salvar e enviar';
}
async function saveWAContact(sendNow) {
  const status = document.getElementById('wa-contact-form-status');
  const body = waContactFormValues();
  if (!body.name) {
    if (status) status.textContent = 'Informe o nome do contato.';
    return;
  }
  if (!/^\d{2}9\d{8}$/.test(body.phone)) {
    if (status) status.textContent = 'Informe DDD + celular com 9 dígitos.';
    return;
  }
  body.status = sendNow ? 'sent' : 'pending';
  // Abre a janela durante o clique do usuário; navegadores bloqueiam popup
  // criado somente depois que o POST termina.
  const pendingWindow = sendNow ? window.open('about:blank', '_blank') : null;
  try {
    const editing = Boolean(waEditingContactId);
    const url = editing ? `${API_AGENT}/whatsapp/contacts/${waEditingContactId}` : `${API_AGENT}/whatsapp/contacts`;
    const res = await fetch(url, { method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Não foi possível salvar o contato');
    clearWAContactForm();
    if (status) status.textContent = 'Contato salvo.';
    await loadWhatsAppData();
    if (sendNow) {
      const message = body.template_used.replaceAll('{nome}', body.name);
      const url = `https://wa.me/55${String(data.phone).replace(/\D/g, '')}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
      if (pendingWindow && !pendingWindow.closed) pendingWindow.location.href = url;
      else openWhatsAppNumber(data.phone, message);
    }
  } catch (e) {
    if (pendingWindow && !pendingWindow.closed) pendingWindow.close();
    if (status) status.textContent = e.message;
  }
}
function editWAContact(id) {
  const c = waContactsCache.find(item => item.id === id);
  if (!c) return;
  waEditingContactId = id;
  document.getElementById('wa-contact-name').value = c.name || '';
  const digits = String(c.phone || '').replace(/\D/g, '');
  document.getElementById('wa-contact-ddd').value = digits.slice(0, 2);
  document.getElementById('wa-contact-number').value = digits.slice(2);
  document.getElementById('wa-contact-template').value = c.template_used || '';
  document.getElementById('wa-contact-note').value = c.note || '';
  const submit = document.getElementById('wa-contact-submit');
  if (submit) submit.textContent = 'Salvar e enviar alterações';
}
async function deleteWAContact(id) {
  if (!confirm('Excluir este contato do WhatsApp?')) return;
  const res = await fetch(`${API_AGENT}/whatsapp/contacts/${id}`, { method: 'DELETE' });
  const data = await res.json().catch(() => ({}));
  if (data.error) { alert(data.error); return; }
  await loadWhatsAppData();
}
function openWhatsAppContact(id) {
  const c = waContactsCache.find(item => item.id === id);
  if (!c) return;
  openWhatsAppNumber(c.phone, (c.template_used || '').replaceAll('{nome}', c.name || ''));
}
function openWhatsAppCurrentLead() {
  const phone = document.getElementById('wa-lead-phone').textContent.replace(/\D/g, '');
  if (!phone || phone === '—') return;
  window.open(`https://wa.me/55${phone}`, '_blank');
}
function updateWALead(name, phone) {
  const nameEl = document.getElementById('wa-lead-name');
  const phoneEl = document.getElementById('wa-lead-phone');
  const btn = document.getElementById('btn-wa-open-lead');
  if (nameEl) nameEl.textContent = name || '—';
  if (phoneEl) phoneEl.textContent = phone ? fmtPhone(phone) : '—';
  if (phoneEl) phoneEl.disabled = !phone;
  if (btn) btn.disabled = !phone;
}

// ─── Init ───────────────────────────────────────────────────────────────────

// O WebSocket operacional é exclusivo de gestores porque carrega PII de toda
// a campanha. O corretor recebe os dados da própria ligação pelo SIP.

// Se já existe sessão (cookie httpOnly, de um login anterior nesta mesma
// página ou na tela pública), autoprovisiona o softphone direto — sem pedir
// login de novo. Sem sessão nenhuma, mostra o login desta própria página.
async function restoreCorretorSession() {
  try {
    const res = await fetch(`${API_AGENT}/auth/me`);
    const data = await res.json();
    if (data.error) {
      showCorretorLoginBox('Ativar posição de atendimento', 'Selecione a posição deste computador e informe a chave fornecida pelo gerente.');
      await loadAttendantPositions();
      return;
    }
    if (!data.agent_id || data.role !== 'atendente') {
      showCorretorLoginBox('Ativar posição de atendimento', 'Selecione a posição deste computador e informe a chave fornecida pelo gerente.');
      await loadAttendantPositions();
      return;
    }
    selectedAgentId = data.agent_id;
    await afterCorretorLogin();
  } catch (e) {
    showCorretorLoginBox('Ativar posição de atendimento', 'Selecione a posição deste computador e informe a chave fornecida pelo gerente.');
    await loadAttendantPositions();
  }
}

restoreCorretorSession();

const secure = location.protocol === 'https:';
const wsEl = document.getElementById('sip-ws');
const domEl = document.getElementById('sip-domain');
// O endereço público passa pelo proxy TLS/Traefik; estes valores servem
// somente como fallback local antes do provisionamento.
if (wsEl) wsEl.value = `${secure ? 'wss' : 'ws'}://${location.host}/ws`;
if (domEl) domEl.value = location.hostname;

// ─── Sidebar mobile ─────────────────────────────────────────────────────────

function toggleSidebar() {
  document.querySelector('.sidebar').classList.toggle('open');
}
