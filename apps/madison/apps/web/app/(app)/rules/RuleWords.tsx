'use client';

import type { SetupAnswer } from '@madison/core/madison';
import { CLOUD_KEY_LABELS, CLOUD_PROVIDER_KEYS } from '@madison/core/madison/setup/cloud-keys-contract';
import { loginNeeded } from '@madison/core/madison/setup/contract';
import type { RuleDraft } from '@madison/core/madison/user-rules/contract';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ModelPanel } from '../model-provider/ModelPanel';

/** What Madison misses to write a rule from words, and the button that opens the panel of the model: null for a person who cannot add it. */
export type ModelNeed = { text: string; action: { label: string } | null };

const LOG_IN = {
  claude: { text: 'Entre no Claude para descrever uma regra.', label: 'Entrar no Claude' },
  codex: { text: 'Entre na OpenAI para descrever uma regra.', label: 'Entrar na OpenAI' },
  gemini: { text: 'Adicione uma chave Gemini para descrever uma regra.', label: 'Adicionar chave Gemini' },
} as const;

/**
 * Null when the model has its login, or when that is not known: the server says then what is wrong. `owner`: the person may add a key
 * (a member of a cloud workspace may not).
 */
export function modelNeedOf({ setup, owner }: { setup: SetupAnswer | undefined; owner: boolean }): ModelNeed | null {
  if (!setup || !loginNeeded(setup)) return null;
  const runtime = setup.model?.runtime ?? 'claude';
  if (!setup.cloud) {
    const { text, label } = LOG_IN[runtime];
    return { text, action: { label } };
  }
  const key = CLOUD_PROVIDER_KEYS[runtime];
  const name = CLOUD_KEY_LABELS[key];
  return owner
    ? { text: `A Madison precisa da sua ${name} para escrever uma regra.`, action: { label: 'Adicionar a chave' } }
    : { text: `A Madison precisa da ${name} de um proprietário do espaço para escrever uma regra.`, action: null };
}

/**
 * The main button while the model has no login: it opens the panel that takes it. What the person typed stays in the form. Without a `label`
 * there is no button, and a panel that is open stays: one failed look at the agent service must not take a key that is half typed.
 */
export function OpenModel({ label }: { label: string | null }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      {label ? (
        <Button type="button" onClick={() => setOpen(true)}>
          {label}
        </Button>
      ) : null}
      <ModelPanel open={open} onClose={close} onReady={close} />
    </>
  );
}

/** The main button of the words. `arrived`: a rule for the form, given on once to `onArrive`. */
export function WriteRule({
  ready,
  writing,
  arrived,
  onWrite,
  onArrive,
}: {
  ready: boolean;
  writing: boolean;
  arrived: RuleDraft | null;
  onWrite: () => void;
  onArrive: () => void;
}) {
  const given = useRef<RuleDraft | null>(null);
  useEffect(() => {
    if (!arrived || given.current === arrived) return;
    given.current = arrived;
    onArrive();
  }, [arrived, onArrive]);
  return (
    <Button type="button" disabled={!ready} loading={writing} onClick={onWrite}>
      {writing ? 'Escrevendo a regra…' : 'Escrever a regra'}
    </Button>
  );
}
