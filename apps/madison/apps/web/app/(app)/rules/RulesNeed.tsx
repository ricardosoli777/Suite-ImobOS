'use client';

import { EmptyState } from '@/components/ui/empty-state';
import { ListChecks } from '@/components/ui/icons';

import { useZernioLogin } from '../settings/cloud-keys-api';
import { useWorkspacePeople } from '../settings/workspace-people';

const NEEDS = {
  key: {
    title: 'Regras precisam da sua API Key da Zernio',
    byOwner: 'Um proprietário do espaço adiciona na configuração inicial.',
    action: 'Abrir configuração inicial',
    href: '/setup',
  },
  connection: {
    title: 'Regras precisam da Zernio',
    byOwner: 'Um proprietário do espaço conecta na configuração inicial.',
    action: 'Abrir configuração inicial',
    href: '/setup',
  },
  account: {
    title: 'Nenhuma conta de anúncio conectada ainda',
    byOwner: 'Um proprietário do espaço conecta uma.',
    action: 'Conectar conta de anúncio',
    href: '/ad-accounts',
  },
} as const;

/**
 * The Rules page of a workspace with no Zernio key or connection, or with no ad account: there is nothing to show yet. The person who sets Madison
 * up gets the one button that goes there; a member of a hosted workspace learns that an owner does it.
 */
export function RulesNeed({ what, cloud }: { what: 'key' | 'account'; cloud: boolean }) {
  const { data: people } = useWorkspacePeople({ enabled: cloud });
  // In the cloud the button shows only once the person is known as an owner: a member never sees it come and go.
  const owner = !cloud || people?.you === 'owner';
  const member = cloud && people !== undefined && people.you !== 'owner';
  // Only a hosted workspace that cannot connect Zernio works with a key.
  const connects = useZernioLogin(cloud) !== undefined;
  const { title, byOwner, action, href } = NEEDS[what === 'key' && (connects || !cloud) ? 'connection' : what];
  return (
    <main className="flex flex-col gap-(--size-page-gutter) text-foreground">
      <EmptyState
        size="section"
        icon={ListChecks}
        title={title}
        message={member ? byOwner : undefined}
        action={owner ? { label: action, href } : undefined}
      />
    </main>
  );
}
