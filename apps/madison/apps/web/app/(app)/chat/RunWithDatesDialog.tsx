'use client';

import { FormView } from '@/components/ui/form-view';
import type { ChatRoutine, ChatRoutineDates } from '@madison/core/madison';
import { browserTimeZone } from './chat-api';
import { saveOrExplain } from './routine-errors';
import { datesLabel, RoutineDatesPicker } from './RoutineFields';

interface RunForm {
  dates: ChatRoutineDates;
}

/** Runs the routine once, now, over another period; the routine keeps its own dates and schedule. Closes only once the run has started. */
export function RunWithDatesDialog({
  routine,
  onRun,
  onClose,
}: {
  routine: ChatRoutine;
  onRun: (dates: ChatRoutineDates) => Promise<unknown>;
  onClose: () => void;
}) {
  const timeZone = routine.schedule?.timeZone ?? browserTimeZone();
  return (
    <FormView<RunForm>
      as="sheet"
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={`Executar ${routine.name} uma vez para outro período`}
      description={`Normalmente cobre: ${datesLabel({ dates: routine.scope?.dates ?? null, timeZone, noneLabel: 'conforme a instrução' })}.`}
      initialValues={{ dates: routine.scope?.dates ?? { preset: 'last_7_days' } }}
      fields={[
        {
          type: 'custom',
          name: 'dates',
          label: 'Período desta execução',
          render: ({ id, values, setValue, error }) => (
            <RoutineDatesPicker
              id={id}
              value={values.dates}
              timeZone={timeZone}
              invalid={!!error}
              onChange={(dates) => {
                if (dates) setValue('dates', dates);
              }}
            />
          ),
        },
      ]}
      onSubmit={(values) =>
        saveOrExplain({
          save: () => onRun(values.dates),
          values,
          gone: 'Esta rotina foi excluída. Restaure-a em Rotinas excluídas para executá-la.',
        })
      }
      submitLabel="Executar agora"
    />
  );
}
