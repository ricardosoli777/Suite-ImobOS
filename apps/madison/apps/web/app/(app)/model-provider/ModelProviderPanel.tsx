'use client';

import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import {
  DEFAULT_PROVIDER,
  MODEL_ID_PATTERN,
  MODEL_PROVIDERS,
  MODEL_SETTINGS,
  PROVIDER_KEY_SETTINGS,
  PROVIDER_LABELS,
  SUGGESTED_MODELS,
  type ModelProvider,
  type ProviderCatalogResult,
  type ProviderKeyName,
} from '@madison/core/madison/providers/providers';

import { ProviderLogo } from '@/components/shell/AgentLogo';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import { CHOICE_TILE, CHOSEN_TILE } from '@/components/ui/choice-tile';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SavedMark } from '@/components/ui/saved-mark';
import { Skeleton } from '@/components/ui/skeleton';
import { WaitStatus } from '@/components/ui/wait-status';
import { ErrorMark } from '@/components/ui/marks';
import { cn } from '@/libs/utils/cn';

import { SETUP_KEY } from '../setup/use-setup';

import { fetchModelCatalog, MODEL_KEY, type ModelStatus, providerState, saveModelChoice, useModelStatus } from './model-api';
import { DeviceSignIn } from './DeviceSignIn';
import { codexLoginOf } from './codex-login';
import { ProviderKeyField } from './ProviderKeyField';
import { SubscriptionWay } from './SubscriptionWay';

/** Something to tell after a save, or what went wrong. */
type Note = { tone: 'ok' | 'danger'; text: string } | null;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2 border-t border-border pt-3" role="group" aria-label={title}>
      <p className="text-sm font-medium text-foreground">{title}</p>
      {children}
    </div>
  );
}

/**
 * The address of an OpenAI-compatible endpoint (a gateway, for example), and its key. Optional: without one, Madison uses OpenAI
 * itself. The server checks the address (https, a public name) before it stores it. A new address removes the key saved for the
 * old one.
 */
function CustomEndpoint({
  model,
  save,
  busy,
  keyMarked,
  onChange,
}: {
  model: ModelStatus;
  /** Whether a saved key has its check mark here: not when it is refused, or when a row says its state. */
  keyMarked: boolean;
  save: (endpointUrl: string | null) => Promise<unknown>;
  busy: boolean;
  onChange: (model: ModelStatus) => void;
}) {
  const current = model.choice.endpointUrl;
  const inSettings = model.agent?.keysInSettings.endpoint ?? false;
  // OPENAI_API_KEY of .env without OPENAI_BASE_URL: Codex sends that key to OpenAI, and the page's address is not used.
  const keyTurnsItOff = !inSettings && (model.agent?.keysInSettings.openai ?? false);
  const [open, setOpen] = useState(current !== null || inSettings);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get('endpointUrl') ?? '').trim();
    if (!typed && !current) return;
    void save(typed || null);
  };
  if (!open)
    return (
      <Button type="button" size="sm" variant="outline" className="w-fit" onClick={() => setOpen(true)}>
        Usar endpoint personalizado (opcional)
      </Button>
    );
  return (
    <Section title="Endpoint personalizado (opcional)">
      {inSettings ? (
        <p className="text-sm text-muted-foreground">
          <span className="font-mono">{PROVIDER_KEY_SETTINGS.endpoint}</span> no .env do Madison está em uso e tem prioridade sobre um endereço digitado aqui.
        </p>
      ) : null}
      {keyTurnsItOff ? (
        <p className="text-sm text-muted-foreground">
          <span className="font-mono">OPENAI_API_KEY</span> no .env do Madison está em uso com a OpenAI: um endereço digitado aqui não será usado. Defina <span className="font-mono">OPENAI_BASE_URL</span> junto com ela ou remova a chave do .env.
        </p>
      ) : null}
      <form onSubmit={submit} className="space-y-2">
        <span className="flex items-center gap-1">
          <Label htmlFor="endpoint-url">Endereço do endpoint</Label>
          {current ? <SavedMark /> : null}
        </span>
        <div className="flex flex-wrap gap-2">
          <Input
            id="endpoint-url"
            name="endpointUrl"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://gateway.example.com/v1"
            defaultValue={current ?? ''}
            key={current ?? ''}
            disabled={busy}
            className="min-w-0 flex-1 basis-40"
          />
          <Button type="submit" variant="outline" disabled={busy}>
            Salvar endereço
          </Button>
          {current ? (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => void save(null)}>
              Remover
            </Button>
          ) : null}
        </div>
      </form>
      {current && !inSettings ? (
        <ProviderKeyField name="endpoint" status={model.keys.endpoint} inSettings={false} marked={keyMarked} onChange={onChange} />
      ) : null}
    </Section>
  );
}

/** How often, and how long, the page looks again after a switch: the agent's start check takes 300 s at most. */
const LOOK_MS = 5_000;
const LOOK_FOR_MS = 330_000;
/** The model status has no answer yet: its first answer is the baseline of what runs, not a change. */
const NOT_YET = 'not-yet';
/** How often it looks while a choice of the page does not run yet but can (the agent tries a failed one again by itself). */
const LOOK_SLOW_MS = 15_000;

/**
 * The model provider of a self-hosted Madison, in the Claude step of the first-run page and in Settings: Claude (the default),
 * OpenAI or Gemini, a model, and the provider's key or sign-in. The agent service says whether the page can start OpenAI or Gemini
 * (`canSwitch`): when it cannot, both are turned off, with the agent's reason. A chosen provider that does not run leaves the one
 * that ran before running, and the page says so. A setting in `.env` wins over the page, and the page says that too.
 * On the first-run page the providers are three tiles, and the model waits behind a button. Settings has the parts in its rows (useModelPanel).
 */
export function ModelProviderPanel() {
  const { instead, choice, login } = useModelPanel();
  if (instead) return instead;
  return (
    <Card padding="none" className="space-y-3 border-0 bg-transparent" role="group" aria-label="Provedor de modelo">
      {choice}
      {login ? <div className="space-y-3 border-t border-border pt-3">{login}</div> : null}
    </Card>
  );
}

interface ModelPanel {
  /** What the agent and the page know of the model; undefined before the first answer. */
  model: ModelStatus | undefined;
  /** The agent gave no answer at the last read: `model` then has what it said before, when it said something. */
  silent: boolean;
  /** In place of the parts, while there is nothing to choose from. */
  instead: ReactNode;
  /** The provider and the model. */
  choice: ReactNode;
  /** The key or the sign-in of OpenAI or Gemini; null for Claude. */
  login: ReactNode;
}

/**
 * The parts of the panel. In Settings (`inRow`) they are under two rows (settings/OwnRows.tsx): the row of the login names what the provider
 * runs on, and says its state and what is wrong with it. The fields then say nothing of it again.
 */
export function useModelPanel({ inRow = false }: { inRow?: boolean } = {}): ModelPanel {
  const guided = !inRow;
  const queryClient = useQueryClient();
  const { data: read, isPending, refetch } = useModelStatus();
  // In Settings one missed answer of the agent takes nothing away: a key that was refused still is, and a field that is open stays.
  const [heard, setHeard] = useState<ModelStatus | null>(null);
  if (inRow && read?.agent && read !== heard) setHeard(read);
  const silent = Boolean(read && !read.agent);
  const model =
    inRow && read && silent && heard
      ? {
          ...heard,
          choice: read.choice,
          stored: read.stored,
          keys: read.keys,
          // The login of Codex has a question of its own, which can have its answer.
          codexLogin: read.codexLogin ?? heard.codexLogin,
        }
      : read;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [picksModel, setPicksModel] = useState(!guided);
  const [catalog, setCatalog] = useState<ProviderCatalogResult | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  // After a switch to OpenAI or Gemini, the agent checks the new runtime first (up to 300 s), and then it runs or the one before
  // stays. The page looks again until then, so the panel and the steps of the set-up page show what came of it. It also looks
  // while the agent starts a provider (`starting`), and more slowly while a choice of the page that the agent can start does not
  // run (a failed check, which the agent tries again by itself). An agent from before `starting` names a provider in `running`
  // already while it checks it, also when it tries a failed one again, so the page goes on looking, slowly, while one runs.
  const [lookUntil, setLookUntil] = useState(0);
  const watched = read?.agent;
  const startingNow = Boolean(watched?.starting);
  const notRunning = Boolean(
    watched &&
    watched.chosenFrom !== 'settings' &&
    watched.canSwitch !== false &&
    model &&
    model.choice.provider !== 'claude' &&
    watched.available.includes(model.choice.provider) &&
    (watched.running !== model.choice.provider || watched.starting === undefined),
  );
  const fast = Boolean(lookUntil) || startingNow;
  // The agent takes a key that it missed by itself, and then the row says so.
  const notTaken = Boolean(
    model &&
    ((model.codexSendsNoKey && (model.keys.openai.source === 'stored' || model.keys.endpoint.source === 'stored')) ||
      (model.geminiSendsNoKey && model.keys.gemini.source === 'stored')),
  );
  const lookEvery = fast ? LOOK_MS : notRunning || (inRow && (silent || notTaken)) ? LOOK_SLOW_MS : 0;
  useEffect(() => {
    if (!lookEvery) return;
    const look = setInterval(() => {
      if (lookUntil && Date.now() > lookUntil) setLookUntil(0);
      // A tab in the background asks nothing: it looks again when it is shown (the query's refetch on focus).
      if (document.visibilityState === 'hidden') return;
      void queryClient.invalidateQueries({ queryKey: MODEL_KEY });
      // The set-up answer asks Zernio too: the slow look reads it only when what runs changed (below).
      if (fast) void queryClient.invalidateQueries({ queryKey: SETUP_KEY });
    }, lookEvery);
    return () => clearInterval(look);
  }, [lookEvery, lookUntil, fast, queryClient]);
  // What runs changed: the steps of the set-up page read it again. The first answer is the baseline, not a change; a save reads
  // the set-up answer itself (show, below) and moves the baseline, so the steps are read once.
  // `null`: the agent gave no answer (a change too, when it comes back); NOT_YET: no model answer at all yet.
  const runningNow = read ? (watched?.running ?? null) : NOT_YET;
  const ranBefore = useRef(runningNow);
  useEffect(() => {
    if (ranBefore.current === runningNow) return;
    const first = ranBefore.current === NOT_YET;
    ranBefore.current = runningNow;
    if (!first) void queryClient.invalidateQueries({ queryKey: SETUP_KEY });
  }, [runningNow, queryClient]);

  const nothing = { model, silent, choice: null, login: null };
  if (isPending) return { ...nothing, instead: <Skeleton className="h-24 w-full" aria-label="Carregando provedor de modelo" /> };
  // A later read that fails changes nothing: a key that is typed here stays.
  if (!model)
    return {
      ...nothing,
      instead: (
        <Callout
          tone="danger"
          action={
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          }
        >
          O Madison não conseguiu ler o provedor de modelo.
        </Callout>
      ),
    };

  const show = (next: ModelStatus) => {
    ranBefore.current = next.agent?.running ?? null;
    queryClient.setQueryData(MODEL_KEY, next);
    // The steps of the set-up page read what runs and its sign-in from there: they follow at once, not at their next look.
    void queryClient.invalidateQueries({ queryKey: SETUP_KEY });
  };
  // What the agent said of a key or of the endpoint is of the one before this change, until it answers again.
  const showChanged = (what: ProviderKeyName | 'address') => (next: ModelStatus) => {
    if (!next.agent)
      setHeard((last) => {
        if (!last) return last;
        if (what === 'gemini') return { ...last, geminiSendsNoKey: null };
        const inUse = what === 'address' || (what === 'endpoint') === codexLoginOf(last).onEndpoint;
        return {
          ...last,
          codexSendsNoKey: null,
          codexKeyRefused: last.codexKeyRefused && !inUse,
          codexEndpoint: what === 'address' ? null : last.codexEndpoint,
        };
      });
    show(next);
  };
  const agent = model.agent;
  const { chosen, running, fromSettings: providerInSettings } = providerState(model);
  // Only the agent can say what runs: with no answer, the page claims nothing.
  // `starting` and `startFailed` come from an agent that reports its start check; one from before reports neither.
  const starting = !silent && agent?.starting && agent.starting === chosen ? agent.starting : null;
  // While the agent tries a failed one again, it gives both: the page shows both. Once the chosen one runs, no failure line shows.
  const startFailed = silent || chosen === 'claude' || running === chosen ? null : (agent?.startFailed ?? null);
  const standsIn = !silent && Boolean(agent) && !starting && !startFailed && chosen !== 'claude' && running !== chosen;
  // An agent from before `canSwitch` gives none: then the choice stays open, as before.
  const cannotSwitch = !providerInSettings && agent?.canSwitch === false;
  const codex = codexLoginOf(model);

  const save = async (change: Partial<ModelStatus['choice']>, said: string): Promise<boolean> => {
    setBusy(true);
    setNote(null);
    try {
      const next = await saveModelChoice({ ...model.choice, ...change });
      if (next.choice.endpointUrl === model.choice.endpointUrl) show(next);
      else showChanged('address')(next);
      setNote({ tone: 'ok', text: said });
      return true;
    } catch (error) {
      setNote({ tone: 'danger', text: error instanceof Error ? error.message : 'A escolha não foi salva. Tente novamente.' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const choose = (provider: ModelProvider) => {
    if (provider === model.choice.provider) return;
    setCatalog(null);
    // A model and an endpoint belong to their provider.
    void save({ provider, model: null, endpointUrl: null }, `Salvo: ${PROVIDER_LABELS[provider]}.`).then((saved) => {
      if (saved && provider !== 'claude') setLookUntil(Date.now() + LOOK_FOR_MS);
    });
  };

  const refreshCatalog = async () => {
    setLoadingCatalog(true);
    setNote(null);
    try {
      const nextCatalog = await fetchModelCatalog(chosen, true);
      setCatalog(nextCatalog);
    } catch (error) {
      setNote({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível carregar o catálogo do provedor. Tente novamente.',
      });
    } finally {
      setLoadingCatalog(false);
    }
  };

  const activeCatalog = catalog && catalog.provider === chosen ? catalog : null;
  const savedModelMissing = Boolean(
    activeCatalog &&
      activeCatalog.status === 'ok' &&
      model.choice.provider === chosen &&
      model.choice.model &&
      !activeCatalog.models.includes(model.choice.model),
  );
  const incompatibleItems = activeCatalog ? activeCatalog.items.filter((item) => !item.compatible) : [];
  const suggestions =
    activeCatalog && activeCatalog.models.length > 0 ? activeCatalog.models : SUGGESTED_MODELS[chosen];

  const saveModel = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get('model') ?? '').trim();
    if (typed && !MODEL_ID_PATTERN.test(typed)) {
      setNote({ tone: 'danger', text: 'O ID do modelo aceita apenas letras, dígitos e . _ : / -, com até 100 caracteres.' });
      return;
    }
    void save({ model: typed || null }, typed ? `Salvo: modelo ${typed}.` : 'Salvo: modelo padrão.');
  };

  const choice = (
    <>
      {guided ? null : <p className="text-sm font-medium text-foreground">Provedor de modelo</p>}

      <div role="radiogroup" aria-label="Provedor" className={guided ? 'grid grid-cols-3 gap-2' : 'flex flex-wrap gap-2'}>
        {MODEL_PROVIDERS.map((provider) => (
          <Button
            key={provider}
            type="button"
            size="sm"
            variant="outline"
            role="radio"
            aria-checked={chosen === provider}
            // The look of a chosen outline button (button.tsx gives it to aria-pressed, which a radio does not have).
            className={
              guided
                ? cn(CHOICE_TILE, 'look-v2:h-20', chosen === provider && CHOSEN_TILE)
                : 'aria-checked:border-foreground aria-checked:bg-secondary'
            }
            disabled={busy || providerInSettings || !model.canStore || (cannotSwitch && provider !== 'claude')}
            aria-describedby={cannotSwitch && provider !== 'claude' && agent?.switchNeeds ? 'provider-switch-needs' : undefined}
            onClick={() => choose(provider)}
          >
            {/* The provider's mark, beside its name: aria-hidden (no title), so the name alone names the radio. */}
            <ProviderLogo provider={provider} />
            {PROVIDER_LABELS[provider]}
            {provider === DEFAULT_PROVIDER && !guided ? <span className="text-muted-foreground"> (padrão)</span> : null}
          </Button>
        ))}
      </div>
      {providerInSettings ? (
        <p className="text-sm text-muted-foreground">
          <span className="font-mono">MADISON_PROVIDER</span> no .env do Madison define o provedor. Altere por lá.
        </p>
      ) : null}
      {cannotSwitch && agent?.switchNeeds ? (
        <p id="provider-switch-needs" className="text-sm text-muted-foreground">
          {agent.switchNeeds}
        </p>
      ) : null}
      {model.canStore ? null : (
        <p className="text-sm text-foreground">
          <ErrorMark />
          O Madison não consegue salvar escolhas: MADISON_SECRET_KEY não está definida.
        </p>
      )}
      {starting ? (
        <Callout tone="info">
          {PROVIDER_LABELS[starting]} está iniciando: o Madison verifica antes. Até lá, {PROVIDER_LABELS[running]} continua ativo.
        </Callout>
      ) : null}
      {startFailed ? <Callout tone="warning">{startFailed}</Callout> : null}
      {standsIn ? (
        <Callout tone="warning">
          {PROVIDER_LABELS[chosen]} não está rodando agora, então o Madison mantém {PROVIDER_LABELS[running]}.
          {cannotSwitch && agent?.switchNeeds ? ' A linha acima explica o motivo.' : ' Os logs do serviço do agente explicam o motivo.'} Sua escolha e suas chaves foram mantidas.
        </Callout>
      ) : null}
      {busy ? <WaitStatus text="Salvando…" /> : null}
      {note ? (
        note.tone === 'danger' ? (
          <Callout tone="danger">{note.text}</Callout>
        ) : (
          // For a screen reader: the chosen button and the check marks show it.
          <p role="status" className="sr-only">
            {note.text}
          </p>
        )
      ) : null}

      {picksModel || model.choice.model || agent?.modelFrom === 'settings' ? (
        <form onSubmit={saveModel} className="space-y-2">
          <span className="flex items-center gap-1">
            <Label htmlFor="model-id">Modelo</Label>
            {model.choice.provider === chosen && model.choice.model ? <SavedMark /> : null}
          </span>
          <div className="flex flex-wrap gap-2">
            <Input
              id="model-id"
              name="model"
              list="model-suggestions"
              autoComplete="off"
              spellCheck={false}
              placeholder={`Padrão de ${PROVIDER_LABELS[chosen]}`}
              defaultValue={model.choice.provider === chosen ? (model.choice.model ?? '') : ''}
              key={`${chosen}:${model.choice.model ?? ''}`}
              disabled={busy || !model.canStore || providerInSettings}
              className="min-w-0 flex-1 basis-40"
            />
            <datalist id="model-suggestions">
              {suggestions.map((id) => (
                <option key={id} value={id} />
              ))}
            </datalist>
            <Button type="submit" variant="outline" disabled={busy || !model.canStore || providerInSettings}>
              Salvar modelo
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={busy || loadingCatalog} onClick={() => void refreshCatalog()}>
              {loadingCatalog ? 'Atualizando…' : 'Atualizar modelos'}
            </Button>
          </div>
          {activeCatalog?.status === 'ok' ? (
            <p className="text-xs text-muted-foreground">
              {activeCatalog.compatibleCount} modelo(s) compatível(is) carregado(s) ({activeCatalog.pagesFetched} página(s)). A disponibilidade no CLI depende da versão fixada.
            </p>
          ) : null}
          {activeCatalog && activeCatalog.status !== 'ok' ? (
            <Callout
              tone={
                activeCatalog.status === 'invalid_or_revoked_key' ||
                activeCatalog.status === 'rate_limited_or_quota_exceeded' ||
                activeCatalog.status === 'pagination_loop_detected' ||
                activeCatalog.status === 'pagination_interrupted_partial'
                  ? 'danger'
                  : 'warning'
              }
            >
              {activeCatalog.error ?? 'Nenhum modelo compatível foi retornado para esta conta.'}
            </Callout>
          ) : null}
          {savedModelMissing ? (
            <Callout tone="warning">
              O modelo salvo <span className="font-mono">{model.choice.model}</span> não foi retornado por {PROVIDER_LABELS[chosen]} para esta chave. Sua seleção foi mantida até escolher outro modelo.
            </Callout>
          ) : null}
          {incompatibleItems.length > 0 ? (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">Outros modelos da conta ({incompatibleItems.length} incompatíveis)</summary>
              <ul className="mt-1 space-y-1 pl-4">
                {incompatibleItems.map((item) => (
                  <li key={item.id}>
                    <span className="font-mono">{item.id}</span> ({item.modality}: {item.incompatibilityReason ?? 'incompatível'})
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {agent?.modelFrom === 'settings' ? (
            <p className="text-sm text-muted-foreground">
              <span className="font-mono">{MODEL_SETTINGS[chosen]}</span> no .env do Madison define o modelo e tem prioridade.
            </p>
          ) : null}
        </form>
      ) : (
        <Button type="button" size="sm" variant="ghost" className="-ml-2 text-muted-foreground" onClick={() => setPicksModel(true)}>
          Escolher modelo
        </Button>
      )}
    </>
  );
  const login =
    chosen === 'codex' ? (
      <>
        <div className="space-y-2">
          <ProviderKeyField
            name="openai"
            status={model.keys.openai}
            inSettings={codex.envKey}
            otherLogin={!codex.hasKey && (model.codexLogin === 'chatgpt' || (inRow && model.codexLogin === 'api_key'))}
            // OPENAI_API_KEY of .env is the key of the endpoint too.
            marked={!(codex.keyRefused && (!codex.onEndpoint || codex.envKey))}
            titled={!(inRow && (codex.uses === 'openai' || (codex.uses === 'endpoint' && codex.envKey)))}
            onChange={showChanged('openai')}
          />
          {inRow ? null : (
            <>
              {codex.loginKeyRefused && !codex.hasKey ? (
                <p className="text-sm text-foreground">
                  OpenAI refused the API key of Codex&apos;s own login (codex login). Type a key here that works.
                </p>
              ) : null}
              {codex.envEndpointKeyless ? (
                <p className="text-sm text-foreground" role="status">
                  The endpoint of .env (OPENAI_BASE_URL) has no key: set OPENAI_API_KEY next to it in .env.
                </p>
              ) : null}
              {codex.keyRefused ? (
                <p className="text-sm text-foreground" role="status">
                  {codex.onEndpoint ? 'The endpoint' : 'OpenAI'} refused the API key that Codex uses now. Replace it with a key that works.
                </p>
              ) : null}
            </>
          )}
        </div>
        <CustomEndpoint
          model={model}
          keyMarked={!(codex.uses === 'endpoint' && (inRow || codex.keyRefused))}
          busy={busy}
          onChange={showChanged('endpoint')}
          // The section shows for Codex, also when MADISON_PROVIDER=codex chose it and the page still holds Claude: the
          // endpoint is kept for Codex only, so it is saved with Codex (a model of another provider is not carried over).
          save={(endpointUrl) =>
            save(
              { provider: 'codex', endpointUrl, ...(model.choice.provider === 'codex' ? {} : { model: null }) },
              endpointUrl ? 'Saved: the endpoint address.' : 'Removed: the endpoint.',
            )
          }
        />
        <SubscriptionWay label="Usar sua assinatura do ChatGPT" startsOpen={codex.onChatGpt && !codex.hasKey}>
          {codex.hasKey ? (
            <p className="text-sm text-foreground">
              {agent?.keysInSettings.openai || agent?.keysInSettings.endpoint
                ? 'As configurações OpenAI do .env estão em uso. Remova-as para usar sua assinatura.'
                : codex.onEndpoint
                  ? 'Seu endpoint está em uso. Remova-o para usar sua assinatura.'
                  : 'Sua API Key está em uso. Remova-a para usar sua assinatura.'}
            </p>
          ) : null}
          <DeviceSignIn model={model} stated={inRow && (codex.uses === 'chatgpt' || codex.uses === 'codex_login')} onChange={show} />
        </SubscriptionWay>
      </>
    ) : chosen === 'gemini' ? (
      <ProviderKeyField
        name="gemini"
        status={model.keys.gemini}
        inSettings={agent?.keysInSettings.gemini ?? false}
        titled={!inRow}
        onChange={showChanged('gemini')}
      />
    ) : null;
  return { model, silent, instead: null, choice, login };
}
