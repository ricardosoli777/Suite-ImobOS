import { withLocalMoments } from '@madison/core/limits/retry-time';
import type { JobSummary } from '@madison/core/madison';
import type { Tone } from './tone';

export const JOB_STATUS: Record<JobSummary['status'], { label: string; tone: Tone }> = {
  requested: { label: 'Em execução', tone: 'info' },
  'not-accepted': { label: 'Não aceita', tone: 'warning' },
  succeeded: { label: 'Concluída', tone: 'success' },
  failed: { label: 'Falhou', tone: 'danger' },
  'invalid-result': { label: 'Resultado inválido', tone: 'danger' },
};
export const DID_NOT_DELIVER: ReadonlyArray<JobSummary['status']> = ['not-accepted', 'failed', 'invalid-result'];

/** Why a job did not deliver, in words with an error id: whoever runs Madison finds the exact error in the log by that id. */
export function JobError({ error }: { error: string | null }) {
  if (!error)
    return <span className="block">Nenhum motivo foi registrado para esta execução.</span>;
  return <span className="block font-medium">{withLocalMoments(error)}</span>;
}
