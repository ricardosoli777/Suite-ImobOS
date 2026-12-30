'use client';

import { useViewerTimeZone } from '@/hooks/use-viewer-time-zone';
import type { JobsPage, JobSummary } from '@madison/core/madison';
import { formatDateTime } from '@madison/core/madison/format';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { ListChecks } from '@/components/ui/icons';
import { Tooltip } from '@/components/ui/tooltip';
import { DID_NOT_DELIVER, JOB_STATUS, JobError } from './job-status';
import { LIST_TABLE } from './list-table';
import { ALL, EmptyState, ListPager, type Pager } from './paged-list';
import { StatusPill } from '@/components/ui/status-pill';
import { ALL_PLATFORMS, PlatformLogo, usePlatform, type PlatformView } from './platform';

/** By kind; `proposals` names the old rows of the removed proposals job. */
const KIND: Record<string, string> = {
  'hourly-triage': 'Triagem horária',
  'daily-review': 'Revisão diária',
  'weekly-review': 'Revisão semanal',
  'keyword-audit': 'Auditoria de palavras-chave',
  proposals: 'Propostas',
};
const REASON: Record<JobSummary['reason'], string> = {
  opened: 'Novo problema',
  escalated: 'Escalou',
  moved: 'Evidência mudou',
  stale: 'Sem revisão recente',
  requested: 'Solicitado pela equipe',
  scheduled: 'Agendada',
};

const STATUS_MEANING: Record<JobSummary['status'], string> = {
  requested: 'O Madison recebeu a tarefa e ainda não concluiu.',
  'not-accepted': 'O agente não aceitou a tarefa, então ela não rodou. As próximas verificações continuam normalmente.',
  succeeded: 'A tarefa retornou resultado e os achados foram salvos.',
  failed: 'O Madison iniciou a tarefa, mas não concluiu. Nada foi salvo.',
  'invalid-result': 'A tarefa terminou, mas o resultado não seguiu o formato esperado. Nada foi salvo.',
};

/** What the status means and, for a job that did not deliver, the reason it recorded. */
function StatusExplanation({ job }: { job: JobSummary }) {
  const failed = DID_NOT_DELIVER.includes(job.status);
  return (
    <span className="block space-y-1 text-left">
      <span className="block font-medium">{JOB_STATUS[job.status].label}</span>
      {failed ? <JobError error={job.error} /> : null}
      <span className={failed ? 'block opacity-70' : 'block'}>{STATUS_MEANING[job.status]}</span>
    </span>
  );
}

const usd = (value: number | null) => (value === null ? '' : `$${value.toFixed(2)}`);

function took(job: JobSummary): string {
  if (!job.finishedAt) return '';
  const seconds = Math.round((new Date(job.finishedAt).getTime() - new Date(job.requestedAt).getTime()) / 1000);
  return seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`;
}

/** A page of the jobs Madison was asked for, newest first: what triggered each, what it cost and how it ended; why one did not deliver is on its status. */
/** The window the list reads, as the empty state says it. */
function windowText(days: string): string {
  if (days === ALL) return 'ainda';
  return days === '1' ? 'hoje' : `nos últimos ${days} dias`;
}

/** What the columns that a phone has no room for say, under the job. */
const phoneDetail = (job: JobSummary, timeZone: string) =>
  [
    formatDateTime({ iso: job.requestedAt, timeZone }),
    REASON[job.reason],
    job.candidates > 0 ? `${job.candidates} ${job.candidates === 1 ? 'achado' : 'achados'}` : null,
    took(job),
    usd(job.costUsd),
  ]
    .filter(Boolean)
    .join(' · ');

/** Each says its width, so that all of them fit beside the card of the checks. */
function columns({ timeZone, platform }: { timeZone: string; platform: PlatformView }): DataTableColumn<JobSummary>[] {
  return [
    {
      id: 'requested',
      header: 'Solicitada',
      hideBelow: 'sm',
      headerClassName: 'w-36',
      className: 'whitespace-nowrap text-muted-foreground',
      cell: (job) => formatDateTime({ iso: job.requestedAt, timeZone }),
    },
    {
      id: 'job',
      header: 'Tarefa',
      headerClassName: 'w-34 max-sm:w-[57%]',
      className: 'font-medium text-foreground look-v2:max-sm:whitespace-normal',
      cell: (job) => (
        <span className="flex min-w-0 items-center gap-2">
          {job.platform && platform === ALL_PLATFORMS ? <PlatformLogo platform={job.platform} /> : null}
          <span className="min-w-0">
            {KIND[job.kind]}
            <span data-testid="job-detail" className="block text-xs font-normal text-muted-foreground sm:hidden">
              {phoneDetail(job, timeZone)}
            </span>
          </span>
        </span>
      ),
    },
    {
      id: 'why',
      header: 'Motivo',
      hideBelow: 'sm',
      headerClassName: 'w-25',
      className: 'text-muted-foreground look-v2:whitespace-normal',
      cell: (job) => REASON[job.reason],
    },
    {
      id: 'findings',
      header: 'Achados',
      hideBelow: 'sm',
      headerClassName: 'w-19',
      align: 'right',
      className: 'tabular-nums',
      cell: (job) => job.candidates,
    },
    {
      id: 'status',
      header: 'Status',
      headerClassName: 'w-36',
      cell: (job) => (
        <Tooltip content={<StatusExplanation job={job} />} delay={100} className="max-w-md">
          <span tabIndex={0} className="inline-block cursor-help">
            {/* The tooltip says more than the title of the label. */}
            <StatusPill size="sm" title="" label={JOB_STATUS[job.status].label} variant={JOB_STATUS[job.status].tone} />
          </span>
        </Tooltip>
      ),
    },
    {
      id: 'took',
      header: 'Duração',
      hideBelow: 'sm',
      headerClassName: 'w-16',
      align: 'right',
      className: 'tabular-nums text-muted-foreground',
      cell: took,
    },
    {
      id: 'cost',
      header: 'Custo',
      hideBelow: 'sm',
      headerClassName: 'w-16',
      align: 'right',
      className: 'tabular-nums',
      cell: (job) => usd(job.costUsd),
    },
  ];
}

export function JobsTable({ page, pager, days }: { page: JobsPage; pager: Pager; days: string }) {
  const timeZone = useViewerTimeZone();
  const platform = usePlatform();
  if (page.items.length === 0) return <EmptyState>Nenhuma execução {windowText(days)}.</EmptyState>;
  return (
    <div>
      <DataTable
        columns={columns({ timeZone, platform })}
        rows={page.items}
        rowKey={(job) => job.id}
        empty={{ icon: ListChecks, title: 'Nenhuma execução ainda.' }}
        fitsPhone
        className={LIST_TABLE}
      />
      <ListPager pager={pager} total={page.total} />
    </div>
  );
}
