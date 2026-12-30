'use client';

import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { formatDateTime } from '@madison/core/madison/format';
import { whoIs } from '@madison/core/madison/owner-identity';
import { changeFields } from '@/components/ads/changes/change-fields';
import { ChangeFieldList } from '@/components/ads/changes/ChangeFieldList';
import { Button } from '@/components/ui/button';
import { RetryCallout } from '@/components/ui/callout';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown } from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusPill } from '@/components/ui/status-pill';
import { useViewerTimeZone } from '@/hooks/use-viewer-time-zone';
import { PlatformTile, adNetworkKey } from '@/libs/platform-icons';
import { EmptyState, MADISON_QUERY_KEY } from '../paged-list';
import { keywordWriteOf } from './ad-change-summary';
import type { StagedAdChange } from './ad-change-tree';
import { titleOf } from './ChangeLine';
import { listPushedChanges, type PushedChange } from './chat-api';
import type { PublishedFiles } from './transcript';

/**
 * The ad changes of this conversation that a person confirmed. Under the key of the staged ones, so that a confirm reads both lists again.
 * Null for a conversation that has none to read (the demo).
 */
export function usePushedChanges(sessionId: string | null) {
  const query = useInfiniteQuery({
    queryKey: [...MADISON_QUERY_KEY, 'ad-changes', sessionId, 'pushed'],
    queryFn: ({ pageParam }) => listPushedChanges({ sessionId: sessionId!, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.more ? pages.reduce((sum, page) => sum + page.changes.length, 0) : undefined),
    enabled: sessionId !== null,
    retry: false,
  });
  const rows = query.data?.pages.flatMap(({ changes }) => changes) ?? [];
  // A change that was confirmed between two pages moves the rest by one.
  const changes = [...new Map(rows.map((row) => [row.id, row])).values()];
  return { ...query, changes };
}

const plural = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

/** The place of a change in the account is not kept, so the values say what they are without it. */
const placed = ({ change, currency }: PushedChange): StagedAdChange | null =>
  change && {
    ...change,
    level: 'other',
    adAccountName: null,
    adAccountCurrency: currency,
    targetBudgetType: null,
    campaign: null,
    adGroup: null,
    ad: null,
  };

/** The values without the name of a new object, which the row shows already. */
function withoutOwnName({ creates, diff, targetName }: StagedAdChange): StagedAdChange['diff'] {
  const own = creates ? diff.findIndex(({ field, after }) => field.split('.').at(-1) === 'name' && after === targetName) : -1;
  return own < 0 ? diff : diff.toSpliced(own, 1);
}

/** What to do about a change whose result is not known. */
const CHECK_ACCOUNT = 'Verifique a conta de anúncio';

function Values({ change, leftOut, unknown }: { change: StagedAdChange; leftOut: number; unknown: boolean }) {
  const { fields, ids } = changeFields({
    diff: withoutOwnName(change),
    context: {
      platform: change.platform,
      currency: change.adAccountCurrency,
      creates: change.creates,
      operation: change.request?.operation ?? null,
      keywordWrite: keywordWriteOf(change),
      path: change.request?.path ?? null,
    },
  });
  const own = [{ label: 'Conta de anúncio', value: change.adAccountId }, ...(change.targetId ? [{ label: 'ID', value: change.targetId }] : [])];
  return (
    <div className="space-y-2 pb-2 pl-8 pr-1">
      {unknown ? <p className="type-body-14 text-foreground">{CHECK_ACCOUNT}</p> : null}
      <ChangeFieldList fields={fields} label={change.creates ? 'Valores' : 'Valores alterados'} />
      {leftOut > 0 ? <p className="type-body-14 text-muted-foreground">{leftOut === 1 ? '1 valor adicional' : `${leftOut} valores adicionais`} não mantidos</p> : null}
      <p className="break-words type-caption text-muted-foreground">
        {[...own, ...ids].map(({ label, value }) => `${label} ${value}`).join(' · ')}
      </p>
    </div>
  );
}

/** What was changed on which object, who confirmed it and when; its old and new values once open. */
function PushedRow({ row, timeZone }: { row: PushedChange; timeZone: string }) {
  const [open, setOpen] = useState(false);
  const change = placed(row);
  const title = change ? titleOf(change) : 'Alteração de anúncio';
  const text = (
    <span className="min-w-0 flex-1">
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <span className="min-w-0 break-words type-label-14 text-foreground">{title}</span>
        {row.outcome === 'unknown' ? <StatusPill label="Resultado desconhecido" variant="warning" size="sm" /> : null}
      </span>
      {change?.targetName ? <span className="block break-words type-body-14 text-foreground">{change.targetName}</span> : null}
      {change || row.outcome !== 'unknown' ? null : <span className="block type-body-14 text-foreground">{CHECK_ACCOUNT}</span>}
      {change ? null : <span className="block break-words type-caption text-muted-foreground">ID {row.changeId}</span>}
      <span className="block break-words type-caption text-muted-foreground">
        {formatDateTime({ iso: row.at, timeZone, withYear: true })} · {whoIs(row.by)}
      </span>
    </span>
  );
  if (!change) return <li className="flex items-start gap-1.5 px-1 py-1.5 pl-8">{text}</li>;
  return (
    <li className="@container">
      <Collapsible open={open} onOpenChange={setOpen} className="group">
        <CollapsibleTrigger className="flex w-full min-w-0 items-start gap-1.5 rounded-sm px-1 py-1.5 text-left hover:bg-accent">
          <PlatformTile platform={adNetworkKey(change.platform)} size="sm" className="shrink-0" />
          {text}
          <ChevronDown className="mt-1 size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Values change={change} leftOut={row.valuesLeftOut} unknown={row.outcome === 'unknown'} />
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

export function PushedChangesPanel({ pushed }: { pushed: ReturnType<typeof usePushedChanges> }) {
  const timeZone = useViewerTimeZone();
  const { changes, isPending, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = pushed;
  return (
    <div role="tabpanel" aria-label="Publicadas" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-1.5">
      {error ? <RetryCallout onRetry={() => void refetch()}>{error.message}</RetryCallout> : null}
      {isPending && !error ? <Skeleton className="h-10 w-full" /> : null}
      {!isPending && !error && changes.length === 0 ? <EmptyState>Nenhuma alteração de anúncio publicada</EmptyState> : null}
      {changes.length > 0 ? (
        <ul aria-label="Alterações de anúncios publicadas" className="divide-y divide-border">
          {changes.map((row) => (
            <PushedRow key={row.id} row={row} timeZone={timeZone} />
          ))}
        </ul>
      ) : null}
      {hasNextPage ? (
        <Button variant="ghost" size="sm" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          Mostrar mais
        </Button>
      ) : null}
    </div>
  );
}

/** The knowledge files that were published from this conversation, newest first. */
export function PublishedFilesList({ published }: { published: PublishedFiles[] }) {
  const timeZone = useViewerTimeZone();
  if (published.length === 0) return null;
  return (
    <ul aria-label="Arquivos publicados" className="divide-y divide-border">
      {published.toReversed().map(({ seq, files, by, at, sha }) => (
        <li key={seq} className="px-1 py-1.5">
          {files.map((path) => (
            <p key={path} className="break-all font-mono text-xs text-foreground">
              {path}
            </p>
          ))}
          <p className="break-words type-caption text-muted-foreground">
            {['Publicado', sha?.slice(0, 7), formatDateTime({ iso: at, timeZone, withYear: true }), whoIs(by)].filter(Boolean).join(' · ')}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** What was pushed from this conversation, in few words for the bar below `xl`; null for nothing. */
export function pushedWords({ changes, more, files }: { changes: PushedChange[]; more: boolean; files: number }): string | null {
  const done = changes.filter(({ outcome }) => outcome === 'pushed').length;
  const unknown = changes.length - done;
  if (changes.length === 0) return files > 0 ? `${plural(files, 'arquivo')} ${files === 1 ? 'publicado' : 'publicados'}` : null;
  const pushed = more ? `${done}+ alterações publicadas` : `${done === 1 ? '1 alteração publicada' : `${done} alterações publicadas`}`;
  if (done === 0) return `${unknown === 1 ? '1 resultado desconhecido' : `${unknown} resultados desconhecidos`}`;
  return unknown > 0 ? `${pushed}, ${unknown} ${unknown === 1 ? 'desconhecido' : 'desconhecidos'}` : pushed;
}
