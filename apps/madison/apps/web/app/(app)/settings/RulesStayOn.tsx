'use client';

import { Button } from '@/components/ui/button';
import { WaitStatus } from '@/components/ui/wait-status';
import { ErrorMark } from '@/components/ui/marks';

import { useStop, useStopsRules, WhatIsLeft } from '../rules/StopAutomatic';
import { useRulesOn } from './cloud-keys-api';

const GO_ON = 'Alertas e regras ativos continuam ativos na Zernio.';

/**
 * In the question before Zernio is disconnected, or its key is removed: how many rules go on in Zernio, and the way to stop the ones that change ads without
 * asking, which Madison cannot do any more after that. `ended`: the login ended already, so Madison cannot stop a rule now.
 */
export function RulesStayOn({ ended }: { ended: boolean }) {
  const { data: counted, error, isFetching } = useRulesOn(true);
  const { stop, left } = useStop();
  // Also a stop that the Rules page started.
  const stopping = useStopsRules();
  // After a stop, the count of before it says nothing.
  const data = isFetching && stop.isSuccess ? undefined : counted;
  return (
    <div className="w-full space-y-2 text-sm">
      {isFetching && !data ? <WaitStatus text={`Verificando quais regras estão ativas… ${GO_ON}`} /> : null}
      {error && !isFetching ? (
        <p className="text-foreground">
          <ErrorMark />
          {`A Madison não conseguiu ler quais regras estão ativas. ${GO_ON}`}
        </p>
      ) : null}
      {data && !error && !data.complete ? (
        <p className="text-foreground">
          <ErrorMark />
          {`A Madison não conseguiu ler todas as regras. ${GO_ON}`}
        </p>
      ) : null}
      {data && !error && data.on > 0 ? (
        <p className="text-foreground">
          {`${data.on === 1 ? '1 alerta ou regra continua' : `${data.on} alertas e regras continuam`} ativos na Zernio.`}
          {data.automatic > 0
            ? ` ${data.on === 1 ? 'Ela altera seus anúncios sozinha' : data.automatic === 1 ? '1 deles altera seus anúncios sozinho' : `${data.automatic} deles alteram seus anúncios sozinhos`}.`
            : null}
        </p>
      ) : null}
      <p className="text-foreground">Impulsionamentos automáticos de publicações na Zernio continuam ativos.</p>
      {left ? (
        <p className="text-foreground">
          <ErrorMark />
          <WhatIsLeft {...left} />
        </p>
      ) : null}
      {stopping || left || (error && !isFetching && !ended) || (data && !error && (data.automatic > 0 || !data.complete)) ? (
        <Button type="button" size="sm" variant="outline" loading={stopping} onClick={() => stop.mutate()}>
          {left ? 'Tentar novamente' : 'Parar todas as regras automáticas'}
        </Button>
      ) : null}
    </div>
  );
}
