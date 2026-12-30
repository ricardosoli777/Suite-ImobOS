'use client';

import { useRef, useState } from 'react';

import {
  type CloudKeys,
  type CloudZernioLogin,
  ZERNIO_FOR_ALERTS,
  type ZernioConnectWish,
} from '@madison/core/madison/setup/cloud-keys-contract';

import { ZernioMark } from '@/components/shell/ZernioLogo';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { WaitStatus } from '@/components/ui/wait-status';
import { PlatformTile } from '@/libs/platform-icons';

import { useStopsRules } from '../rules/StopAutomatic';
import { ConnectionRow } from '../setup/ConnectionRow';
import type { StateText } from '../setup/connection-text';
import { needsFix, usesZernioKey } from './connection-states';
import { useOpenFocus } from './CloudKeyRow';
import { Problem } from './Problem';
import { RulesStayOn } from './RulesStayOn';
import { NOT_CONNECTED, NOT_TAKEN, ONLY_WHEN, TO_ALLOW, useZernioConnection } from './ZernioLoginField';

/** What an owner needs to know to do the next step, in place of the help that every member reads. */
function helpFor(login: CloudZernioLogin, { label, help }: StateText, { canChange, byKey }: { canChange: boolean; byKey: boolean }) {
  if (label === 'Sem resposta' && login.state !== 'none')
    return help && `${help} Se isso continuar por uma hora, ${canChange ? 'conecte novamente' : 'avise um proprietário'}.`;
  if (byKey) return null;
  if (label === 'Não está funcionando') help = NOT_TAKEN;
  if (!canChange) return help;
  if (login.state === 'none') return NOT_CONNECTED;
  // With "View only" chosen, the button asks for no more.
  if (login.state === 'reconnect' && !login.readOnlyChosen) return [help, ZERNIO_FOR_ALERTS].filter(Boolean).join(' ');
  return help;
}

const ADS_RIGHT = 'O que a Madison pode fazer com seus anúncios';

/**
 * What Madison may do to the ads, as Zernio gave it, and the way to change it: up at once, down after a question. Madison can stop no rule
 * once it may only read, so the offer to stop them comes before the way down.
 */
function AdsRight({
  login,
  canChange,
  busy,
  connect,
}: {
  login: CloudZernioLogin;
  canChange: boolean;
  busy: boolean;
  connect: (wish: ZernioConnectWish) => Promise<boolean>;
}) {
  const [asks, setAsks] = useState(false);
  const stopsRules = useStopsRules();
  const open = asks && canChange && login.mayWrite;
  const { part, button } = useOpenFocus<HTMLDivElement>(open);
  return (
    <div role="group" aria-label={ADS_RIGHT} className="space-y-3 rounded-lg border border-border px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56 text-sm text-foreground">
          <p className="font-medium">{ADS_RIGHT}</p>
          <p>{login.mayWrite ? 'Ver e alterar' : 'Somente visualizar'}</p>
        </div>
        {!canChange || open ? null : login.mayWrite ? (
          <Button ref={button} type="button" size="sm" variant="outline" disabled={busy} onClick={() => setAsks(true)}>
            Mudar para somente visualizar
          </Button>
        ) : (
          <Button type="button" size="sm" disabled={busy} onClick={() => void connect('allow')}>
            Permitir alterações
          </Button>
        )}
      </div>
      {canChange && !login.mayWrite && !login.readOnlyChosen ? (
        <p className="text-sm text-foreground">
          A Madison não pode criar alertas nem alterar nada. {TO_ALLOW} {ONLY_WHEN}
        </p>
      ) : null}
      {open ? (
        <div ref={part} tabIndex={-1} role="group" aria-label="Mudar para somente visualizar?" className="space-y-3 outline-none">
          <p className="text-sm text-foreground">
            Mudar para somente visualizar? A Madison poderá apenas ver seus anúncios e não poderá criar, alterar ou parar alertas e regras.
          </p>
          <RulesStayOn ended={false} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" loading={busy} disabled={stopsRules} onClick={() => void connect('read-only')}>
              Mudar para somente visualizar
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setAsks(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The Zernio login of a hosted workspace in Settings: the workspace at Zernio, the state, and the one next step of an owner (connect, or
 * connect again). A login that works has a row with what it may do to the ads, and the way up and down. To disconnect, or to use an API key
 * in its place (`onUseKey`), comes second. A member sees the state.
 */
export function ZernioRow({
  keys,
  state,
  login,
  onUseKey,
  onChange,
}: {
  keys: CloudKeys;
  /** What the row says of the connection (cloudZernioText). */
  state: StateText;
  login: CloudZernioLogin;
  /** Opens the field of the API key. Null when the page shows the key already. */
  onUseKey: (() => void) | null;
  onChange: (keys: CloudKeys) => void;
}) {
  const { busy, problem, connect, disconnect, asksDisconnect, setAsksDisconnect, note, setNote, orphan, hasKey, stopsRules } =
    useZernioConnection({ keys, login, from: 'settings', onChange });
  const { canChange } = keys;
  const byKey = usesZernioKey(keys);
  // The row of the ads says that it may only read.
  const said = state.label === 'Somente visualização' ? ({ label: 'Conectado', variant: 'success', help: null } as const) : state;
  const text = busy && !asksDisconnect ? ({ label: 'Conectando', variant: 'neutral', help: null } as const) : said;
  const connected = login.state === 'connected';
  const connectButton = useRef<HTMLButtonElement>(null);
  const { part: question, button: disconnectButton } = useOpenFocus<HTMLDivElement>(canChange && asksDisconnect, connectButton);
  // What the button does now, and whether it is the next step or only a way that is there.
  const [action, next] = byKey
    ? ['Conectar Zernio', false]
    : login.state === 'none'
      ? ['Conectar', true]
      : orphan
        ? ['Conectar a minha', true]
        : ['Conectar novamente', !connected || needsFix(said)];

  return (
    <div id="zernio-login" className="scroll-mt-4">
      <ConnectionRow
        icon={<PlatformTile platform="zernio" glyph={ZernioMark} />}
        title="Zernio"
        label="Conexão Zernio"
        tight={!canChange || asksDisconnect}
        name={login.workspaceName}
        detail={byKey ? 'API Key' : null}
        text={{ ...text, help: helpFor(login, text, { canChange, byKey }) }}
        actions={
          canChange && !asksDisconnect ? (
            <>
              <Button
                ref={connectButton}
                type="button"
                size="sm"
                variant={next ? 'outline' : 'ghost'}
                aria-label={action === 'Conectar' ? 'Conectar Zernio' : undefined}
                loading={busy}
                onClick={() => (setNote(null), void connect())}
              >
                {action}
              </Button>
              {login.state === 'none' ? null : (
                <Button
                  ref={disconnectButton}
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => (setNote(null), setAsksDisconnect(true))}
                >
                  Desconectar
                </Button>
              )}
              {onUseKey ? (
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onUseKey}>
                  Usar uma API Key em vez disso
                </Button>
              ) : null}
            </>
          ) : null
        }
      >
        {connected && !asksDisconnect && !['Não está funcionando', 'Sem resposta'].includes(said.label) ? (
          <AdsRight login={login} canChange={canChange} busy={busy} connect={connect} />
        ) : null}
        {orphan ? (
          <Callout className="look-v2:text-foreground">
            A pessoa que conectou a Zernio não é mais proprietária deste espaço.{' '}
            {canChange ? 'Conecte a sua' : 'Um proprietário precisa conectar a própria conta'}, ou as verificações param quando ela remover a Madison na Zernio.
            {canChange && login.mayWrite ? ` ${ZERNIO_FOR_ALERTS}` : null}
          </Callout>
        ) : null}
        {note ? <Callout className="look-v2:text-foreground">{note}</Callout> : null}
        {problem ? <Problem>{problem}</Problem> : null}
        {canChange && asksDisconnect ? (
          <div
            ref={question}
            tabIndex={-1}
            role="group"
            aria-label="Desconectar Zernio?"
            className="outline-none flex flex-wrap items-center gap-2"
          >
            <p className="text-sm text-foreground">
              {hasKey
                ? 'Desconectar a Zernio? A Madison passa a usar sua API Key, se ela for do mesmo espaço da Zernio.'
                : 'Desconectar a Zernio? Conversas e verificações param.'}
            </p>
            <RulesStayOn ended={login.state === 'reconnect'} />
            <Button type="button" size="sm" loading={busy} disabled={stopsRules} onClick={() => void disconnect()}>
              {busy ? 'Desconectando…' : 'Desconectar'}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setAsksDisconnect(false)}>
              Cancelar
            </Button>
          </div>
        ) : null}
        {busy ? <WaitStatus /> : null}
      </ConnectionRow>
    </div>
  );
}
