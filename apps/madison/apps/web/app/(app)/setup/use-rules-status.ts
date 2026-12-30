'use client';

import { useQuery } from '@tanstack/react-query';

import { localMoment } from '@madison/core/limits/retry-time';
import { type RulesStatus, TRIES_AGAIN } from '@madison/core/madison/setup/rules-contract';

import { getJson } from '../paged-list';

export const RULES_KEY = ['madison-setup-rules'];

/** While the server makes rules, the line changes within seconds. */
const MAKING_POLL_MS = 3 * 1000;
/** A failed try is tried again by the scheduler, minutes later at the soonest. */
const POLL_MS = 60 * 1000;

/**
 * Madison's own rules on the chosen ad accounts, as the server records them: the server makes them when an ad account is chosen, and
 * the scheduler tries again after a failure. The page only reads. `enabled`: an ad account is chosen.
 */
export function useRulesStatus(enabled: boolean) {
  return useQuery({
    queryKey: RULES_KEY,
    // An answer without the list shows no line, and breaks nothing.
    queryFn: async () => (await getJson<{ rules?: RulesStatus[] }>('/api/setup/rules')).rules ?? [],
    enabled,
    refetchInterval: ({ state }) => (state.data?.some((rules) => rules.state === 'making') ? MAKING_POLL_MS : POLL_MS),
    retry: false,
  });
}

/** The button that a refusal for the right names (READ_ONLY and LIMITED of user-rules/zernio-rules-api.ts). */
const ALLOW_CHANGES = '“Allow changes”';

const quoted = (names: string[]) => names.map((name) => `“${name}”`).join(', ');

/** After a choice of the login: what is not on here, and what stays on another one. */
function toldLine({ elsewhere, off, absent, notMade, notAll, onlyTell }: NonNullable<RulesStatus['told']>): string {
  return [
    off.length > 0 ? `Desativadas no Zernio: ${quoted(off)}. Ative-as lá para recebê-las novamente.` : null,
    absent.length > 0 ? `Ausentes neste login: ${quoted(absent)}.` : null,
    notMade.length > 0 ? `Não criadas aqui porque estavam desativadas ou excluídas no login anterior: ${quoted(notMade)}.` : null,
    onlyTell.length > 0 ? `Os alertas do Madison apenas notificam. Outras ações das regras antigas permanecem nelas: ${quoted(onlyTell)}.` : null,
    notAll.length > 0 ? `Nem tudo foi importado para ${quoted(notAll)}. O restante permanece apenas no login anterior.` : null,
    elsewhere
      ? 'Alguns alertas do Madison também estão ativos em outro login no Zernio. Você pode receber o mesmo alerta duas vezes.'
      : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * One line for a person: the rules are being made, are ready, or failed, with the time of the next try when there is one.
 */
export function rulesLine(rules: RulesStatus, { saysRight = false }: { saysRight?: boolean } = {}): string {
  if (rules.state === 'making') return 'Criando regras de alerta…';
  if (rules.asks && rules.problem) return rules.problem;
  if (rules.state === 'ready') return ['Regras de alerta prontas.', rules.told && toldLine(rules.told)].filter(Boolean).join(' ');
  if (saysRight && rules.problem?.includes(ALLOW_CHANGES)) return 'Regras de alerta ainda não criadas.';
  const at = rules.nextTryAt ? localMoment(new Date(rules.nextTryAt)) : null;
  const problem = at ? rules.problem?.replace(TRIES_AGAIN, '').trim() : rules.problem;
  return ['Regras de alerta ainda não criadas.', problem, at ? `O Madison tentará novamente ${at}.` : null].filter(Boolean).join(' ');
}
