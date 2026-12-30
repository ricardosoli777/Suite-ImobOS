'use client';

import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import ConfirmDialog from '@/components/ui/confirm-dialog';

import { plainRuleName } from '../rules/RuleName';
import type { CheckSave } from './check-settings-api';

const alertsOf = (count: number) => (count === 1 ? '1 alerta' : `${count} alertas`);

const NETWORK = /^\d+ - \((Google|Meta)\) /;

/** Alerts, one on each line, by their plain names. The network follows a name only where both networks are in one list. */
function AlertList({ intro, names }: { intro: string; names: string[] }) {
  const networks = new Set(names.map((name) => NETWORK.exec(name)?.[1]).filter(Boolean));
  const shown = (name: string) => {
    const network = NETWORK.exec(name)?.[1];
    return network && networks.size > 1 ? `${plainRuleName(name)} (${network})` : plainRuleName(name);
  };
  return (
    <div className="space-y-1">
      <p>{intro}</p>
      <ul className="list-disc space-y-1 pl-5">
        {names.map((name) => (
          <li key={name}>{shown(name)}</li>
        ))}
      </ul>
    </div>
  );
}

/** What a save of the check settings asks before it, and what came of it. */
export function CheckSaveState({ save }: { save: CheckSave }) {
  const { asked, stopped, problem, saved, waiting } = save;
  const change = asked?.alerts.change ?? [];
  const kept = asked?.alerts.kept ?? [];
  const refused = asked?.alerts.refused ?? [];
  return (
    <>
      {saved && !problem ? (
        <p role="status" className="text-sm text-foreground">
          Salvo.
        </p>
      ) : null}
      {problem ? <Callout tone="danger">{problem}</Callout> : null}
      {stopped ? (
        <Callout
          tone="danger"
          title={stopped.problem ?? undefined}
          action={
            <Button type="button" size="sm" variant="outline" loading={waiting} onClick={() => void save.retry()}>
              Tentar novamente
            </Button>
          }
        >
          {stopped.old.length > 0 ? (
            <AlertList intro={`${alertsOf(stopped.changed)} ${stopped.changed === 1 ? 'alterado' : 'alterados'}. Ainda como antes:`} names={stopped.old} />
          ) : null}
        </Callout>
      ) : null}
      <ConfirmDialog
        open={asked !== null}
        onOpenChange={(open) => {
          if (!open && !waiting) save.cancel();
        }}
        title={change.length > 0 ? `Salvar e alterar ${alertsOf(change.length)} na Zernio?` : 'Salvar esta alteração?'}
        consequences={
          change.length > 0 && asked?.alerts.closes
            ? ['Os alertas abertos destes serão fechados. A próxima verificação os abre novamente se o problema continuar.']
            : undefined
        }
        extra={
          <div
            role="group"
            aria-label="Alertas"
            // Reached with the keyboard too: a long list scrolls in here, and the buttons stay in view.
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            className="max-h-[40dvh] space-y-3 overflow-y-auto rounded-lg border border-border p-3 text-sm text-foreground"
          >
            {change.length > 0 ? <AlertList intro="A Madison altera seus próprios alertas:" names={change} /> : null}
            {kept.length > 0 ? <AlertList intro="Uma pessoa alterou estes, então permanecem como estão:" names={kept} /> : null}
            {refused.length > 0 ? (
              <AlertList intro="A Zernio não mantém dados por hora para esta conta agora, então estes permanecem como estão:" names={refused} />
            ) : null}
          </div>
        }
        confirmLabel="Salvar"
        destructive={false}
        loading={waiting}
        onConfirm={save.confirm}
      />
    </>
  );
}
