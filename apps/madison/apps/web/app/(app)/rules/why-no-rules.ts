import type { UserRulesPage } from '@madison/core/madison/user-rules/contract';
import { MADISON_PLATFORM_LABELS } from '../platform';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * Why the list of people's rules is empty: Madison's own checks are not in it, and rules on another connection of the same ad account
 * are not read. Null when there is nothing more to say.
 */
export function whyNoRules({ own, elsewhere }: Pick<UserRulesPage, 'own' | 'elsewhere'>): string | null {
  const parts = [
    ...(own.length
      ? [
          `A Madison tem ${plural(own.length, 'verificação própria', 'verificações próprias')} nas suas contas de anúncio. ${own.length === 1 ? 'Ela fica' : 'Elas ficam'} em Verificações da Madison, não aqui.`,
        ]
      : []),
    ...elsewhere.map(
      ({ count, platform, customerId }) =>
        `${plural(count, 'regra', 'regras')} em outra conexão da conta ${MADISON_PLATFORM_LABELS[platform]} ${customerId} não ${count === 1 ? 'é exibida' : 'são exibidas'}: a Madison lê as contas apenas pela própria conexão.`,
    ),
  ];
  return parts.length ? parts.join(' ') : null;
}
