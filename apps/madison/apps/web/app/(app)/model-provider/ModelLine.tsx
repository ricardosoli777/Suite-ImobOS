'use client';

import { Button } from '@/components/ui/button';

import { useCloudKeys } from '../settings/cloud-keys-api';
import { AskOwner } from '../settings/CloudKeysNotice';

/** Over the chat box after a message was refused for want of a model, and the panel for it was closed: the way back to that panel. */
export function ModelLine({ cloud, onOpen }: { cloud: boolean; onOpen: () => void }) {
  const { data: keys } = useCloudKeys({ enabled: cloud });
  // Only an owner adds the key of a hosted workspace.
  const adds = !cloud || keys?.canChange !== false;
  return (
    <section
      aria-label="Sem modelo"
      className="flex min-h-10 items-center gap-2 rounded-lg border border-border bg-muted/40 py-1 pl-3 pr-1 text-sm"
    >
      <span className="min-w-0 flex-1">
        {cloud ? 'A Madison precisa de uma chave de IA para responder.' : 'A Madison precisa de um modelo para responder.'}
        {adds ? null : (
          <>
            {' '}
            <AskOwner to="adicionar" />
          </>
        )}
      </span>
      {adds ? (
        <Button type="button" variant="outline" size="sm" onClick={onOpen} className="shrink-0">
          {cloud ? 'Adicionar chave de IA' : 'Escolher modelo'}
        </Button>
      ) : null}
    </section>
  );
}
