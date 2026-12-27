"use client";
import { Button } from "@/components/ui/button";

export function ContactSearch({ search, page, hasNext, onSearch, onPage }: { search: string; page: number; hasNext: boolean; onSearch: (value: string) => void; onPage: (page: number) => void }) {
  return <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
    <input aria-label="Buscar contatos" placeholder="Buscar nome ou username" value={search} onChange={event => onSearch(event.target.value)} className="min-w-0 w-full rounded border border-border bg-background p-2 text-sm sm:w-72" />
    <nav aria-label="Paginação de contatos" className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
      <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => onPage(page - 1)}>Anterior</Button>
      <span className="whitespace-nowrap px-1">Página {page}</span>
      <Button size="sm" variant="secondary" disabled={!hasNext} onClick={() => onPage(page + 1)}>Próxima</Button>
    </nav>
  </div>;
}
