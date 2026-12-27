"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ContactSearch } from "@/components/contact-search";
import { ContactFilters } from "@/components/contact-filters";

type Contact = { id: string; name: string | null; username: string | null; igsid: string; tags: string[]; automationPaused: boolean };

type ThreadMessage = {
  id: string;
  direction: "inbound" | "outbound" | "blocked";
  content: string;
  status: "ok" | "skipped" | "failed" | "rate_limited" | "follow_gate_pending";
  reason: string | null;
  createdAt: string;
};

type ContactDetail = Contact & { messages: ThreadMessage[]; attributes: Record<string, unknown> };

// RF11 — inbox com contatos + conversa completa (thread) e intervenção
// manual de verdade: o envio passa pela fila (worker/src/index.ts) e chama a
// Instagram Messaging API, não só grava no banco.
export default function InboxPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState("");
  const [messagePage, setMessagePage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");

  const { data: contacts } = useQuery({
    queryKey: ["contacts", "list", page, search, filters],
    queryFn: () => api.get<Contact[]>(`/contacts?page=${page}&limit=50&search=${encodeURIComponent(search)}&${filters}`),
  });

  const { data: selected } = useQuery({
    queryKey: ["contacts", selectedId],
    queryFn: () => api.get<ContactDetail>(`/contacts/${selectedId}`),
    enabled: Boolean(selectedId),
    refetchInterval: selectedId ? 5000 : false,
  });

  const updateContact = useMutation({
    mutationFn: ({ id, ...patch }: { id: string; name?: string | null }) => api.patch(`/contacts/${id}`, patch),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
    onError: (err: unknown) => setActionError(err instanceof Error ? err.message : "Não foi possível salvar."),
  });
  const { data: history } = useQuery({ queryKey: ["contacts", selectedId, "history", messagePage], queryFn: () => api.get<ThreadMessage[]>(`/contacts/${selectedId}/messages?page=${messagePage}`), enabled: Boolean(selectedId), refetchInterval: selectedId ? 5000 : false });
  const threadMessages = history ?? selected?.messages ?? [];

  const deleteContact = useMutation({
    mutationFn: (id: string) => api.delete(`/contacts/${id}`),
    onSuccess: (_data, id) => {
      setActionError(null);
      if (selectedId === id) setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
    onError: (err: unknown) => setActionError(err instanceof Error ? err.message : "Não foi possível excluir."),
  });

  const sendMessage = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      api.post(`/contacts/${id}/messages`, { content }),
    onSuccess: () => {
      setActionError(null);
      setDraftText("");
      queryClient.invalidateQueries({ queryKey: ["contacts", selectedId] });
    },
    onError: (err: unknown) => setActionError(err instanceof Error ? err.message : "Não foi possível enviar."),
  });

  const controlAutomation = useMutation({
    mutationFn: ({ id, paused }: { id: string; paused: boolean }) => api.post(`/contacts/${id}/automation`, { paused }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["contacts"] }),
    onError: (err: unknown) => setActionError(err instanceof Error ? err.message : "Não foi possível alterar o atendimento."),
  });

  function startEditing(c: Contact) {
    setEditingId(c.id);
    setNameDraft(c.name ?? "");
  }

  function saveEditing(id: string) {
    updateContact.mutate({ id, name: nameDraft.trim() || null });
    setEditingId(null);
  }

  function handleDelete(c: Contact) {
    if (!window.confirm(`Excluir a conversa com ${c.name ?? c.igsid}? Isso apaga o histórico de mensagens.`)) return;
    deleteContact.mutate(c.id);
  }

  function handleSend() {
    if (!selectedId || !draftText.trim()) return;
    sendMessage.mutate({ id: selectedId, content: draftText.trim() });
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Inbox</h1>
      <ContactFilters onChange={(query) => { setFilters(query); setPage(1); }} />
      <ContactSearch search={search} page={page} hasNext={(contacts?.length ?? 0) >= 50} onSearch={value => { setSearch(value); setPage(1); }} onPage={setPage} />
      {actionError && <p className="text-sm text-danger">{actionError}</p>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card className="divide-y divide-border">
          {(contacts ?? []).map((c) => (
            <div
              key={c.id}
              onClick={() => { setSelectedId(c.id); setMessagePage(1); }}
              className={`flex cursor-pointer items-center justify-between gap-4 p-4 hover:bg-muted/50 ${
                selectedId === c.id ? "bg-muted/50" : ""
              }`}
            >
              {editingId === c.id ? (
                <input
                  autoFocus
                  className="min-w-0 w-full max-w-48 rounded-[var(--radius)] border border-border bg-background p-1.5 text-sm outline-none focus:ring-2 focus:ring-primary"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={() => saveEditing(c.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveEditing(c.id);
                    if (e.key === "Escape") setEditingId(null);
                  }}
                />
              ) : (
                <span className="min-w-0 flex-1 break-words font-medium">{c.name ?? c.username ?? c.igsid}</span>
              )}
              <div className="flex shrink-0 items-center gap-2">
                <span className="hidden text-xs text-muted-foreground sm:inline">{c.igsid}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startEditing(c);
                  }}
                  className="rounded px-2 py-1 text-xs font-medium text-primary hover:bg-muted"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(c);
                  }}
                  disabled={deleteContact.isPending}
                  className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-danger"
                  title="Excluir conversa/contato"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
          {!contacts?.length && <p className="p-8 text-center text-muted-foreground">Nenhuma conversa ainda.</p>}
        </Card>

        <Card className="flex flex-col">
          {!selectedId || !selected ? (
            <p className="p-8 text-center text-muted-foreground">Selecione uma conversa pra ver o histórico.</p>
          ) : (
            <>
              <div className="border-b border-border p-4">
                <p className="font-medium">{selected.name ?? selected.username ?? selected.igsid}</p>
                <p className="text-xs text-muted-foreground">{selected.igsid}</p>
                <Button size="sm" disabled={controlAutomation.isPending} onClick={() => controlAutomation.mutate({ id: selected.id, paused: !selected.automationPaused })}>
                  {selected.automationPaused ? "Devolver à automação" : "Assumir conversa"}
                </Button>
                {selected.automationPaused && <p className="mt-2 text-xs text-muted-foreground">Atendimento humano: automação pausada para este contato.</p>}
                <details className="mt-3 text-xs"><summary>Campos capturados</summary><dl>{Object.entries(selected.attributes ?? {}).map(([key, value]) => <div key={key}><dt className="font-medium">{key}</dt><dd className="[overflow-wrap:anywhere]">{typeof value === "object" ? JSON.stringify(value) : String(value ?? "")}</dd></div>)}</dl></details>
                <div className="mt-3 flex flex-wrap gap-3 text-xs"><button disabled={threadMessages.length < 50} onClick={() => setMessagePage(messagePage + 1)}>Mais antigas</button><span>Página {messagePage}</span><button disabled={messagePage === 1} onClick={() => setMessagePage(messagePage - 1)}>Mais recentes</button></div>
              </div>
              <div className="flex max-h-[420px] min-h-[240px] flex-col gap-2 overflow-y-auto p-4">
                {threadMessages.length === 0 && (
                  <p className="text-center text-sm text-muted-foreground">Sem mensagens ainda.</p>
                )}
                {threadMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`min-w-0 max-w-[85%] rounded-[var(--radius)] px-3 py-2 text-sm ${
                      m.direction === "inbound"
                        ? "self-start bg-muted"
                        : "self-end bg-primary text-primary-foreground"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                    {m.status !== "ok" && (
                      <Badge variant={m.status === "failed" ? "erro" : "pausado"} className="mt-1">
                        {m.status === "failed" ? `Falhou: ${m.reason ?? "erro"}` : m.reason ?? m.status}
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2 border-t border-border p-4">
                <input
                  className="min-w-0 flex-1 rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
                  placeholder="Escreva uma mensagem…"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSend();
                  }}
                />
                <Button
                  size="sm"
                  onClick={handleSend}
                  disabled={sendMessage.isPending || !draftText.trim()}
                  title="Enviar (a mensagem sai como DM real do Instagram)"
                >
                  <Send size={14} />
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
