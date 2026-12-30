'use client';

import { useQuery } from '@tanstack/react-query';
import type { AlertFacts, ChatSession } from '@madison/core/madison';
import { whoIs } from '@madison/core/madison/owner-identity';
import { ArrowRight } from '@/components/ui/icons';
import { getJson, MADISON_QUERY_KEY } from '../paged-list';
import { changesWork } from '@madison/core/madison/chat/routine-work';
import { useAccountNames } from '../platform';
import { type ActionCall, type ActionLine, actionTitle, changedRoutineLines, newRoutineLines, scheduleWords } from './action-words';
import { CHAT_API } from './chat-api';
import { ShownText } from './ShownText';
import { useDeletedChatNames } from './use-conversations';
import { useDeletedRoutineNames, useSavedRoutine } from './use-routines';

const KEY = [...MADISON_QUERY_KEY, 'chat', 'action-subject'];
const RUNS_COST = 'Cada execução usa seu modelo de IA, como uma conversa.';
/** All of it, however long: the person allows every line. */
const TEXT = 'whitespace-pre-wrap break-words';

function Lines({ lines }: { lines: ActionLine[] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
      {lines.map(({ label, value, before }) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 space-y-1 text-foreground">
            {before === undefined ? null : (
              <p className={`${TEXT} text-muted-foreground line-through`}>
                <ShownText text={before} />
              </p>
            )}
            {before === undefined ? null : <ArrowRight aria-label="vira" className="size-3.5 text-muted-foreground" />}
            <p className={TEXT}>
              <ShownText text={value} />
            </p>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Shown({ title, lines = [], warning }: { title: string; lines?: ActionLine[]; warning?: string | string[] }) {
  return (
    <div className="space-y-2.5">
      <p className={`${TEXT} text-sm font-medium text-foreground`}>
        <ShownText text={title} />
      </p>
      {lines.length > 0 ? <Lines lines={lines} /> : null}
      {[warning ?? []].flat().map((text) => (
        <p key={text} className="text-sm text-foreground">
          {text}
        </p>
      ))}
    </div>
  );
}

type Of<T extends ActionCall['tool']> = Extract<ActionCall, { tool: T }>;

function RoutineChange({ call, askedBy }: { call: Of<'edit_routine'>; askedBy: string | null }) {
  const accountName = useAccountNames();
  const { routineId, ...change } = call.input;
  const { schedule, prompt, enabled } = change;
  const { routine, missing, failed } = useSavedRoutine(routineId);
  const runs = Boolean(schedule) || prompt !== undefined || enabled === true;
  const moves = routine && routine.userEmail !== askedBy && changesWork(routine, { ...routine, ...change });
  // Who becomes the person it runs for reads all that it does, also what stays as it is.
  const lines = changedRoutineLines({ call: call.input, saved: routine, whole: Boolean(moves), accountName });
  const changesIt = schedule !== undefined || prompt !== undefined || change.scope !== undefined;
  const state = routine
    ? []
    : missing
      ? 'Esta rotina não existe mais.'
      : failed
        ? 'A Madison não conseguiu carregar esta rotina: exibindo apenas os novos valores.'
        : 'Carregando o estado atual da rotina…';
  return (
    <Shown
      title={actionTitle(call, routine?.name ?? null)}
      lines={[...(routine ? [] : [{ label: 'Rotina', value: routineId }]), ...lines]}
      warning={[
        state,
        moves ? `Ela executa para ${whoIs(routine.userEmail)} agora. Após esta alteração, executará para ${asker(askedBy)}, que solicitou.` : [],
        // Whose it is now is not known here, so the card says what is true for each routine.
        !routine && !missing && changesIt ? `Após esta alteração, executará para ${asker(askedBy)}, que solicitou.` : [],
        runs && !missing ? RUNS_COST : [],
      ].flat()}
    />
  );
}

function RoutineDelete({ call }: { call: Of<'delete_routine'> }) {
  const { routine } = useSavedRoutine(call.input.routineId);
  return (
    <Shown
      title={actionTitle(call)}
      lines={routine ? [{ label: 'Quando', value: scheduleWords(routine.schedule) }] : []}
      warning="Ela para de executar. Você pode restaurá-la em Excluídas por 30 dias."
    />
  );
}

const useAlert = (alertId: string) =>
  useQuery({ queryKey: [...KEY, alertId], queryFn: () => getJson<AlertFacts>(`/api/alerts/${alertId}`), retry: false });

const useChat = (sessionId: string) =>
  useQuery({
    queryKey: [...KEY, sessionId],
    queryFn: () => getJson<{ session: ChatSession }>(`${CHAT_API}/sessions/${sessionId}?limit=1`),
    retry: false,
  });
const chatName = (data: { session: ChatSession } | undefined): string | null => (data ? (data.session.title ?? 'Nova conversa') : null);

function AlertChange({ call }: { call: Of<'edit_alert'> | Of<'delete_alert'> }) {
  const { alertId } = call.input;
  const alert = useAlert(alertId);
  const note = call.tool === 'edit_alert' ? call.input.note : undefined;
  const reviews = call.tool === 'edit_alert' && call.input.action === 'review';
  return (
    <Shown
      title={actionTitle(call, alert.data?.title ?? null)}
      lines={[...(alert.isError ? [{ label: 'Alerta', value: alertId }] : []), ...(note ? [{ label: 'Nota', value: note }] : [])]}
      warning={
        alert.isError ? 'A Madison não conseguiu carregar este alerta.' : reviews ? 'A revisão usa seu modelo de IA, como uma conversa.' : undefined
      }
    />
  );
}

function ChatDelete({ call }: { call: Of<'delete_chat'> }) {
  const { sessionId } = call.input;
  const chat = useChat(sessionId);
  return (
    <Shown
      title={actionTitle(call, chatName(chat.data))}
      lines={chat.isError ? [{ label: 'Conversa', value: sessionId }] : []}
      warning={chat.isError ? 'A Madison não conseguiu carregar esta conversa.' : 'Você pode restaurá-la em Excluídas por 30 dias.'}
    />
  );
}

/** The person who asked can be another one than the person who allows it. A message with no person counts as one of the chat's owner. */
const asker = (askedBy: string | null): string => (askedBy ? whoIs(askedBy) : 'quem abriu esta conversa');
const runsFor = (askedBy: string | null): ActionLine => ({ label: 'Executa para', value: asker(askedBy) });

function RoutineCreate({ call, askedBy }: { call: Of<'create_routine'>; askedBy: string | null }) {
  const lines = newRoutineLines(call.input, useAccountNames());
  return <Shown title={actionTitle(call)} lines={[runsFor(askedBy), ...lines]} warning={RUNS_COST} />;
}

/** What Madison asks to change with one of her own tools, in words. The Allow under it sends the call's own input, as it came. */
export function ActionRequest({ call, askedBy }: { call: ActionCall; askedBy: string | null }) {
  switch (call.tool) {
    case 'create_routine':
      return <RoutineCreate call={call} askedBy={askedBy} />;
    case 'edit_routine':
      return <RoutineChange call={call} askedBy={askedBy} />;
    case 'delete_routine':
      return <RoutineDelete call={call} />;
    case 'delete_chat':
      return <ChatDelete call={call} />;
    case 'launch_chat':
      return (
        <Shown
          title={actionTitle(call)}
          lines={[
            runsFor(askedBy),
            ...(call.input.permissionMode === 'plan' ? [{ label: 'Modo', value: 'Planejar primeiro' }] : []),
            { label: 'Mensagem', value: call.input.message },
          ]}
          warning="A nova conversa usa seu modelo de IA."
        />
      );
    case 'edit_alert':
    case 'delete_alert':
      return <AlertChange call={call} />;
  }
}

/** The name from Deleted, for what is not in its list any more: a card stays in its chat after what it deleted has gone. */
function RoutineTitle({ call }: { call: Of<'edit_routine'> }) {
  const { routineId } = call.input;
  const { routine, missing } = useSavedRoutine(routineId);
  const deleted = useDeletedRoutineNames(missing);
  return actionTitle(call, routine?.name ?? deleted.get(routineId) ?? null);
}
const AlertTitle = ({ call }: { call: Of<'edit_alert'> | Of<'delete_alert'> }) =>
  actionTitle(call, useAlert(call.input.alertId).data?.title ?? null);
function ChatTitle({ call }: { call: Of<'delete_chat'> }) {
  const { sessionId } = call.input;
  const chat = useChat(sessionId);
  const deleted = useDeletedChatNames(chat.isError);
  return actionTitle(call, chatName(chat.data) ?? deleted.get(sessionId) ?? null);
}

/** The change in one line, with the name of what it is about, for a closed card. */
export function ActionTitle({ call }: { call: ActionCall }) {
  switch (call.tool) {
    case 'edit_routine':
      return <RoutineTitle call={call} />;
    case 'edit_alert':
    case 'delete_alert':
      return <AlertTitle call={call} />;
    case 'delete_chat':
      return <ChatTitle call={call} />;
    default:
      return actionTitle(call);
  }
}
