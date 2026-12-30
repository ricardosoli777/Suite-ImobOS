'use client';

import type { StoppedRules } from '@madison/core/madison/user-rules/contract';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/sonner';
import { ErrorMark } from '@/components/ui/marks';
import { MADISON_QUERY_KEY } from '../paged-list';
import { RULES_ON_KEY } from '../settings/cloud-keys-api';
import { stopAutomaticRules } from './rules-api';

/** The key of a stop, from each page that has one. */
const STOP_KEY = [...MADISON_QUERY_KEY, 'stop-automatic-rules'];
/** Whether a stop runs. A disconnect in that time would end it, and hide the names of the rules that are still on. */
export const useStopsRules = () => useIsMutating({ mutationKey: STOP_KEY }) > 0;

const rulesWord = (count: number) => (count === 1 ? '1 regra automática' : `${count} regras automáticas`);

const canStillBeOn = ({ failed, unsure }: StoppedRules) => failed.length > 0 || unsure !== null;

type Left = StoppedRules & { error?: string };

/**
 * The answer of a stop after which rules can still be on. A long list of names scrolls, so that the buttons under it stay on the screen.
 * `error`: a new try got no answer. Then only that is true now, with the names of the rules that can still be on.
 */
export const WhatIsLeft = ({ stopped, failed, unsure, error }: Left) => (
  <>
    {(error
      ? [error, failed.length > 0 ? `Estas regras${unsure ? ', e talvez outras,' : ''} ainda podem alterar seus anúncios:` : null]
      : [
          stopped.length > 0 ? `${rulesWord(stopped.length)} ${stopped.length === 1 ? 'pausada' : 'pausadas'}.` : null,
          unsure,
          failed.length > 0
            ? 'Estas regras ainda podem alterar seus anúncios. Tente novamente ou pause-as na Zernio:'
            : 'Tente novamente ou pause suas regras na Zernio.',
        ]
    )
      .filter(Boolean)
      .join(' ')}
    {failed.length > 0 ? (
      <span className="mt-2 block max-h-48 overflow-y-auto text-foreground [overflow-wrap:anywhere]">
        {failed.map((name, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- two rules can have the same name
          <span key={index} className="block">
            {name}
          </span>
        ))}
      </span>
    ) : null}
  </>
);

/** A stop, and what is left after its last try: null when no rule can be on. It stays on the screen until a new try has its answer. */
export function useStop({ onStopped, refresh }: { onStopped?: (stopped: string[]) => void; refresh?: () => Promise<unknown> } = {}) {
  const client = useQueryClient();
  const [left, setLeft] = useState<Left | null>(null);
  const stop = useMutation({
    mutationKey: STOP_KEY,
    mutationFn: stopAutomaticRules,
    onSuccess: (answer) => {
      const more = canStillBeOn(answer);
      setLeft(more ? answer : null);
      if (!more) onStopped?.(answer.stopped);
    },
    onError: ({ message }) => setLeft((last) => ({ stopped: [], failed: [], unsure: null, ...last, error: message })),
    // Not waited for: a slow list or count must not hold back an error or the next try.
    onSettled: () => {
      void refresh?.();
      void client.invalidateQueries({ queryKey: RULES_ON_KEY });
    },
  });
  return { stop, left, forget: () => setLeft(null) };
}

/** The one switch that pauses every rule that changes ads without asking. It stays on the page when the list cannot be read. */
export function StopAutomatic({ refresh }: { refresh: () => Promise<unknown> }) {
  const [asking, setAsking] = useState(false);
  const { stop, left, forget } = useStop({
    refresh,
    onStopped: (stopped) => {
      setAsking(false);
      toast.success(stopped.length === 0 ? 'A Madison não encontrou nenhuma regra automática ativa' : `${rulesWord(stopped.length)} ${stopped.length === 1 ? 'pausada' : 'pausadas'}`);
    },
  });
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          forget();
          setAsking(true);
        }}
      >
        Parar todas as regras automáticas
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={(open) => {
          if (!open && !stop.isPending) setAsking(false);
        }}
        title={left ? 'Regras automáticas ainda podem estar ativas' : 'Parar todas as regras automáticas?'}
        description={
          <>
            {left ? (
              <span role="alert" className="block text-foreground">
                <ErrorMark />
                <WhatIsLeft {...left} />
              </span>
            ) : (
              'Pausa todas as regras que alteram anúncios sem perguntar. Automações de publicações e regras que pedem aprovação ou apenas alertam continuam ativas.'
            )}
          </>
        }
        confirmLabel={left ? 'Tentar novamente' : 'Parar todas'}
        cancelLabel={left ? 'Fechar' : 'Cancelar'}
        loading={stop.isPending}
        onConfirm={() => stop.mutate()}
      />
    </>
  );
}
