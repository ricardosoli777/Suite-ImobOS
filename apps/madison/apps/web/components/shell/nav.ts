// As áreas do Madison no imobOS, cada uma em sua própria página, além de Regras.
// Os ícones são escolhidos em AppShell (por href), mantendo esta lista livre de React e testável em Node.
export const APP_NAV = [
  { href: '/', label: 'Monitoramento' },
  { href: '/chat', label: 'Chat' },
  { href: '/rules', label: 'Regras' },
  { href: '/brain', label: 'Cérebro' },
] as const;

/** As contas de anúncio monitoradas pelo Madison. */
export const ACCOUNTS_NAV = { href: '/ad-accounts', label: 'Contas de anúncio' } as const;

/** Configurações no menu da conta (UserMenu), fora da navegação principal. */
export const SETTINGS_NAV = { href: '/settings', label: 'Configurações' } as const;

/** Passos iniciais de configuração: aparecem primeiro na barra até concluir, depois apenas via Configurações. */
export const SETUP_NAV = { href: '/setup', label: 'Configuração inicial' } as const;

/** Exportação e exclusão de dados de workspace hospedado. */
export const YOUR_DATA_NAV = { href: '/setup/your-data', label: 'Seus dados' } as const;

export type AppNavLabel = (typeof APP_NAV)[number]['label'] | (typeof ACCOUNTS_NAV)['label'] | (typeof SETUP_NAV)['label'];
export type AppNavHref = (typeof APP_NAV)[number]['href'] | (typeof ACCOUNTS_NAV)['href'] | (typeof SETUP_NAV)['href'];

export function isNavActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export interface Crumb {
  name: string;
  href?: string;
}

/**
 * Trilha exibida na barra superior (breadcrumb). Um relatório fica abaixo de Chat.
 */
export function appTrail(pathname: string): Crumb[] {
  if (pathname.startsWith('/reports/')) return [{ name: 'Chat', href: '/chat' }, { name: 'Relatório' }];
  const section = [...APP_NAV, ACCOUNTS_NAV, SETTINGS_NAV, SETUP_NAV].find(({ href }) => isNavActive(pathname, href));
  return [{ name: section?.label ?? 'imobOS · Anúncios' }];
}
