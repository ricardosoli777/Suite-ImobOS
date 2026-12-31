// imobOS Studio — Ditado por voz universal (Web Speech API pt-BR)
// Adiciona automaticamente um botão de microfone dentro de todos os <textarea>
// (e <input data-ditado="1">) em qualquer tela ou modal do Studio.
window.DITADO = (() => {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const TIPOS_BLOQUEADOS = new Set(['password', 'search', 'number', 'datetime-local', 'hidden', 'file', 'checkbox', 'radio']);
  const ICONE_MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><line x1="12" y1="18" x2="12" y2="21"/><line x1="8" y1="21" x2="16" y2="21"/></svg>';

  let recAtivo = null;
  let campoAtivo = null;
  let btnAtivo = null;
  let statusAtivo = null;
  let baseTexto = '';
  let textoFinal = '';
  let agendamentoObs = 0;

  function limparStatusUi() {
    if (btnAtivo) {
      btnAtivo.classList.remove('ouvindo');
      btnAtivo.setAttribute('aria-pressed', 'false');
      btnAtivo.title = 'Falar por voz (pt-BR)';
    }
    if (statusAtivo && statusAtivo.parentNode) statusAtivo.remove();
    statusAtivo = null;
    btnAtivo = null;
    campoAtivo = null;
  }

  function parar() {
    const r = recAtivo;
    recAtivo = null;
    if (r) {
      try { r.stop(); } catch {}
    }
    limparStatusUi();
  }

  function avisarSemSuporte(msg) {
    if (typeof avisar === 'function') avisar(msg);
    else console.warn('[ditado]', msg);
  }

  function mostrarStatus(wrap, texto) {
    if (statusAtivo && statusAtivo.parentNode) statusAtivo.remove();
    const s = document.createElement('span');
    s.className = 'dt-status';
    s.textContent = texto;
    wrap.appendChild(s);
    statusAtivo = s;
  }

  function alternarDitado(campo, btn, wrap) {
    if (campoAtivo === campo && recAtivo) {
      parar();
      return;
    }
    parar();

    if (!SpeechRec) {
      avisarSemSuporte('Seu navegador não suporta ditado por voz. Use Chrome ou Edge em HTTPS.');
      return;
    }
    if (campo.disabled || campo.readOnly) return;

    const r = new SpeechRec();
    r.lang = 'pt-BR';
    r.continuous = true;
    r.interimResults = true;

    const valAtual = String(campo.value || '');
    const sep = !valAtual.trim()
      ? ''
      : (/\s$/.test(valAtual) ? '' : (campo.tagName === 'TEXTAREA' ? '\n' : ' '));
    baseTexto = valAtual + sep;
    textoFinal = '';
    recAtivo = r;
    campoAtivo = campo;
    btnAtivo = btn;

    btn.classList.add('ouvindo');
    btn.setAttribute('aria-pressed', 'true');
    btn.title = 'Parar ditado por voz';
    mostrarStatus(wrap, 'Ouvindo… clique para parar');
    try { campo.focus(); } catch {}

    r.onresult = (ev) => {
      if (recAtivo !== r || !campo.isConnected) {
        parar();
        return;
      }
      let parcial = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const trecho = String(res[0]?.transcript || '');
        if (res.isFinal) textoFinal += (textoFinal && !/\s$/.test(textoFinal) ? ' ' : '') + trecho.trim();
        else parcial += trecho;
      }
      const combinado = [baseTexto + textoFinal, parcial.trim()].filter(Boolean).join(textoFinal ? ' ' : '');
      campo.value = combinado;
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      if (ev.results[ev.results.length - 1]?.isFinal) {
        campo.dispatchEvent(new Event('change', { bubbles: true }));
      }
    };

    r.onerror = (ev) => {
      const code = String(ev?.error || '');
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        avisarSemSuporte('Permissão de microfone negada no navegador.');
      } else if (code === 'no-speech') {
        // Silêncio temporário: apenas encerra limpo sem alertar
      } else if (code && code !== 'aborted') {
        avisarSemSuporte(`Erro no ditado por voz (${code}).`);
      }
      if (recAtivo === r) parar();
    };

    r.onend = () => {
      if (recAtivo === r) {
        recAtivo = null;
        limparStatusUi();
      }
    };

    try {
      r.start();
    } catch (e) {
      parar();
      avisarSemSuporte(`Não consegui iniciar o microfone: ${e.message}`);
    }
  }

  function elegivel(el) {
    if (!el || el.dataset?.ditadoPronto === '1') return false;
    if (el.hasAttribute('data-sem-ditado') || el.disabled || el.readOnly) return false;
    if (el.tagName === 'TEXTAREA') return true;
    if (el.tagName === 'INPUT' && el.dataset?.ditado === '1') {
      const tipo = String(el.type || 'text').toLowerCase();
      return !TIPOS_BLOQUEADOS.has(tipo);
    }
    return false;
  }

  function acoplarCampo(campo) {
    if (!elegivel(campo) || !campo.parentNode) return;
    campo.dataset.ditadoPronto = '1';
    campo.classList.add('dt-campo');

    const wrap = document.createElement('span');
    wrap.className = campo.tagName === 'INPUT' ? 'dt-wrap dt-wrap--input' : 'dt-wrap';
    campo.parentNode.insertBefore(wrap, campo);
    wrap.appendChild(campo);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dt-mic';
    btn.title = 'Falar por voz (pt-BR)';
    btn.setAttribute('aria-label', 'Ditar por voz');
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = ICONE_MIC;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      alternarDitado(campo, btn, wrap);
    });
    wrap.appendChild(btn);
  }

  function atualizar(raiz = document) {
    if (campoAtivo && !campoAtivo.isConnected) {
      parar();
    }
    const escopo = raiz && raiz.querySelectorAll ? raiz : document;
    escopo.querySelectorAll('textarea, input[data-ditado="1"]').forEach(acoplarCampo);
  }

  function iniciar() {
    atualizar(document);
    const obs = new MutationObserver(() => {
      if (agendamentoObs) return;
      agendamentoObs = requestAnimationFrame(() => {
        agendamentoObs = 0;
        atualizar(document);
      });
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();

  return { parar, atualizar };
})();
