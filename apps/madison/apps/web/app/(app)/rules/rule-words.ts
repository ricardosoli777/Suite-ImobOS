import { formatExactAmount } from '@madison/core/madison/format';
import {
  type ChangedValue,
  type RuleApproval,
  type ChangeStep,
  type RuleChange,
  type RuleComparedTo,
  type RuleDraft,
  type RuleOperator,
  type RuleFilter,
  type RuleTime,
} from '@madison/core/madison/user-rules/contract';
import { valueWords } from '@/components/ads/changes/change-fields';

/** Zernio's names as words. A name that is not here shows as Zernio writes it, so a new metric in the catalogue still works. */
const METRICS: Record<string, string> = {
  spend: 'Gasto',
  impressions: 'Impressões',
  clicks: 'Cliques',
  conversions: 'Conversões',
  ctr: 'CTR %',
  cpc: 'CPC',
  cpm: 'CPM',
  cpa: 'CPA',
  roas: 'ROAS',
  reach: 'Alcance',
  frequency: 'Frequência',
  daily_budget: 'Orçamento diário',
  budget_used: 'Orçamento usado %',
  day_of_month: 'Dia do mês',
  working_day_of_month: 'Dia útil do mês',
  search_impression_share: 'Parcela de impressões de pesquisa %',
  search_budget_lost_impression_share: 'Parcela de pesquisa perdida por orçamento %',
  search_rank_lost_impression_share: 'Parcela de pesquisa perdida por classificação %',
};
const WINDOWS: Record<string, string> = {
  today: 'hoje',
  yesterday: 'ontem',
  last_3d: 'últimos 3 dias',
  last_7d: 'últimos 7 dias',
  last_14d: 'últimos 14 dias',
  last_30d: 'últimos 30 dias',
  this_month: 'este mês',
  last_month: 'mês passado',
  last_complete_hour: 'última hora completa',
  last_3h: 'últimas 3 horas',
  today_so_far: 'hoje até agora',
};
const LEVELS: Record<string, string> = {
  campaign: 'Campanhas',
  adset: 'Conjuntos de anúncios',
  ad: 'Anúncios',
  keyword: 'Palavras-chave',
  search_term: 'Termos de pesquisa',
};
/** A rank's value is how many: `in the top 3`. */
export const COMPARISONS: Record<RuleOperator, string> = {
  '>': 'acima de',
  '>=': 'pelo menos',
  '<': 'abaixo de',
  '<=': 'no máximo',
  top: 'entre os primeiros',
  bottom: 'entre os últimos',
};
/** What the value of a condition counts in, when it is compared to something: `Spend at least 1.6 × its usual (today)`. */
const COMPARED_TO: Record<RuleComparedTo, string> = {
  usual: '× o habitual',
  usual_deviation: 'desvios habituais acima do normal',
  previous_period: '× o período anterior',
  campaign: '× a campanha',
};
/** `× its usual`, or for a window of days `× last 7 days`, `× 14 to 8 days ago`. */
export const comparedToLabel = (compareTo: string) => COMPARED_TO[compareTo as RuleComparedTo] ?? `× ${windowLabel(compareTo)}`;
/** The other value is of a time of its own (`last_7d`), not of the same one. */
export const comparesWithWindow = (compareTo: string) => !Object.hasOwn(COMPARED_TO, compareTo);
const FILTER_FIELDS: Record<string, string> = {
  name: 'Nome',
  campaign_name: 'Nome da campanha',
  adset_name: 'Nome do conjunto de anúncios',
  goal: 'Objetivo',
  days_since_goal_change: 'Dias desde a mudança de objetivo',
  days_since_budget_change: 'Dias desde a mudança de orçamento',
};
export const FILTER_OPS: Record<RuleFilter['op'], string> = {
  contains: 'contém',
  not_contains: 'não contém',
  equals: 'é',
  not_equals: 'não é',
  starts_with: 'começa com',
};
const DAYS: Record<RuleTime['days'][number], string> = {
  mon: 'Segunda-feira',
  tue: 'Terça-feira',
  wed: 'Quarta-feira',
  thu: 'Quinta-feira',
  fri: 'Sexta-feira',
  sat: 'Sábado',
  sun: 'Domingo',
};
export const dayLabel = (day: RuleTime['days'][number]) => DAYS[day];
const UNITS: Record<string, [one: string, many: string]> = { m: ['minuto', 'minutos'], h: ['hora', 'horas'], d: ['dia', 'dias'] };

const CHANGES: Record<ChangeStep['type'] | 'ads.activate' | 'ads.duplicate' | 'ads.edit_name' | 'ads.reallocate_budget', string> = {
  'ads.pause': 'Pausar',
  'ads.change_budget': 'Aumentar ou reduzir o orçamento diário',
  'ads.set_budget': 'Definir um orçamento diário fixo',
  'ads.change_target': 'Aumentar ou reduzir o alvo de lance',
  'ads.set_target': 'Definir um alvo de lance fixo',
  'ads.change_bid': 'Aumentar ou reduzir o limite de lance',
  'ads.set_bid': 'Definir um limite de lance fixo',
  'ads.activate': 'Retomar',
  'ads.duplicate': 'Duplicar',
  'ads.edit_name': 'Renomear',
  'ads.reallocate_budget': 'Mover orçamento diário',
};
const REASONS: Record<string, string> = {
  awaiting_approval: 'Aguardando aprovação',
  at_limit: 'Já estava no limite',
  already_at_amount: 'Já estava nesse valor',
  budget_unknown: 'O orçamento é desconhecido',
  approval_rejected: 'Uma pessoa rejeitou',
  approval_expired: 'Ninguém aprovou a tempo',
  no_longer_matches: 'Não atende mais à regra',
  changed_since_request: 'Foi alterado após a solicitação',
  automation_off: 'A regra estava desligada, ou todas as regras da conta ou equipe',
  automation_changed: 'A regra mudou após a solicitação',
  approval_cancelled: 'A solicitação foi cancelada',
  already_paused: 'Já estava pausado',
  already_active: 'Já estava ativo',
  no_live_ads: 'Não tem anúncios ativos',
  budget_not_daily: 'Não tem orçamento diário',
  budget_shared: 'Usa um orçamento compartilhado',
  budget_level_mismatch: 'O orçamento está definido em outro nível',
  no_bid_cap: 'Não tem limite de lance ou meta de custo por resultado',
  no_target_cpa: 'Não tem CPA alvo',
  no_target_roas: 'Não tem ROAS alvo',
  portfolio_bid_strategy: 'O alvo está em uma estratégia de lance de portfólio',
  unsupported_bid_strategy: 'A estratégia de lance não tem alvo',
  daily_limit_reached: 'A regra atingiu o limite diário de alterações',
  limit_reached: 'O limite diário de aumentos de orçamento na Zernio foi atingido',
  ads_allowance_exceeded: 'A cota de anúncios na Zernio foi esgotada',
};

const spaced = (name: string) => name.replace(/_/g, ' ');
export const metricLabel = (metric: string) => METRICS[metric] ?? spaced(metric);
/** `last 7 days`, `14 to 8 days ago`, and `2 days ago` for a window of one day. */
export const windowLabel = (window: string) =>
  WINDOWS[window] ?? spaced(window.replace(/^(\d+)_to_\1_days_ago$/, (_, day: string) => `${day} ${day === '1' ? 'dia' : 'dias'} atrás`));
/** The window after a value: `over the last 3 days`, `from 8 to 2 days ago`, `yesterday`. */
export const windowPhrase = (window: string) => {
  const label = windowLabel(window);
  if (window === 'last_complete_hour') return `na ${label}`;
  if (/^last_\d/.test(window)) return `nos ${label}`;
  return /^\d+ to \d/.test(label) ? `de ${label}` : label;
};
/** A name of a metric inside a sentence: `spend`, but `CPC` stays as it is. */
export const inSentence = (label: string) => (/^[A-Z]{2}/.test(label) ? label : label.toLowerCase());
/** The metrics that are a count of something. */
export const PLURAL_METRICS: ReadonlySet<string> = new Set(['clicks', 'impressions', 'conversions']);
/** What adds up over days. None of it can be below 0. A result of the customer's own can: it can be a loss. */
export const ADDS_UP: ReadonlySet<string> = new Set(['spend', 'impressions', 'clicks', 'conversions', 'reach']);
export const levelLabel = (level: string) => LEVELS[level] ?? spaced(level);
export const filterFieldLabel = (field: string) => FILTER_FIELDS[field] ?? spaced(field);

export const changeLabel = (type: string) => CHANGES[type as keyof typeof CHANGES] ?? spaced(type.replace(/^ads\./, ''));

/** With the decimals, also above 1,000: an old and a new amount can differ by less than one. The same form as every amount of Rules. */
/** The metrics whose value is an amount of the ad account's money. */
export const MONEY_METRICS: ReadonlySet<string> = new Set(['spend', 'cpc', 'cpm', 'cpa', 'daily_budget']);

const exactMoney = (value: number, currency: string) => formatExactAmount({ value, currency });

type ShownChange = ChangedValue & { type: string; currency?: string | null };
const valueText = ({ value, money, currency }: { value: number | string; money: boolean; currency?: string | null }) =>
  typeof value === 'number' && money && currency ? exactMoney(value, currency) : String(value);

/** `Set a fixed daily budget: 50 EUR to 40 EUR`. Zernio gives no new value for a change that was not made, and none at all for a pause. */
export function changeText({ type, from, to, money, currency }: ShownChange): string {
  const shown = (value: number | string) => valueText({ value, money, currency });
  if (to === null) return from === null ? changeLabel(type) : `${changeLabel(type)}, era ${shown(from)}`;
  return `${changeLabel(type)}: ${from === null ? '' : `${shown(from)} para `}${shown(to)}`;
}

/** `dailyBudget` -> `daily budget`. */
const wordsOf = (name: string) => spaced(name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase());

/** All that a change does that waits for a person: the main value, and each other one under its name. */
export function approvalText({
  change: { others, ...change },
  platform,
  currency,
}: {
  change: RuleApproval['changes'][number];
  platform: RuleApproval['platform'];
  currency?: string | null;
}): string {
  const rest = others.map(({ name, from, to, money }) => {
    const shown = (value: number | string, isMoney: boolean) =>
      typeof value === 'string' ? valueWords({ key: name, value, platform }) : valueText({ value, money: isMoney, currency });
    // Zernio can leave a value that stays out of the new ones.
    if (to === null) return `${wordsOf(name)} agora: ${shown(from ?? 'nenhum', money)}`;
    if (from === to) return `${wordsOf(name)} continua ${shown(to, money)}`;
    return `${wordsOf(name)}: ${from === null ? '' : `${shown(from, money)} para `}${shown(to, money)}`;
  });
  return [changeText({ ...change, currency }), ...rest].join(', ');
}

/** What an undo of this change does. */
export function undoText({ name, type, from, to, money, currency }: ShownChange & { name: string }): string {
  if (type === 'ads.pause') return `"${name}" volta a rodar e pode gastar novamente.`;
  if (type === 'ads.activate') return `"${name}" volta a ficar pausado.`;
  const shown = (value: number | string | null) => (value === null ? 'o valor anterior' : valueText({ value, money, currency }));
  return `"${name}" volta ${to === null ? '' : `de ${shown(to)} `}para ${shown(from)}.`;
}

/** Why Zernio left a change out or could not make it: a code of ours in words, or the platform's own sentence. */
export const reasonLabel = (reason: string) => REASONS[reason] ?? (/^[a-z_]+$/.test(reason) ? spaced(reason) : reason);

/** `1d` -> `1 day`. */
export function durationLabel(duration: string): string {
  const [, count, unit] = /^(\d+)([mhd])$/.exec(duration) ?? [];
  const words = UNITS[unit];
  return words ? `${count} ${words[count === '1' ? 0 : 1]}` : duration;
}

/** `Raises the daily budget by 20%, stopping at 100 USD`. A budget, a bid cap and a target CPA are money: they carry the `currency` when it is known. */
export function changeSentence(step: ChangeStep, currency?: string): string {
  if (step.type === 'ads.pause') return 'Pausa os itens';
  if (step.type === 'ads.activate') return 'Retoma os itens';
  const what = step.type.endsWith('budget')
    ? 'o orçamento diário'
    : step.type.endsWith('bid')
      ? 'o limite de lance'
      : `o ${'target' in step ? step.target.toUpperCase() : ''} alvo`;
  const money = !('target' in step) || step.target === 'cpa';
  const shown = (value: number) => (money && currency ? formatExactAmount({ value, currency }) : String(value));
  if ('amount' in step) return `Define ${what} para ${shown(step.amount)}`;
  return step.direction === 'increase'
    ? `Aumenta ${what} em ${step.percent}%, parando em ${shown(step.limit)}`
    : `Reduz ${what} em ${step.percent}%, parando em ${shown(step.limit)}`;
}

/** Empty for a rule that acts at the first match. */
export const confirmSentence = ({ confirmChecks }: Pick<RuleDraft, 'confirmChecks'>) =>
  confirmChecks > 1 ? ` Age após ${confirmChecks} verificações seguidas.` : '';

const times = (count: number) => `${count} ${count === 1 ? 'alteração' : 'alterações'}`;
export const limitsSentence = ({ cooldown, maxChangesPerDay, maxChangesPerObject }: RuleChange) =>
  `No máximo ${times(maxChangesPerDay)} por dia no total${maxChangesPerObject ? `, ${times(maxChangesPerObject)} por item durante toda a regra` : ''}, e ${durationLabel(cooldown)} entre duas alterações no mesmo item`;

/** `1h` -> `Every hour`, `15m` -> `Every 15 minutes`. */
export function everyLabel(every: string): string {
  const [, count, unit] = /^(\d+)([mhd])$/.exec(every) ?? [];
  const words = UNITS[unit];
  if (!words) return every;
  return count === '1' ? `A cada ${words[0]}` : `A cada ${count} ${words[1]}`;
}

/** `On Monday and Friday at 06:00`, in the ad account's time zone. */
function timesLabel([time]: RuleTime[]): string {
  if (!time) return '';
  const days =
    time.days.length === 7
      ? 'Todos os dias'
      : `${time.days
          .map(dayLabel)
          .join(', ')
          .replace(/, ([^,]*)$/, ' e $1')}`;
  return `${days} às ${time.at}`;
}

/** When the rule checks: `Every hour`, or `On Monday at 06:00`. */
export const scheduleLabel = ({ every, times: at }: Pick<RuleDraft, 'every' | 'times'>) =>
  every === null ? timesLabel(at) : everyLabel(every);

const filterText = ({ field, op, value }: RuleFilter) => `${filterFieldLabel(field).toLowerCase()} ${FILTER_OPS[op]} "${value}"`;

/** `Campaigns with name contains "Brand"`: what the rule looks at. Its conditions are rows of their own. */
export const ruleSubject = ({ level, filters }: Pick<RuleDraft, 'level' | 'filters'>) =>
  `${levelLabel(level)}${filters.length ? ` onde ${filters.map(filterText).join(' e ')}` : ''}`;

/** For a member of a cloud workspace, in the form and next to a draft. */
export const OWNER_CHANGES_ADS = 'Apenas um proprietário do espaço pode criar uma regra que altera anúncios.';
/** Under an open rule that changes ads, for the same person. */
export const OWNERS_RULE = 'Esta regra pode alterar anúncios. Apenas um proprietário do espaço pode editá-la ou ativá-la.';
