"use client";

import { BookOpen, GitBranch, Inbox, LayoutDashboard, Link2, LogOut, MoreHorizontal, Plug, Settings, Users, Users2, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { ThemePicker } from "@/components/theme-picker";
import { api, clearSession, getCurrentWorkspaceId, getWorkspaces, setCurrentWorkspaceId } from "@/lib/api";

const items = [
  { href: "/", label: "Visão Geral", icon: LayoutDashboard },
  { href: "/triggers", label: "Triggers", icon: Zap },
  { href: "/flows", label: "Fluxos", icon: GitBranch },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/contacts", label: "Contatos", icon: Users },
  { href: "/links", label: "Links rastreados", icon: Link2 },
  { href: "/settings/team", label: "Time", icon: Users2 },
  { href: "/integrations", label: "Integrações", icon: Plug },
  { href: "/settings", label: "Configurações", icon: Settings },
  { href: "/documentation", label: "Documentação", icon: BookOpen },
];

const mobileItems = items.slice(0, 4);
const moreItems = items.slice(4);

export function SidebarNav() {
  const pathname = usePathname();
  const router = useRouter();
  const workspaces = getWorkspaces();
  const currentId = getCurrentWorkspaceId();
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => setMoreOpen(false), [pathname]);

  function handleSwitchWorkspace(id: string) {
    setCurrentWorkspaceId(id);
    router.refresh();
    window.location.href = "/";
  }

  async function handleLogout() {
    try { await api.post("/auth/logout", {}); }
    catch { /* Local logout remains available when the server is unreachable. */ }
    finally { clearSession(); router.push("/login"); }
  }

  return (
    <>
    <aside className="hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-card p-4 md:flex">
      <div className="mb-4 flex items-center gap-2 px-2">
        <img src="/icon.svg" alt="" width={26} height={26} className="rounded-md" />
        <span className="text-sm font-bold tracking-tight whitespace-nowrap">imobOS · Automação</span>
      </div>

      {workspaces.length > 0 && (
        <select
          className="mb-4 rounded-[var(--radius)] border border-border bg-background p-2 text-xs outline-none focus:ring-2 focus:ring-primary"
          value={currentId ?? ""}
          onChange={(e) => handleSwitchWorkspace(e.target.value)}
        >
          {workspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      )}

      <nav className="flex flex-col gap-1">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-[var(--radius)] px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted",
              )}
            >
              <item.icon size={18} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto py-4"><ThemePicker /></div>
      <button
        type="button"
        onClick={handleLogout}
        className="flex items-center gap-3 rounded-[var(--radius)] px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted"
      >
        <LogOut size={18} />
        Sair
      </button>
    </aside>

    <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-border bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur md:hidden">
      {mobileItems.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
              className={cn(
              "flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium",
              active ? "text-primary" : "text-muted-foreground",
            )}
          >
            <item.icon size={19} strokeWidth={active ? 2.5 : 2} />
            <span className="max-w-full truncate">{item.href === "/" ? "Início" : item.label}</span>
          </Link>
        );
      })}
      <button type="button" aria-label="Mais opções" aria-expanded={moreOpen} aria-controls="mobile-more" onClick={() => setMoreOpen(value => !value)} className={cn("flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium", moreOpen || moreItems.some(item => item.href === pathname) ? "text-primary" : "text-muted-foreground")}><MoreHorizontal size={20} /><span>Mais</span></button>
    </nav>
    {moreOpen && <>
      <button type="button" aria-label="Fechar menu" className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setMoreOpen(false)} />
      <section id="mobile-more" aria-label="Mais opções de navegação" className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex max-h-[75dvh] flex-col gap-3 overflow-y-auto rounded-xl border border-border bg-card p-4 shadow-xl md:hidden">
        {workspaces.length > 0 && <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">Workspace<select className="min-w-0 w-full rounded border border-border bg-background p-2 text-sm text-foreground" value={currentId ?? ""} onChange={event => handleSwitchWorkspace(event.target.value)}>{workspaces.map(workspace => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>}
        <div className="grid grid-cols-2 gap-2">{moreItems.map(item => <Link key={item.href} href={item.href} onClick={() => setMoreOpen(false)} className={cn("flex min-w-0 items-center gap-2 rounded-lg px-2 py-3 text-sm", pathname === item.href ? "bg-primary/10 text-primary" : "hover:bg-muted")}><item.icon size={18} className="shrink-0" /><span className="break-words">{item.label}</span></Link>)}</div>
        <ThemePicker />
        <button type="button" onClick={handleLogout} className="flex items-center gap-2 rounded px-2 py-2 text-sm text-muted-foreground"><LogOut size={18} />Sair</button>
      </section>
    </>}
    </>
  );
}
