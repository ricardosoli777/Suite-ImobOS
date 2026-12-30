'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { DismissLock } from '@/components/ui/dismiss-lock';
import { DrawerBody, DrawerFooter, DrawerShell } from '@/components/ui/drawer-shell';
import { Check, Download, Upload } from '@/components/ui/icons';
import { toast } from '@/components/ui/sonner';
import { Tooltip } from '@/components/ui/tooltip';
import { WaitStatus } from '@/components/ui/wait-status';
import { leaveWhenSignedOut } from '@/libs/auth/signed-out';
import { LONG_LIMIT_MS, timedFetch } from '@/libs/timed-fetch';
import { cn } from '@/libs/design-system';
import { failureOf } from '@/libs/download';
import {
  MAX_BRAIN_ZIP_BYTES,
  type BrainImportMode,
  type BrainImportPreview,
  type ImportResult,
  type UndoResult,
} from '@madison/core/madison/brain/brain-transfer-types';
import {
  type BigZipFile,
  fitsOneRequest,
  type ImportCheck,
  type ImportFile,
  importId,
  listOf,
  MAX_CHANGE_FILES,
  openBigZip,
  PART_LIMITS,
  partsOf,
  partZip,
  seenHash,
} from '@madison/core/madison/brain/store/import-parts';
import { isLeftOut } from '@madison/core/madison/brain/store/brain-paths';
import { MADISON_QUERY_KEY } from '../paged-list';

/** The tooltip of Export: what the zip has, and what it has not. */
const EXPORT_HINT = 'Exporta os arquivos; o histórico permanece aqui';

/**
 * The zip of the brain, saved by the browser as it comes in, under the name that the route gives: it can be 500 MB, too much to
 * hold in the page. A browser cannot show why such a download is refused, so the page asks first.
 */
async function downloadBrain(): Promise<void> {
  const response = await timedFetch('/api/brain/export?check=1', { cache: 'no-store' });
  leaveWhenSignedOut(response);
  if (!response.ok) throw await failureOf(response, false);
  const link = document.createElement('a');
  link.href = '/api/brain/export';
  link.download = '';
  document.body.append(link);
  link.click();
  link.remove();
}

/** One call of the import route: with the zip or JSON as the body, or with none (the undo). */
async function postZip<T>(file: Blob | string | null, query: Record<string, string>): Promise<T> {
  const response = await timedFetch(`/api/brain/import?${new URLSearchParams(query)}`, {
    method: 'POST',
    headers: file ? { 'Content-Type': typeof file === 'string' ? 'application/json' : 'application/zip' } : undefined,
    body: file,
    cache: 'no-store',
    limitMs: LONG_LIMIT_MS,
  });
  leaveWhenSignedOut(response);
  if (!response.ok) throw await failureOf(response, query.mode !== 'preview' && query.mode !== 'check');
  return response.json() as Promise<T>;
}

/** `mayReplace`: this person may import with Replace, which removes files. */
type Preview = { preview: BrainImportPreview; mayReplace: boolean };
const previewImport = (file: Blob) => postZip<Preview>(file, { mode: 'preview' });
const runImport = async (file: Blob, mode: BrainImportMode, token: string) =>
  (await postZip<{ result: ImportResult }>(file, { mode, token })).result;
const undoImport = async (commit: string) => (await postZip<{ result: UndoResult }>(null, { mode: 'undo', commit })).result;

/** A zip that is too big for one request: it goes in parts (store/import-parts.ts). `check`: what the person looks at. */
type BigImport = { file: Blob; name: string; files: BigZipFile[]; list: ImportFile[]; id: string; check: ImportCheck };

const checkImport = async (list: ImportFile[]) =>
  (await postZip<{ check: ImportCheck }>(JSON.stringify({ files: list }), { mode: 'check' })).check;
/** The imports that stopped in this tab: the store takes one for running until some minutes after its last part. */
export const stoppedHere = new Set<string>();
/** An import in parts is over, though not all of its files came. */
export const endImport = (id: string) => postZip<{ ok: true }>(null, { mode: 'end', id });

/** The look at a zip that goes in parts: too big for one request, or with more changes than one takes. Null for every other zip. */
async function lookAtBig(
  file: Blob,
  name: string,
  onReading: (text: string) => void,
  /** Why the check refused the list: the words for the person when the one request is refused too. */
  onRefused: (reason: unknown) => void,
): Promise<BigImport | null> {
  let small = file.size <= PART_LIMITS.zipBytes;
  try {
    const all = await openBigZip(file);
    small = fitsOneRequest(file, all);
    if (small && all.length <= MAX_CHANGE_FILES) return null;
    const files = all.filter(({ brainPath }) => !isLeftOut(brainPath));
    if (files.length === 0) throw new Error('O zip não tem arquivos de cérebro.');
    const list = await listOf(file, files, (done) => onReading(`Lendo ${Math.floor((done / files.length) * 100)}%…`));
    const check = await checkImport(list).catch((reason: unknown) => {
      onRefused(reason);
      throw reason;
    });
    if (small && !check.started && check.added.length + check.changed.length <= MAX_CHANGE_FILES) return null;
    const skipped = all.filter(({ brainPath }) => isLeftOut(brainPath)).map(({ path }) => path);
    return { file, name, files, list, id: await importId(list), check: { ...check, skipped } };
  } catch (error) {
    // The server says what is wrong with a small zip, and can offer Replace for it.
    if (small) return null;
    throw error;
  }
}
const nothingLeft = ({ added, changed }: ImportCheck) => added.length === 0 && changed.length === 0;

/** The person left the page while an import in parts ran. */
class LeftError extends Error {}

/** The new and the changed files, part after part. `onPart` hears of each before it goes. */
async function sendParts({ file, files, id, check }: BigImport, onPart: (part: number, of: number) => void): Promise<ImportResult> {
  const wanted = new Set([...check.added, ...check.changed]);
  const parts = partsOf(files.filter(({ brainPath }) => wanted.has(brainPath)));
  const total: ImportResult = { commit: null, added: 0, changed: 0, removed: 0, settingsChanged: false };
  let done = check.unchanged;
  for (const [index, part] of parts.entries()) {
    onPart(index + 1, parts.length);
    done += part.length;
    const { result } = await postZip<{ result: ImportResult }>(await partZip(file, part), {
      mode: 'part',
      id,
      done: String(done),
      total: String(files.length),
      seen: await seenHash(
        part.map(({ brainPath }) => brainPath),
        check.versions,
      ),
    });
    total.commit = result.commit ?? total.commit;
    total.added += result.added;
    total.changed += result.changed;
  }
  return total;
}

const RESTART = 'As configurações mudaram: reinicie a Madison para aplicá-las.';

/** The toast after an import: what changed. Its Undo button takes the import back. */
export function importedText(result: ImportResult): { title: string; description?: string } {
  if (!result.commit) return { title: 'Nada para importar: o cérebro já tem estes arquivos' };
  const parts = [`${result.added} novos`, `${result.changed} alterados`, `${result.removed} removidos`];
  return { title: `Importado: ${parts.join(', ')}`, description: result.settingsChanged ? RESTART : undefined };
}

/** The two ways to import, as one control of two bordered buttons: the chosen one is filled. Arrow keys move the choice. */
function ModeToggle({
  value,
  onChange,
  removed,
  mayReplace,
  mergeConflict,
  busy,
}: {
  value: BrainImportMode | null;
  onChange: (mode: BrainImportMode) => void;
  removed: number;
  mayReplace: boolean;
  mergeConflict: string | null;
  busy: boolean;
}) {
  const options: Array<{ mode: BrainImportMode; label: string; disabled: boolean }> = [
    { mode: 'merge', label: 'Mesclar', disabled: busy || Boolean(mergeConflict) },
    { mode: 'replace', label: `Substituir (${removed} removidos)`, disabled: busy || !mayReplace },
  ];
  // As a radio group does it: an arrow key chooses the other button and moves the focus to it.
  const move = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const other = options.find((option) => option.mode !== value && !option.disabled);
    if (!other) return;
    onChange(other.mode);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-mode="${other.mode}"]`)?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Como importar" className="grid grid-cols-2 gap-2">
      {options.map(({ mode, label, disabled }) => {
        const chosen = mode === value;
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={chosen}
            tabIndex={chosen || value === null ? 0 : -1}
            disabled={disabled}
            title={mode === 'merge' && mergeConflict ? mergeConflict : undefined}
            onClick={() => onChange(mode)}
            data-mode={mode}
            onKeyDown={move}
            className={cn(
              'inline-flex h-9 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors',
              'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
              chosen ? 'border-foreground bg-foreground text-background' : 'border-input bg-card text-foreground hover:bg-muted',
              'disabled:cursor-not-allowed disabled:opacity-50',
            )}
          >
            {chosen ? <Check aria-hidden className="size-4" /> : null}
            {label}
          </button>
        );
      })}
    </div>
  );
}
const MODE_TEXT: Record<BrainImportMode, string> = {
  merge: 'Adiciona os novos arquivos e atualiza os alterados. Todos os demais arquivos permanecem.',
  replace:
    'O cérebro passa a ser o zip: arquivos ausentes no zip são removidos. madison.yaml, arquivos ocultos e histórico git permanecem.',
};
/** The brain of the cloud is no git folder. */
const CLOUD_REPLACE_TEXT = 'O cérebro passa a ser o zip: arquivos ausentes no zip são removidos. Arquivos ocultos e configurações permanecem.';
const CLOUD_LEFT_OUT = 'Ignorados (arquivos ocultos e configurações)';
/** The most paths of one list in the panel; the count says the rest. */
const SHOWN = 50;

/** `all`: every path, for files that are lost. */
function PathList({ title, paths, all = false }: { title: string; paths: string[]; all?: boolean }) {
  const shown = all ? paths.length : SHOWN;
  if (paths.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer select-none hover:text-muted-foreground">
        {title} <span className="tabular-nums text-muted-foreground">{paths.length}</span>
      </summary>
      <ul className="mt-1 max-h-40 overflow-y-auto rounded-sm bg-muted px-2 py-1 font-mono text-xs">
        {paths.slice(0, shown).map((path) => (
          <li key={path} className="truncate" title={path}>
            {path}
          </li>
        ))}
        {paths.length > shown ? <li className="text-muted-foreground">e mais {paths.length - shown}</li> : null}
      </ul>
    </details>
  );
}

/** "12 files. 3 new, 9 the same.", without what is 0. */
function countsText(files: number, { added, changed, unchanged }: Pick<ImportCheck, 'added' | 'changed' | 'unchanged'>): string {
  const counts: Array<[number, string]> = [
    [added.length, 'novos'],
    [changed.length, 'alterados'],
    [unchanged, 'iguais'],
  ];
  const parts = counts.filter(([n]) => n > 0).map(([n, what]) => `${n} ${what}`);
  return `${files} ${files === 1 ? 'arquivo' : 'arquivos'}.${parts.length > 0 ? ` ${parts.join(', ')}.` : ''}`;
}

/** Before a change that has no undo, or only for a while: the way to keep a copy. */
export function ExportFirst() {
  const [exporting, setExporting] = useState(false);
  const exportFirst = async () => {
    setExporting(true);
    try {
      await downloadBrain();
    } catch (error) {
      toast.error('O cérebro não foi exportado', { description: error instanceof Error ? error.message : undefined });
    } finally {
      setExporting(false);
    }
  };
  return (
    <Button variant="outline" size="sm" className="self-start" onClick={() => void exportFirst()} loading={exporting}>
      {exporting ? null : <Download aria-hidden />} {exporting ? 'Exportando…' : 'Exportar o cérebro primeiro'}
    </Button>
  );
}

/** Every button of the panel is off while an import runs: with the focus on one of them, Tab would leave the panel. The text takes it. */
function useKeptFocus() {
  const text = useRef<HTMLDivElement>(null);
  return { text, keepFocus: () => text.current?.focus({ preventScroll: true }) };
}

/** The browser asks before the tab closes while an import runs. */
function useCloseWarning(busy: boolean) {
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);
}

/** The confirm step: what the import does with each choice, then Cancel or Import. */
function ImportDialog({
  fileName,
  preview,
  mayReplace,
  cloud,
  busy,
  onCancel,
  onImport,
}: Preview & {
  fileName: string;
  cloud: boolean;
  busy: boolean;
  onCancel: () => void;
  onImport: (mode: BrainImportMode) => void;
}) {
  // Replace removes files: it is never chosen for the person, also when Merge cannot take the zip.
  const [mode, setMode] = useState<BrainImportMode | null>(preview.mergeConflict ? null : 'merge');
  const removed = mode === 'replace' ? preview.removed : [];
  const { text, keepFocus } = useKeptFocus();
  useCloseWarning(busy);
  const writes = preview.added.length + preview.changed.length + removed.length;
  const nothing = mode !== null && writes === 0;
  const { workspace } = preview;
  return (
    <DrawerShell
      open
      onOpenChange={(open) => (open || busy ? undefined : onCancel())}
      size="lg"
      title="Importar o cérebro"
      description={
        <>
          <span className="break-all font-mono">{fileName}</span>: {countsText(preview.files, preview)}
        </>
      }
    >
      <DismissLock locked={busy} />
      <DrawerBody>
        <div ref={text} tabIndex={-1} className="space-y-(--sheet-gap) outline-none">
          <div className="flex flex-col gap-2">
            <ModeToggle
              value={mode}
              onChange={setMode}
              removed={preview.removed.length}
              mayReplace={mayReplace}
              mergeConflict={preview.mergeConflict}
              busy={busy}
            />
            {mode ? (
              <p className="text-sm text-muted-foreground">{cloud && mode === 'replace' ? CLOUD_REPLACE_TEXT : MODE_TEXT[mode]}</p>
            ) : null}
            {mayReplace ? null : (
              <p className="text-sm text-muted-foreground">Apenas um proprietário do espaço pode usar Substituir, pois ele remove arquivos.</p>
            )}
          </div>
          {preview.mergeConflict ? <Callout tone="warning">{preview.mergeConflict}.</Callout> : null}
          {workspace.zipId ? (
            <Callout tone="warning">
              O zip é de outra empresa (id <code>{workspace.zipId}</code>). O id aqui permanece <code>{workspace.id}</code>: cada linha salva o utiliza.
            </Callout>
          ) : null}
          {workspace.zipName && workspace.zipName !== workspace.name ? (
            <Callout tone="info">
              O nome da empresa passa a ser {workspace.zipName}
              {workspace.name ? ` (agora ${workspace.name})` : ''}.
            </Callout>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <PathList title="Novos" paths={preview.added} />
            <PathList title="Alterados" paths={preview.changed} />
            <PathList title="Removidos" paths={removed} />
            <PathList title={cloud ? CLOUD_LEFT_OUT : 'Ignorados (ocultos ou ignorados pelo git)'} paths={preview.skipped} />
          </div>
          {nothing ? <p className="text-sm">Nada muda: o cérebro já possui estes arquivos.</p> : null}
          {busy ? <WaitStatus text={`Salvando ${writes} ${writes === 1 ? 'arquivo' : 'arquivos'}…`} /> : null}
        </div>
      </DrawerBody>
      <DrawerFooter>
        <Button variant="outline" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
        <Button
          variant={mode === 'replace' && removed.length > 0 ? 'destructive' : 'default'}
          onClick={() => {
            if (!mode) return;
            keepFocus();
            onImport(mode);
          }}
          loading={busy}
          disabled={nothing || !mode}
        >
          {busy ? 'Importando…' : 'Importar'}
        </Button>
      </DrawerFooter>
    </DrawerShell>
  );
}

/** The confirm step of a zip that goes in parts, then its progress. It is always a Merge, and has no Undo. */
function BigImportDialog({
  chosen: { name, files, check },
  progress,
  failure,
  onCancel,
  onImport,
}: {
  chosen: BigImport;
  /** The part that is sent now; null when none is. */
  progress: { part: number; of: number } | null;
  /** Why the last try stopped. */
  failure: string | null;
  onCancel: () => void;
  onImport: () => void;
}) {
  const busy = progress !== null;
  const { text, keepFocus } = useKeptFocus();
  const nothing = nothingLeft(check);
  useCloseWarning(busy);
  return (
    <DrawerShell
      open
      onOpenChange={(open) => (open || busy ? undefined : onCancel())}
      size="lg"
      title="Importar o cérebro"
      description={
        <>
          <span className="break-all font-mono">{name}</span>: {countsText(files.length, check)}
        </>
      }
    >
      <DismissLock locked={busy} />
      <DrawerBody>
        <div ref={text} tabIndex={-1} className="space-y-(--sheet-gap) outline-none">
          {failure && !busy ? <Callout tone="danger">A importação parou: {failure}</Callout> : null}
          {busy ? (
            <Callout tone="warning">Mantenha esta aba aberta até a importação terminar.</Callout>
          ) : nothing ? null : (
            <Callout tone="warning">
              {check.changed.length > 0
                ? `${check.changed.length} ${check.changed.length === 1 ? 'arquivo' : 'arquivos'} no cérebro ${check.changed.length === 1 ? 'será substituído' : 'serão substituídos'} pelo zip. `
                : ''}
              Não é possível desfazer uma importação deste tamanho.
            </Callout>
          )}
          <div className="flex flex-col gap-1.5">
            <PathList title="Substituídos" paths={check.changed} all />
            <PathList title="Novos" paths={check.added} />
            <PathList title={CLOUD_LEFT_OUT} paths={check.skipped} />
          </div>
          {nothing ? <p className="text-sm">Nada muda: o cérebro já possui estes arquivos.</p> : null}
          {check.changed.length > 0 && !busy ? <ExportFirst /> : null}
          {/* One wait for each part: a slow one says so. */}
          {busy ? <WaitStatus key={progress.part} text={`Importando parte ${progress.part} de ${progress.of}…`} /> : null}
        </div>
      </DrawerBody>
      <DrawerFooter>
        <Button variant="outline" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
        <Button
          onClick={() => {
            keepFocus();
            onImport();
          }}
          loading={busy}
          disabled={nothing}
        >
          {busy ? 'Importando…' : failure ? 'Continuar' : 'Importar'}
        </Button>
      </DrawerFooter>
    </DrawerShell>
  );
}

/**
 * The import of a zip into the brain, after a look at what changes: `choose` reads the preview, and `dialog` (to render) asks
 * Merge or Replace, then imports, with Undo in its toast. The Brain page and the Brain step of the set-up use it, so both go
 * through the same route and its checks. `onImported` hears of an import that changed the brain. `cloud`: a zip that is too big
 * for one request goes in parts. `reading`: the text of the button while the zip is read, else null.
 */
export function useBrainImport({ onImported, cloud = false }: { onImported?: () => void; cloud?: boolean } = {}) {
  const queryClient = useQueryClient();
  const [reading, setReading] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [big, setBig] = useState<BigImport | null>(null);
  const [progress, setProgress] = useState<{ part: number; of: number } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  /** The page that shows the import is gone: no further part goes, as nothing would say so. */
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);
  const [chosen, setChosen] = useState<({ file: Blob; name: string } & Preview) | null>(null);

  const choose = async (file: Blob, name: string) => {
    if (!cloud && file.size > MAX_BRAIN_ZIP_BYTES) {
      toast.error('Este zip não pode ser importado', { description: `Ele é maior que ${MAX_BRAIN_ZIP_BYTES / 1024 / 1024} MB.` });
      return;
    }
    setReading('Lendo…');
    let refused: unknown = null;
    try {
      const zip = cloud ? await lookAtBig(file, name, setReading, (reason) => (refused = reason)) : null;
      if (zip) {
        // Nothing is left to send: an earlier try that stopped is complete now.
        if (nothingLeft(zip.check)) await endImport(zip.id);
        setFailure(null);
        setBig(zip);
        return;
      }
      setChosen({ file, name, ...(await previewImport(file)) });
    } catch (last) {
      const error = refused ?? last;
      toast.error('Este zip não pode ser importado', { description: error instanceof Error ? error.message : undefined });
    } finally {
      setReading(null);
    }
  };

  const undoNow = async (commit: string) => {
    try {
      const result = await undoImport(commit);
      toast.success('Importação desfeita: o cérebro voltou ao estado anterior', { description: result.settingsChanged ? RESTART : undefined });
      await queryClient.invalidateQueries({ queryKey: MADISON_QUERY_KEY });
    } catch (error) {
      toast.error('Não foi possível desfazer', { description: error instanceof Error ? error.message : undefined });
    }
  };

  const importNow = async (mode: BrainImportMode) => {
    if (!chosen) return;
    setImporting(true);
    try {
      const result = await runImport(chosen.file, mode, chosen.preview.token);
      const { title, description } = importedText(result);
      const commit = result.commit;
      // Longer than the default, so that there is time for Undo.
      toast.success(title, {
        description,
        duration: 15_000,
        action: commit ? { label: 'Desfazer', onClick: () => void undoNow(commit) } : undefined,
      });
      setChosen(null);
      await queryClient.invalidateQueries({ queryKey: MADISON_QUERY_KEY });
      if (commit) onImported?.();
    } catch (error) {
      toast.error('A importação não foi concluída', { description: error instanceof Error ? error.message : undefined });
    } finally {
      setImporting(false);
    }
  };

  const importParts = async () => {
    if (!big) return;
    setProgress({ part: 1, of: 1 });
    stoppedHere.delete(big.id);
    try {
      const result = await sendParts(big, (part, of) => {
        if (left.current) throw new LeftError();
        setProgress({ part, of });
      });
      toast.success(importedText(result).title);
      setBig(null);
      if (result.commit) onImported?.();
    } catch (error) {
      stoppedHere.add(big.id);
      if (left.current) {
        toast.error('A importação parou', { description: 'Importe o mesmo zip novamente para adicionar o restante.' });
        return;
      }
      setFailure(error instanceof Error ? error.message : 'Sem resposta. Tente novamente.');
      try {
        // What is in stays, and the person looks at what is left before the import goes on.
        const check = await checkImport(big.list);
        setBig({ ...big, check: { ...check, skipped: big.check.skipped } });
        if (nothingLeft(check)) {
          // Only the answer to the last part was lost.
          await endImport(big.id);
          setFailure(null);
        }
      } catch {
        // The list stays as it was: a part whose files changed since then is refused.
      }
    } finally {
      setProgress(null);
      await queryClient.invalidateQueries({ queryKey: MADISON_QUERY_KEY });
    }
  };

  const dialog = big ? (
    <BigImportDialog chosen={big} progress={progress} failure={failure} onCancel={() => setBig(null)} onImport={() => void importParts()} />
  ) : chosen ? (
    <ImportDialog
      fileName={chosen.name}
      preview={chosen.preview}
      mayReplace={chosen.mayReplace}
      cloud={cloud}
      busy={importing}
      onCancel={() => setChosen(null)}
      onImport={(mode) => void importNow(mode)}
    />
  ) : null;
  return { choose, reading, importing: importing || progress !== null, dialog };
}

/** Export and Import of the company brain, for the header of the Brain page (a self-hosted Madison with a company folder, and the cloud). */
export function BrainTransfer({ cloud = false }: { cloud?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const { choose, reading, importing, dialog } = useBrainImport({ cloud });

  const exportNow = async () => {
    setExporting(true);
    try {
      await downloadBrain();
    } catch (error) {
      toast.error('O cérebro não foi exportado', { description: error instanceof Error ? error.message : undefined });
    } finally {
      setExporting(false);
    }
  };

  const pick = (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (file) void choose(file, file.name);
  };

  return (
    <div className="flex items-center gap-2 pb-2">
      <Tooltip content={EXPORT_HINT}>
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => void exportNow()} loading={exporting}>
          {exporting ? null : <Download aria-hidden />} {exporting ? 'Exportando…' : 'Exportar'}
        </Button>
      </Tooltip>
      <Tooltip content="Importa um zip do cérebro após você conferir as alterações">
        <Button
          variant="outline"
          size="sm"
          className="h-8 text-xs"
          onClick={() => input.current?.click()}
          loading={reading !== null}
          disabled={importing}
        >
          {reading ? null : <Upload aria-hidden />} {reading ?? 'Importar'}
        </Button>
      </Tooltip>
      <input
        ref={input}
        type="file"
        accept=".zip,application/zip"
        className="hidden"
        aria-label="Zip do cérebro para importar"
        onChange={(event) => pick(event.target.files?.[0])}
      />
      {dialog}
    </div>
  );
}
