import type { AdsConnection, SetupStatus, ZernioKeyStatus, ZernioState } from '@madison/core/madison';
import { ZERNIO_FOR_ALERTS } from '@madison/core/madison/setup/cloud-keys-contract';

import type { PillVariant } from '@/components/ui/status-pill';

import { MADISON_PLATFORM_LABELS } from '../platform';

export interface StateText {
  label: string;
  variant: PillVariant;
  /** What is wrong and what to do; null when nothing is. */
  help: string | null;
}

const ZERNIO_TEXT: Record<ZernioState, StateText> = {
  connected: { label: 'Conectado', variant: 'success', help: null },
  no_key: { label: 'Sem chave', variant: 'warning', help: 'Peça ao administrador para adicionar uma chave Zernio às configurações do Madison.' },
  wrong_key: {
    label: 'Chave recusada',
    variant: 'danger',
    help: 'O Zernio recusou a chave configurada no Madison. Substitua-a nas configurações.',
  },
  unknown: { label: 'Sem resposta', variant: 'neutral', help: 'O Zernio não respondeu. O Madison tentará novamente.' },
};
/** Zernio has not answered yet: the rows of the ad platforms say so. */
export const ZERNIO_CHECKING: StateText = { label: 'Verificando…', variant: 'neutral', help: null };

/** With a key that a person can type in the page, the help says so in place of the settings. */
export function zernioText(
  state: ZernioState,
  key: ZernioKeyStatus | null = null,
  agentHasKey: boolean | null = null,
  { cloud = false, login = false }: { cloud?: boolean; login?: boolean } = {},
): StateText {
  if (login && state === 'no_key') return { label: 'Não conectado', variant: 'warning', help: null };
  if (login && state === 'wrong_key') return { label: 'Não está funcionando', variant: 'danger', help: null };
  if (cloud && state === 'no_key')
    return {
      label: 'Sem chave',
      variant: 'warning',
      help: key && !key.canStore ? 'O Madison não consegue salvar chaves agora. Tente em alguns minutos.' : null,
    };
  if (cloud && state === 'wrong_key') return { label: 'Chave recusada', variant: 'danger', help: 'Substitua por uma chave válida.' };
  if (state === 'connected' && agentHasKey === false) {
    return {
      label: 'Ausente nos chats',
      variant: 'warning',
      help: 'Os chats ainda não conseguem ler seus anúncios. Isso pode levar alguns minutos. Se persistir, verifique as configurações.',
    };
  }
  if (state === 'no_key' && key && !key.canStore) {
    return {
      label: 'Sem chave',
      variant: 'warning',
      help: 'Peça ao administrador para ativar o armazenamento de chaves ou adicionar a chave nas configurações.',
    };
  }
  if (!key?.canStore || key.source === 'env') return ZERNIO_TEXT[state];
  if (key.source === 'reconnect' && key.noLogin)
    return {
      label: 'Conexão encerrada',
      variant: 'danger',
      help: 'Use uma API Key ou remova ZERNIO_RULES_API_KEY do .env e reinicie o Madison para conectar novamente.',
    };
  if (key.source === 'reconnect')
    return {
      label: 'Reconectar',
      variant: 'danger',
      help: `Sua conexão com o Zernio expirou. Reconecte: suas configurações serão mantidas. ${ZERNIO_FOR_ALERTS}`,
    };
  if (key.source === 'login' && state === 'no_key') return ZERNIO_TEXT.unknown;
  if (key.needsOldSecret)
    return {
      label: 'Não legível',
      variant: 'danger',
      help: 'MADISON_SECRET_KEY não é a mesma de antes. Restaure a anterior no .env ou defina ZERNIO_API_KEY e reinicie o Madison.',
    };
  if (key.source === 'unreadable')
    return { label: 'Chave ilegível', variant: 'warning', help: 'O Madison não conseguiu ler a chave salva. Adicione-a novamente.' };
  if (state === 'no_key') return { label: 'Não conectado', variant: 'warning', help: null };
  if (state === 'wrong_key') return { label: 'Chave recusada', variant: 'danger', help: 'Substitua por uma chave válida.' };
  return ZERNIO_TEXT[state];
}

/** What this Madison uses for Zernio: the key of its settings, the owner's Zernio login, or a key that they typed. */
export function describeKey(key: ZernioKeyStatus | null): string | null {
  if (key?.source === 'env') return 'Chave das configurações do Madison';
  if (key?.source === 'login') return 'Seu login Zernio';
  return key?.source === 'stored' ? 'API Key' : null;
}

/** The chosen ad account has another connection in Zernio, and Madison is still on the one that ended. */
export const OLD_CONNECTION: StateText = {
  label: 'Conexão antiga',
  variant: 'warning',
  help: 'O Madison ainda usa uma conexão encerrada. Outra conexão no Zernio alcança esta conta de anúncio.',
};

export function adsText({ platform, state, issues }: Pick<AdsConnection, 'platform' | 'state' | 'issues'>): StateText {
  switch (state) {
    case 'connected':
      return issues.length > 0
        ? { label: 'Requer atenção', variant: 'warning', help: issues.join(' ') }
        : { label: 'Conectado', variant: 'success', help: null };
    case 'reconnect':
      return { label: 'Conexão encerrada', variant: 'danger', help: `Sua conexão com ${MADISON_PLATFORM_LABELS[platform]} expirou.` };
    case 'not_found':
      return { label: 'Escolher novamente', variant: 'warning', help: 'O Madison não alcança mais esta conta de anúncio no Zernio.' };
    case 'not_chosen':
      return { label: 'Não monitorada', variant: 'warning', help: null };
    case 'missing':
      return { label: 'Não conectado', variant: 'neutral', help: null };
    case 'no_access':
      return { label: 'Não visível', variant: 'neutral', help: 'Libere acesso às contas no Zernio para ver a saúde.' };
    case 'unknown':
      return { label: 'Desconhecido', variant: 'neutral', help: null };
  }
}

/** The platform has no login that works: its main button opens one. */
export const needsLogin = (state: AdsConnection['state']): boolean => state === 'missing' || state === 'reconnect';

/** The Codex sign-in of a Codex install, for its row. `line`: what to do when it does not work; the badge says the rest. */
export function codexText(model: Extract<NonNullable<SetupStatus['model']>, { runtime: 'codex' }>): StateText & { line: string | null } {
  const who = model.endpoint ? 'O endpoint' : 'A OpenAI';
  if (model.refused === 'key')
    return {
      label: 'Chave recusada',
      variant: 'danger',
      help: null,
      line:
        model.how === 'settings_key'
          ? `${who} recusou OPENAI_API_KEY no .env: substitua por uma chave válida.`
          : `${who} recusou a API Key: substitua no painel acima por uma chave válida.`,
    };
  if (model.endpointKeyMissing)
    return {
      label: 'Chave necessária',
      variant: 'warning',
      help: null,
      line: 'O Codex usa um endpoint personalizado sem chave. Informe a chave no painel acima ou via OPENAI_API_KEY no .env.',
    };
  if (model.refused === 'login_key')
    return {
      label: 'Chave recusada',
      variant: 'danger',
      help: null,
      line: 'A OpenAI recusou a chave usada no login do Codex. Informe uma chave acima ou faça login novamente.',
    };
  if (model.refused === 'login')
    return { label: 'Login necessário', variant: 'warning', help: null, line: 'Seu login do ChatGPT expirou. Faça login novamente.' };
  if (model.how !== null) return { label: 'Conectado', variant: 'success', help: null, line: null };
  return { label: 'Desconhecido', variant: 'neutral', help: null, line: null };
}

export function claudeText({ claude, agentDown, model }: Pick<SetupStatus, 'claude' | 'agentDown' | 'model'>): StateText {
  if (agentDown) return { label: 'Sem resposta', variant: 'danger', help: 'O serviço do agente não responde. Verifique se está ativo.' };
  if (model && model.runtime !== 'claude' && claude?.state !== 'ok') return { label: 'Não utilizado', variant: 'neutral', help: null };
  if (claude?.state === 'needed') return { label: 'Login necessário', variant: 'warning', help: null };
  if (claude?.state === 'ok') return { label: 'Conectado', variant: 'success', help: null };
  return { label: 'Desconhecido', variant: 'neutral', help: null };
}
