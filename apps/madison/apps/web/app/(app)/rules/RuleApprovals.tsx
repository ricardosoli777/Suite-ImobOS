'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { NoticeBar } from '@/components/shell/NoticeBar';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/sonner';
import { formatDateTime } from '@madison/core/madison/format';
import type { ApprovalOutcome, RuleApproval } from '@madison/core/madison/user-rules/contract';
import { withUnseenShown } from '@/libs/unseen-signs';
import { browserTimeZone } from '../chat/chat-api';
import { sameProblem } from '@/components/ui/wait-status';
import { ErrorMark } from '@/components/ui/marks';
import { ErrorBanner, MADISON_QUERY_KEY, POLLING } from '../paged-list';
import { useAccountCurrencies } from '../platform';
import { RuleName } from './RuleName';
import { decide, listApprovals } from './rules-api';
import { approvalText, reasonLabel } from './rule-words';

export const APPROVALS_KEY = [...MADISON_QUERY_KEY, 'rule-approvals'];

/** Says only what Zernio said: a change it left out or could not make is named with its reason, and is no success. */
function showOutcome({ done, results }: ApprovalOutcome): void {
  const long = { duration: 10_000 };
  if (!done) {
    toast.warning(
      'A Zernio recebeu sua aprovação, mas ainda não informou o que alterou. Confira as alterações feitas por regras em alguns minutos. Se a solicitação continuar aguardando aqui, aprove novamente.',
      long,
    );
    return;
  }
  const made = results.filter(({ status }) => status === 'applied').length;
  const others = results
    .filter(({ status }) => status !== 'applied')
    .map(
      ({ name, status, reason }) =>
        `${withUnseenShown(name)}: ${status === 'unknown' ? 'a plataforma de anúncios não deu uma resposta clara, confira lá' : reason ? reasonLabel(reason) : status}`,
    );
  if (others.length === 0) toast.success(made === 1 ? '1 alteração feita' : `${made} alterações feitas`);
  else toast.warning(`${made} de ${results.length} alterações feitas. ${others.join('. ')}`, long);
}

/** The changes that wait for a person. Only an approver that the rule names gets the buttons, and the server checks it again. */
export function RuleApprovals({
  asking,
  refresh,
  shownError,
}: {
  /** False while no rule asks first: then nothing can wait. */
  asking: boolean;
  refresh: () => Promise<unknown>;
  /** An error the page already shows, so the same reason does not appear twice. */
  shownError?: string;
}) {
  const approvals = useQuery({ queryKey: APPROVALS_KEY, queryFn: listApprovals, enabled: asking, ...POLLING });
  const [approving, setApproving] = useState<RuleApproval | null>(null);
  const decision = useMutation({
    mutationFn: decide,
    onSuccess: (outcome, { decision: made }) => {
      setApproving(null);
      if (made === 'reject') toast.success('Rejeitada. Nada foi alterado.');
      else showOutcome(outcome);
    },
    onError: (error: Error, { decision: made }) => {
      if (made === 'reject') toast.error(error.message, { duration: 6000 });
    },
    onSettled: () => {
      void refresh();
    },
  });
  const send = (approval: RuleApproval, made: 'approve' | 'reject') =>
    decision.mutate({ approval, decision: made, requestId: crypto.randomUUID() });
  const currencyOf = useAccountCurrencies();
  const changeLine = ({ customerId, platform }: RuleApproval, change: RuleApproval['changes'][number]) =>
    withUnseenShown(`${change.name}: ${approvalText({ change, platform, currency: currencyOf(customerId) })}`);
  const { items, unread, complete } = (asking && approvals.data) || { items: [], unread: [], complete: true };
  // The dialog stays outside the list: the request can leave the list while the dialog still has an error to show.
  return (
    <>
      {asking && approvals.error && !sameProblem(approvals.error.message, shownError) ? (
        <ErrorBanner message={approvals.error.message} />
      ) : null}
      {unread.length > 0 ? (
        <NoticeBar tone="warning" title="Nem todas as alterações aguardando aprovação puderam ser lidas.">
          {`Confira na Zernio: ${unread.map(withUnseenShown).join(', ')}.`}
        </NoticeBar>
      ) : null}
      {complete ? null : (
        <NoticeBar tone="warning" title="Nem todas as regras foram lidas ainda, então mais alterações podem aguardar aprovação.">
          Recarregue a página ou confira na Zernio.
        </NoticeBar>
      )}
      {items.length > 0 ? (
        <section aria-labelledby="rule-approvals" className="overflow-hidden rounded-lg border border-border bg-card">
          <header className="flex h-10 items-center gap-2 border-b border-border px-4">
            <span className="h-1.5 w-1.5 rounded-full bg-foreground" aria-hidden />
            <h2 id="rule-approvals" className="text-sm font-medium">
              Aguardando aprovação
            </h2>
            <span className="text-sm text-muted-foreground tabular-nums">{items.length}</span>
          </header>
          <div className="divide-y divide-border">
            {items.map((approval) => (
              <div
                key={approval.id}
                role="group"
                aria-label={approval.ruleName}
                className="flex flex-col gap-3 px-4 py-3 text-sm sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <RuleName name={withUnseenShown(approval.ruleName)} platform={approval.platform} />
                  <ul className="space-y-0.5 pl-7 text-muted-foreground">
                    {approval.changes.map((change) => (
                      <li key={change.id} className="wrap-anywhere">
                        {changeLine(approval, change)}
                      </li>
                    ))}
                  </ul>
                  <p className="pl-7 text-xs text-muted-foreground">
                    {`${approval.canDecide ? '' : approval.emailed ? 'Você decide isto pelo link no e-mail da Zernio, não aqui. ' : `${approval.approvers.join(', ')} pode decidir. `}Sem resposta até ${formatDateTime({ iso: approval.expiresAt, timeZone: browserTimeZone() })}, nada muda.`}
                  </p>
                </div>
                {approval.canDecide ? (
                  <div className="flex shrink-0 gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={decision.isPending}
                      loading={
                        decision.isPending && decision.variables.decision === 'reject' && decision.variables.approval.id === approval.id
                      }
                      onClick={() => send(approval, 'reject')}
                    >
                      Rejeitar
                    </Button>
                    <Button
                      size="sm"
                      disabled={decision.isPending}
                      onClick={() => {
                        decision.reset();
                        setApproving(approval);
                      }}
                    >
                      Aprovar
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <ConfirmDialog
        open={approving !== null}
        onOpenChange={(open) => {
          if (!open && !decision.isPending) setApproving(null);
        }}
        destructive={false}
        title="Fazer estas alterações?"
        confirmLabel="Aprovar"
        loading={decision.isPending}
        onConfirm={() => {
          if (approving) send(approving, 'approve');
        }}
        consequences={approving?.changes.map((change) => changeLine(approving, change))}
        description={
          <>
            A Zernio altera seus anúncios ativos agora. Ela ignora alterações que não se encaixam mais na regra.
            {decision.error ? (
              <span role="alert" className="mt-2 block text-foreground">
                <ErrorMark />
                {decision.error.message}
              </span>
            ) : null}
          </>
        }
      />
    </>
  );
}
