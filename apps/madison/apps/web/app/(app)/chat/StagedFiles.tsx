'use client';

import { useState } from 'react';
import { Callout } from '@/components/ui/callout';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown } from '@/components/ui/icons';
import type { ChangedStagedFile, StagedConflict } from '@madison/core/madison/brain/store/chat-staged';
import { parseUnifiedDiff, type DiffLine } from './diff';
import { ShownText } from './ShownText';
import type { StagedFile } from './transcript';

const STATUS_LABEL: Record<StagedFile['status'], string> = { modified: 'Modificado', added: 'Adicionado', deleted: 'Excluído' };

const LINE_STYLE: Record<DiffLine['kind'], { row: string; marker: string; sign: string }> = {
  add: { row: 'bg-success-subtle', marker: 'text-success', sign: '+' },
  del: { row: 'bg-danger-subtle', marker: 'text-danger', sign: '−' },
  context: { row: '', marker: 'text-muted-foreground', sign: '' },
};

/** The file's unified diff as rows: the line's number in the file after the change (none on a removed line), a sign, the text, wrapped so nothing scrolls sideways. */
function Diff({ diff }: { diff: string }) {
  const hunks = parseUnifiedDiff(diff);
  if (hunks.length === 0) return <p className="px-3 py-2 type-caption text-muted-foreground">Sem diff para exibir.</p>;
  return (
    <div className="type-mono-12 leading-4.5 text-foreground" role="table" aria-label="Diff">
      {hunks.map((hunk, h) => (
        <div key={h} role="rowgroup">
          {hunk.header ? (
            <div role="row" className="bg-muted px-3 py-0.5 text-muted-foreground">
              {hunk.header}
            </div>
          ) : null}
          {hunk.lines.map((line, i) => {
            const style = LINE_STYLE[line.kind];
            return (
              <div key={i} role="row" className={`flex ${style.row}`}>
                <span role="cell" className="w-9 shrink-0 select-none pr-1.5 text-right tabular-nums text-muted-foreground">
                  {line.newNo ?? ''}
                </span>
                <span role="cell" aria-hidden className={`w-4 shrink-0 select-none text-center ${style.marker}`}>
                  {style.sign}
                </span>
                <span role="cell" className="min-w-0 flex-1 whitespace-pre-wrap break-words pr-3">
                  <ShownText text={line.text} fileStart={(line.newNo ?? line.oldNo) === 1} />
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** One staged file: its path and counts, and its diff once open. `note`: what to know before the diff. */
export function StagedFileRow({ file, defaultOpen, note = null }: { file: StagedFile; defaultOpen: boolean; note?: string | null }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <li>
      <Collapsible open={open} onOpenChange={setOpen} className="group overflow-hidden rounded-md border border-border">
        <CollapsibleTrigger
          className="flex h-(--size-control-md) w-full items-center gap-2 bg-muted px-2 text-left hover:bg-accent"
          aria-expanded={open}
        >
          <span className="min-w-0 flex-1 truncate font-mono text-xs" title={file.path}>
            <ShownText text={file.path} />
          </span>
          <span className="shrink-0 type-caption text-muted-foreground">{STATUS_LABEL[file.status]}</span>
          <span className="shrink-0 type-caption tabular-nums">
            <span className="text-success">+{file.additions}</span> <span className="text-danger">−{file.deletions}</span>
          </span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        {/* Also while the row is closed: it can say that the change is not shown. */}
        {note ? <p className="border-t border-border bg-card px-3 py-2 type-caption text-muted-foreground">{note}</p> : null}
        <CollapsibleContent className="border-t border-border bg-card">
          <Diff diff={file.diff} />
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/** What a publish over one changed file does, when the diff does not say it all. */
function changedNote(file: ChangedStagedFile): string | null {
  if (file.now === null) return 'Este arquivo não está mais no cérebro. Sua versão o adiciona novamente.';
  const removes = file.status === 'deleted';
  if (!file.whole) {
    const cut = file.diff.startsWith('--- ');
    const what = cut
      ? 'Apenas a primeira parte da alteração é exibida aqui.'
      : 'Este arquivo é grande demais ou não é texto, então a alteração não é exibida aqui.';
    return `${what} Publicar ${removes ? 'remove o arquivo mais recente' : 'substitui o arquivo mais recente pela sua versão'}.`;
  }
  if (removes) return 'Sua versão remove este arquivo, incluindo o texto mais recente.';
  if (file.diff === '') return 'Sua versão é igual ao arquivo que está no cérebro agora.';
  return file.diff.includes('\n@@ ') ? null : 'Os dois diferem apenas no final da última linha ou em caracteres invisíveis.';
}

/**
 * The files that changed in the brain after Madison started her edits, each as the brain has it now against the edit: what a
 * person looks at before they publish over them. `again`: they changed once more after the person chose to. The chat's card and the set-up's Brain step show it.
 */
export function ChangedFiles({ conflict, again = false }: { conflict: StagedConflict; again?: boolean }) {
  const many = conflict.files.length > 1;
  return (
    <div className="space-y-1.5">
      <Callout tone="warning">
        {many ? `${conflict.files.length} arquivos mudaram` : 'Este arquivo mudou'} no cérebro{' '}
        {again ? 'novamente desde a última visualização' : `depois que a Madison iniciou ${many ? 'estas edições' : 'esta edição'}`}, então nada foi publicado. Abaixo
        está {many ? 'cada arquivo' : 'o arquivo'} como está agora em comparação com sua versão: publicar remove as linhas com − e adiciona as linhas
        com +.
      </Callout>
      <ul className="space-y-1.5" aria-label="Arquivos alterados no cérebro">
        {conflict.files.map((file) => (
          <StagedFileRow key={file.path} file={file} defaultOpen={conflict.files.length <= 3} note={changedNote(file)} />
        ))}
      </ul>
    </div>
  );
}
