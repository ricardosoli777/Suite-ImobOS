'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { isUsable, type AdAccountChoice, type MissingAdAccounts } from '@madison/core/madison/setup/connect-contract';

import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { DrawerBody, DrawerFooter, DrawerShell } from '@/components/ui/drawer-shell';
import { Check, Plug, RefreshCw } from '@/components/ui/icons';
import { SearchInput } from '@/components/ui/search-input';
import { Skeleton } from '@/components/ui/skeleton';
import { WaitProblem, WaitStatus } from '@/components/ui/wait-status';
import { cn } from '@/libs/utils/cn';

/** What a person can search by: the name, the id, and the business that owns the account. */
const searchText = ({ name, customerId, businessName }: AdAccountChoice) =>
  [name, customerId, businessName].filter(Boolean).join(' ').toLowerCase();

function detailOf(account: AdAccountChoice): string {
  const known = isUsable(account) ? `${account.currency} · ${account.timeZone}` : 'Moeda ou fuso horário ainda desconhecidos';
  return [account.loginEnded && 'Conexão encerrada', account.customerId, account.businessName, known].filter(Boolean).join(' · ');
}

/** What the list says when it has no rows: it stands in the middle of the list. */
function ListMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-3 px-4 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

/**
 * The list of ad accounts that the key reaches, in the side panel, whatever the number of accounts (none, three or
 * 500): the header and the search box stay on top and the list is the only part that scrolls, and it never scrolls sideways. A
 * row shows the whole name (it wraps, never cut), and the id, currency and time zone dim below. While the list loads (`accounts`
 * is null), when it is empty and when it cannot be read (`problem`), the list area says so. The search box keeps the focus: the arrow keys move along the
 * list, Enter chooses, Esc closes.
 */
export function AdAccountPicker({
  accounts,
  problem = null,
  missing = null,
  platformLabel,
  currentId = null,
  onPick,
  onCancel,
  onConnect,
  onReload,
}: {
  /** Null while Zernio is asked. */
  accounts: AdAccountChoice[] | null;
  /** Why the list could not be read. */
  problem?: string | null;
  missing?: MissingAdAccounts;
  platformLabel: string;
  /** The ad account that is chosen now, marked in the list. */
  currentId?: string | null;
  onPick: (account: AdAccountChoice) => void;
  onCancel: () => void;
  /** For the empty list: another login of the platform. */
  onConnect: () => void;
  /** For the empty list, and one that could not be read: read the list again. */
  onReload: () => void;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  // The box is off while the list loads, so it takes the focus when the list is there.
  const hasList = accounts !== null && accounts.length > 0;
  useEffect(() => {
    if (hasList) search.current?.focus();
  }, [hasList]);
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return (accounts ?? []).filter((account) => words.every((word) => searchText(account).includes(word)));
  }, [accounts, query]);
  // Only an account that can be chosen takes part in the arrow keys.
  const choosable = useMemo(() => shown.flatMap((account, index) => (isUsable(account) ? [index] : [])), [shown]);
  const current = choosable.includes(active) ? active : (choosable[0] ?? -1);
  const optionId = (index: number) => `${listId}-${index}`;
  useEffect(() => {
    if (current >= 0) list.current?.querySelector(`[id="${listId}-${current}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [current, listId]);

  const move = (step: 1 | -1) => {
    if (choosable.length === 0) return;
    const at = choosable.indexOf(current);
    setActive(choosable[(at + step + choosable.length) % choosable.length]);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // A key that finishes a word in an input method (Japanese, Chinese, Korean) is not a key for the list.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && !event.repeat && current >= 0) {
      event.preventDefault();
      onPick(shown[current]);
    }
  };

  return (
    <DrawerShell
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      // The arrow keys work at once: the panel gives the focus to the search box, not to itself.
      onOpenAutoFocus={(event) => {
        if (!hasList) return;
        event.preventDefault();
        search.current?.focus();
      }}
      title={`Escolher conta de ${platformLabel}`}
      description={<span className="sr-only">Busque por nome ou ID. Use as setas e Enter para escolher.</span>}
    >
      <DrawerBody layout="fill" className="gap-(--sheet-gap)">
        <SearchInput
          ref={search}
          value={query}
          onChange={(value) => {
            setQuery(value);
            setActive(0);
          }}
          placeholder="Buscar por nome ou ID"
          disabled={accounts === null || accounts.length === 0}
          role="combobox"
          aria-expanded={!problem}
          aria-controls={problem ? undefined : listId}
          aria-activedescendant={current >= 0 ? optionId(current) : undefined}
          aria-autocomplete="list"
          onKeyDown={onKeyDown}
        />
        {accounts && missing === 'some' ? (
          <WaitProblem tone="info" onRetry={onReload} leave={onCancel}>
            O Zernio não retornou todas as suas contas de anúncio.
          </WaitProblem>
        ) : null}
        {accounts && missing === 'ended' ? (
          <Callout
            role="status"
            action={
              <Button type="button" size="sm" variant="outline" onClick={onConnect}>
                Conectar novamente
              </Button>
            }
          >
            As contas de anúncio de um login encerrado não aparecem nesta lista.
          </Callout>
        ) : null}
        <div
          ref={list}
          id={listId}
          // With no list there are no options, only why and what to do.
          role={problem ? undefined : 'listbox'}
          aria-label={problem ? undefined : 'Contas de anúncio'}
          aria-busy={accounts === null && !problem}
          className="min-h-0 min-w-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden"
        >
          {problem ? (
            <WaitProblem onRetry={onReload} leave={onCancel}>
              {problem}
            </WaitProblem>
          ) : null}
          {accounts === null && !problem ? (
            <div className="space-y-1">
              <WaitStatus text="Carregando suas contas de anúncio…" className="pb-2" />
              {[0, 1, 2, 3].map((row) => (
                <Skeleton key={row} className="h-14 w-full rounded-md" />
              ))}
            </div>
          ) : null}
          {accounts?.length === 0 ? (
            <ListMessage>
              <p>{`Seu login ${platformLabel} não possui contas de anúncio. Uma conta nova pode levar alguns minutos para aparecer.`}</p>
            </ListMessage>
          ) : null}
          {accounts && accounts.length > 0 && shown.length === 0 ? (
            <ListMessage>
              <p>Nenhuma conta de anúncio corresponde à busca.</p>
            </ListMessage>
          ) : null}
          {shown.map((account, index) => {
            const usable = isUsable(account);
            return (
              <div
                key={account.customerId}
                id={optionId(index)}
                role="option"
                aria-selected={index === current}
                aria-disabled={!usable}
                onClick={() => {
                  if (usable) onPick(account);
                }}
                onMouseMove={() => {
                  if (usable && index !== current) setActive(index);
                }}
                className={cn(
                  'min-w-0 cursor-pointer rounded-md border border-border px-3 py-2',
                  index === current && 'bg-accent ring-2 ring-ring',
                  !usable && 'cursor-not-allowed opacity-60',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="break-words text-sm text-foreground [overflow-wrap:anywhere]">{account.name ?? account.customerId}</p>
                  {account.customerId === currentId ? (
                    <Check aria-label="Selecionada agora" role="img" className="mt-0.5 size-4 shrink-0 text-foreground" />
                  ) : null}
                </div>
                <p className="break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{detailOf(account)}</p>
              </div>
            );
          })}
        </div>
      </DrawerBody>
      {accounts?.length === 0 ? (
        <DrawerFooter wrap>
          <Button type="button" variant="outline" onClick={onReload}>
            <RefreshCw />
            Buscar novamente
          </Button>
          <Button type="button" onClick={onConnect}>
            <Plug />
            Conectar outra conta
          </Button>
        </DrawerFooter>
      ) : null}
    </DrawerShell>
  );
}
