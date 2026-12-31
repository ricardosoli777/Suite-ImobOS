/* imobOS Studio — Tela de Backup Automático no Google Drive */
window.GD = (() => {
  let estado = null;
  let popupMsgBound = false;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  async function req(url, opts = {}) {
    const r = await fetch(url, {
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || `HTTP ${r.status}`);
    return d;
  }

  function msg(id, texto, tipo = '') {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = texto || '';
    el.className = `gd-msg ${tipo}`;
  }

  function atualizarContador() {
    const cont = document.getElementById('contador-gdrive');
    if (!cont || !estado) return;
    cont.textContent = estado.conectado ? (estado.totalEnviados ? String(estado.totalEnviados) : 'OK') : '';
  }

  async function carregar() {
    estado = await req('/api/gdrive/status');
    atualizarContador();
    render();
  }

  function ligarListenerPopup() {
    if (popupMsgBound) return;
    popupMsgBound = true;
    window.addEventListener('message', (ev) => {
      if (ev.origin !== location.origin) return;
      if (ev.data?.tipo === 'gdrive-conectado') {
        carregar().then(() => {
          msg('gd-msg-auth', ev.data.ok ? 'Google Drive conectado com sucesso!' : 'Autorização não concluída.', ev.data.ok ? 'ok' : 'erro');
        }).catch(() => {});
      }
    });
  }

  async function salvarCredenciais() {
    const clientId = String(document.getElementById('gd-client-id')?.value || '').trim();
    const clientSecret = String(document.getElementById('gd-client-secret')?.value || '').trim();
    if (!clientId || !clientSecret) {
      msg('gd-msg-auth', 'Preencha Client ID e Client Secret.', 'erro');
      return;
    }
    try {
      msg('gd-msg-auth', 'Salvando credenciais no cofre…');
      await req('/api/gdrive/credenciais', { method: 'POST', body: JSON.stringify({ clientId, clientSecret }) });
      await carregar();
      msg('gd-msg-auth', 'Credenciais salvas com criptografia. Agora clique em Conectar Google Drive.', 'ok');
    } catch (e) {
      msg('gd-msg-auth', e.message, 'erro');
    }
  }

  async function conectar() {
    try {
      msg('gd-msg-auth', 'Gerando link de autorização segura (escopo drive.file)…');
      const d = await req('/api/gdrive/conectar', { method: 'POST', body: '{}' });
      const win = window.open(d.url, 'gdrive_oauth', 'width=560,height=680');
      if (!win) {
        msg('gd-msg-auth', 'Pop-up bloqueado. Permita pop-ups para abrir a tela do Google.', 'erro');
      } else {
        msg('gd-msg-auth', 'Conclua o login na janela do Google que acabou de abrir.');
      }
    } catch (e) {
      msg('gd-msg-auth', e.message, 'erro');
    }
  }

  async function desconectar(apagarCredenciais = false) {
    try {
      await req('/api/gdrive/desconectar', { method: 'DELETE', body: JSON.stringify({ apagarCredenciais }) });
      await carregar();
      msg('gd-msg-auth', apagarCredenciais ? 'Conta e credenciais removidas.' : 'Google Drive desconectado.', 'ok');
    } catch (e) {
      msg('gd-msg-auth', e.message, 'erro');
    }
  }

  async function salvarConfig() {
    try {
      msg('gd-msg-cfg', 'Salvando regras de pastas…');
      await req('/api/gdrive/config', {
        method: 'POST',
        body: JSON.stringify({
          ativo: Boolean(document.getElementById('gd-ativo')?.checked),
          pastaRaiz: document.getElementById('gd-raiz-nome')?.value || 'imobOS Studio',
          pastaVideos: document.getElementById('gd-vid-nome')?.value || 'Vídeos',
          pastaCarrosseis: document.getElementById('gd-car-nome')?.value || 'Carrosséis',
          organizarPorEstilo: Boolean(document.getElementById('gd-por-estilo')?.checked),
          enviarRoteiroELegenda: Boolean(document.getElementById('gd-enviar-txt')?.checked),
          limparLocalAposDias: Number(document.getElementById('gd-limpar-dias')?.value ?? 14),
        }),
      });
      await carregar();
      msg('gd-msg-cfg', 'Configuração salva.', 'ok');
    } catch (e) {
      msg('gd-msg-cfg', e.message, 'erro');
    }
  }

  async function sincronizarTodos() {
    try {
      msg('gd-msg-cfg', 'Enviando projetos prontos pendentes para o Google Drive…');
      const d = await req('/api/gdrive/sincronizar', { method: 'POST', body: '{}' });
      await carregar();
      const txt = `Concluído: ${d.enviados || 0} enviado(s), ${d.pulados || 0} já estavam salvos, ${d.erros || 0} erro(s).`;
      msg('gd-msg-cfg', txt, (d.erros || 0) > 0 ? 'erro' : 'ok');
    } catch (e) {
      msg('gd-msg-cfg', e.message, 'erro');
    }
  }

  async function reenviar(projetoId) {
    try {
      msg('gd-msg-cfg', `Reenviando ${projetoId}…`);
      const d = await req('/api/gdrive/sincronizar', { method: 'POST', body: JSON.stringify({ projetoId, forcar: true }) });
      await carregar();
      msg('gd-msg-cfg', d.ok ? `Reenviado para ${d.registro?.pastaDestino || 'o Drive'}.` : (d.motivo || 'Falha no envio.'), d.ok ? 'ok' : 'erro');
    } catch (e) {
      msg('gd-msg-cfg', e.message, 'erro');
    }
  }

  function render() {
    const raiz = document.getElementById('gd-raiz');
    if (!raiz || !estado) return;
    const cfg = estado.config || {};
    const hist = estado.historico || [];
    const r = esc(cfg.pastaRaiz || 'imobOS Studio');
    const v = esc(cfg.pastaVideos || 'Vídeos');
    const c = esc(cfg.pastaCarrosseis || 'Carrosséis');
    const linhaVideo = cfg.organizarPorEstilo !== false ? `${r} / ${v} / &lt;Nome do Estilo&gt; / video.mp4` : `${r} / ${v} / video.mp4`;

    raiz.innerHTML = `
      <div class="yt-topo">
        <div>
          <h1>Google <em>Drive</em></h1>
          <p class="sub">Backup automático em nuvem de todo criativo pronto, separando vídeos por estilo e carrosséis em pastas próprias (escopo mínimo <code>drive.file</code>).</p>
        </div>
        <div>
          <span class="gd-badge ${estado.conectado ? 'ok' : ''}">${estado.conectado ? `Conectado (${esc(estado.contaEmail || 'Google')})` : 'Desconectado'}</span>
        </div>
      </div>

      <div class="gd-grade">
        <div class="gd-card">
          <div class="gd-cab">
            <h2>1. Conexão OAuth Google (drive.file)</h2>
            <span class="gd-badge ${estado.temCredenciais ? 'ok' : ''}">${estado.temCredenciais ? 'Credenciais salvas' : 'Sem credenciais'}</span>
          </div>
          <p class="dica" style="margin:0">No Google Cloud Console, ative a <b>Google Drive API</b>, crie um cliente OAuth (Web) e autorize esta URI de redirecionamento:</p>
          <div class="gd-redirect">
            <code id="gd-redirect-uri">${esc(estado.redirectUri)}</code>
            <button type="button" class="botao fantasma" id="gd-btn-copy">Copiar URI</button>
          </div>
          <div class="gd-form-2">
            <div class="gd-campo">
              <label>Client ID</label>
              <input class="campo" id="gd-client-id" placeholder="${estado.temCredenciais ? `Salvo (${esc(estado.clientIdFim || '')})` : 'xxx.apps.googleusercontent.com'}" autocomplete="off">
            </div>
            <div class="gd-campo">
              <label>Client Secret</label>
              <input class="campo" id="gd-client-secret" type="password" placeholder="${estado.temCredenciais ? 'Salvo no cofre — preencha para trocar' : 'GOCSPX-...'}" autocomplete="off">
            </div>
          </div>
          <div class="gd-acoes">
            <button type="button" class="botao fantasma" id="gd-btn-creds">Salvar credenciais</button>
            <button type="button" class="botao primaria" id="gd-btn-conectar" ${estado.temCredenciais ? '' : 'disabled'}>Conectar Google Drive</button>
            ${estado.conectado ? '<button type="button" class="botao fantasma" id="gd-btn-desconectar">Desconectar</button>' : ''}
          </div>
          <div class="gd-msg" id="gd-msg-auth"></div>
        </div>

        <div class="gd-card">
          <div class="gd-cab">
            <h2>2. Estrutura de pastas automática</h2>
            <span class="gd-badge">${estado.totalEnviados || 0} salvo(s)</span>
          </div>
          <label class="gd-switch">
            <input type="checkbox" id="gd-ativo" ${cfg.ativo !== false ? 'checked' : ''}>
            Enviar automaticamente ao concluir cada vídeo ou carrossel
          </label>
          <label class="gd-switch">
            <input type="checkbox" id="gd-por-estilo" ${cfg.organizarPorEstilo !== false ? 'checked' : ''}>
            Separar vídeos em subpastas pelo nome do estilo
          </label>
          <label class="gd-switch">
            <input type="checkbox" id="gd-enviar-txt" ${cfg.enviarRoteiroELegenda !== false ? 'checked' : ''}>
            Incluir roteiro e legenda (.txt) junto da mídia
          </label>
          <div class="gd-form-2">
            <div class="gd-campo">
              <label>Pasta raiz</label>
              <input class="campo" id="gd-raiz-nome" value="${esc(cfg.pastaRaiz || 'imobOS Studio')}">
            </div>
            <div class="gd-campo">
              <label>Subpasta de vídeos</label>
              <input class="campo" id="gd-vid-nome" value="${esc(cfg.pastaVideos || 'Vídeos')}">
            </div>
          </div>
          <div class="gd-form-2">
            <div class="gd-campo">
              <label>Subpasta de carrosséis</label>
              <input class="campo" id="gd-car-nome" value="${esc(cfg.pastaCarrosseis || 'Carrosséis')}">
            </div>
            <div class="gd-campo">
              <label>Limpar mídia local após backup (dias · 0 = off)</label>
              <input class="campo" id="gd-limpar-dias" type="number" min="0" max="365" value="${esc(cfg.limparLocalAposDias ?? 14)}">
            </div>
          </div>
          <div class="gd-preview">
            🎬 ${linhaVideo}<br>
            🖼️ ${r} / ${c} / &lt;Título do Projeto&gt; / slide-01.jpg ...
          </div>
          <div class="gd-acoes">
            <button type="button" class="botao primaria" id="gd-btn-salvar">Salvar estrutura</button>
            <button type="button" class="botao fantasma" id="gd-btn-sync" ${estado.conectado ? '' : 'disabled'}>Sincronizar projetos prontos agora</button>
            <button type="button" class="botao fantasma" id="gd-btn-limpar-antigos">Limpar mídias antigas salvas</button>
          </div>
          <div class="gd-msg" id="gd-msg-cfg"></div>
        </div>
      </div>

      <div class="gd-card">
        <div class="gd-cab">
          <h2>Histórico de backups (${hist.length})</h2>
          <button type="button" class="botao fantasma" id="gd-btn-refresh">Atualizar</button>
        </div>
        <div class="gd-lista">
          ${hist.length ? hist.map((h) => `
            <div class="gd-item">
              <div class="gd-item-info">
                <div class="gd-item-tit">
                  ${esc(h.titulo || h.projetoId)}
                  <span class="gd-badge ${esc(h.status)}">${esc(h.status)}</span>
                  <span class="gd-badge">${h.tipoMidia === 'carrossel' ? 'Carrossel' : 'Vídeo'}</span>
                </div>
                <div class="gd-item-meta">
                  ${esc(h.pastaDestino || '')} · ${(h.arquivosEnviados || []).length} arquivo(s) · ${esc(h.criadoEm ? new Date(h.criadoEm).toLocaleString('pt-BR') : '')}
                  ${h.erro ? `<br><span style="color:#fca5a5">${esc(h.erro)}</span>` : ''}
                </div>
              </div>
              <div class="gd-item-acoes">
                ${h.driveFolderUrl ? `<a class="botao fantasma" href="${esc(h.driveFolderUrl)}" target="_blank" rel="noopener noreferrer">Abrir pasta</a>` : ''}
                <button type="button" class="botao fantasma" data-gd-reenviar="${esc(h.projetoId)}" ${estado.conectado ? '' : 'disabled'}>Reenviar</button>
              </div>
            </div>`).join('') : '<p class="dica">Nenhum backup enviado ainda. Conecte sua conta Google acima e clique em Sincronizar projetos prontos.</p>'}
        </div>
      </div>
    `;

    const btnCopy = document.getElementById('gd-btn-copy');
    if (btnCopy) btnCopy.onclick = () => {
      navigator.clipboard?.writeText(estado.redirectUri || '').then(() => msg('gd-msg-auth', 'URI copiada!', 'ok')).catch(() => {});
    };
    const btnCreds = document.getElementById('gd-btn-creds'); if (btnCreds) btnCreds.onclick = salvarCredenciais;
    const btnCon = document.getElementById('gd-btn-conectar'); if (btnCon) btnCon.onclick = conectar;
    const btnDes = document.getElementById('gd-btn-desconectar'); if (btnDes) btnDes.onclick = () => desconectar(false);
    const btnSalvar = document.getElementById('gd-btn-salvar'); if (btnSalvar) btnSalvar.onclick = salvarConfig;
    const btnSync = document.getElementById('gd-btn-sync'); if (btnSync) btnSync.onclick = sincronizarTodos;
    const btnLimpar = document.getElementById('gd-btn-limpar-antigos');
    if (btnLimpar) btnLimpar.onclick = async () => {
      try {
        msg('gd-msg-cfg', 'Verificando backups confirmados e limpando mídias antigas…');
        const d = await req('/api/gdrive/limpar-antigos', { method: 'POST', body: JSON.stringify({ dias: Number(document.getElementById('gd-limpar-dias')?.value ?? 14) }) });
        const mb = ((d.bytesLiberados || 0) / (1024 * 1024)).toFixed(1);
        msg('gd-msg-cfg', `Higiene concluída: ${d.projetosLimpos || 0} projeto(s), ${d.arquivosRemovidos || 0} arquivo(s), ${mb} MB liberados.`, 'ok');
      } catch (e) {
        msg('gd-msg-cfg', e.message, 'erro');
      }
    };
    const btnRef = document.getElementById('gd-btn-refresh'); if (btnRef) btnRef.onclick = carregar;
    raiz.querySelectorAll('[data-gd-reenviar]').forEach((b) => { b.onclick = () => reenviar(b.dataset.gdReenviar); });
  }

  return {
    abrir: () => {
      ligarListenerPopup();
      return carregar().catch((e) => console.error('[gdrive]', e));
    },
  };
})();
