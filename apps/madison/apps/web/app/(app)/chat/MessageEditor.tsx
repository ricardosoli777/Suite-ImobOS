'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

/**
 * A sent message, open for editing. Saving removes it and everything below it, then sends the new text; until the
 * chat has gone back, nothing is removed, and a refusal keeps the editor open with the text as typed.
 */
export function MessageEditor({
  text: sent,
  imageCount,
  onCancel,
  onSave,
}: {
  text: string;
  imageCount: number;
  onCancel: () => void;
  /** Resolves false when the chat could not go back; the error shows elsewhere. */
  onSave: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState(sent);
  const [saving, setSaving] = useState(false);
  const ready = text.trim().length > 0;
  const save = async () => {
    if (!ready || saving) return;
    setSaving(true);
    const done = await onSave(text.trim());
    if (!done) setSaving(false);
  };
  return (
    <form
      aria-label="Editar mensagem"
      className="ml-auto flex w-full max-w-xl flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Textarea
        aria-label="Texto da mensagem"
        value={text}
        autoFocus
        rows={Math.min(10, Math.max(3, text.split('\n').length))}
        disabled={saving}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onCancel();
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void save();
          }
        }}
      />
      <p className="text-[11px] text-muted-foreground">
        Salvar remove esta mensagem e todas as mensagens abaixo dela, e envia o novo texto.
        {imageCount > 0 ? ` ${imageCount === 1 ? 'A imagem não é enviada novamente.' : 'As imagens não são enviadas novamente.'}` : ''}
      </p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" disabled={!ready || saving}>
          {saving ? 'Salvando…' : 'Salvar e enviar'}
        </Button>
      </div>
    </form>
  );
}
