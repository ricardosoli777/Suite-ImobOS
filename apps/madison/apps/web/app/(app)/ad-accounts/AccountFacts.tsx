import type { AccountDetails } from '@madison/core/madison/setup/account-details-contract';
import { formatAmount, formatDateTime } from '@madison/core/madison/format';
import { shiftDate } from '@madison/core/madison/schedule';

import { Skeleton } from '@/components/ui/skeleton';

import { browserTimeZone } from '../chat/chat-api';
import { dayRange } from '../ReportCard';

/** The figures end yesterday, and a daily check of today can still be on its way. */
const FRESH_DAYS = 2;

/** "Spend, last 7 days"; the days themselves when the figures are older, so that the label is never wrong. */
function spendLabel({ from, to }: { from: string; to: string }, timeZone: string, now = new Date()): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
  return to >= shiftDate(today, -FRESH_DAYS) ? 'Investimento, últimos 7 dias' : `Investimento, ${dayRange(from, to)}`;
}

function Fact({ label, children }: { label: string; children: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground tabular-nums [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/**
 * What Madison knows of an ad account that it works on, under its row. `details` is undefined while it is read. `paused`: its login or its
 * key does not reach it now, so Madison cannot watch it.
 */
export function AccountFacts({ details, paused }: { details: AccountDetails | undefined; paused: boolean }) {
  if (!details) return <Skeleton className="h-10 w-full" aria-label="Carregando detalhes" />;
  const { monitored, currency, timeZone, lastCheckAt, spend } = details;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 pt-1 @lg:grid-cols-3 @3xl:grid-cols-5">
      <Fact label="Monitorada">{!monitored ? 'Não' : paused ? 'Pausada' : 'Sim'}</Fact>
      <Fact label="Moeda">{currency}</Fact>
      <Fact label="Fuso horário">{timeZone}</Fact>
      <Fact label="Última verificação">{lastCheckAt ? formatDateTime({ iso: lastCheckAt, timeZone: browserTimeZone() }) : 'Nenhuma ainda'}</Fact>
      {spend ? <Fact label={spendLabel(spend, timeZone)}>{formatAmount({ value: spend.amount, currency })}</Fact> : null}
    </dl>
  );
}
