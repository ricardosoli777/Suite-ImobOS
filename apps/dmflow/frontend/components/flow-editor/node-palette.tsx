"use client";

import {
  Clock,
  GitBranch,
  Image as ImageIcon,
  MessageSquare,
  MousePointerClick,
  Music,
  Send,
  StopCircle,
  Tag,
  Video,
  Webhook,
} from "lucide-react";
import type { FlowNodeType } from "@/stores/flow-editor.store";

const paletteItems: { type: FlowNodeType; label: string; icon: typeof MessageSquare }[] = [
  { type: "message", label: "Mensagem", icon: MessageSquare },
  { type: "buttons", label: "Botões", icon: MousePointerClick },
  { type: "image", label: "Imagem", icon: ImageIcon },
  { type: "audio", label: "Áudio", icon: Music },
  { type: "video", label: "Vídeo", icon: Video },
  { type: "delay", label: "Aguardar", icon: Clock },
  { type: "condition", label: "Condição", icon: GitBranch },
  { type: "router", label: "Roteador", icon: GitBranch },
  { type: "capture", label: "Capturar", icon: Send },
  { type: "tag", label: "Tag", icon: Tag },
  { type: "webhook", label: "Webhook", icon: Webhook },
  { type: "end", label: "Fim", icon: StopCircle },
];

// RF10 — arrasta um item daqui pro canvas (drag and drop nativo do HTML5,
// capturado pelo onDrop do FlowCanvas).
export function NodePalette() {
  return (
    <div className="flex w-full shrink-0 flex-col gap-2 border-b border-border bg-card p-2 md:w-48 md:border-b-0 md:border-r md:p-4">
      <p className="hidden px-1 text-xs font-medium uppercase text-muted-foreground md:block">Blocos</p>
      <p className="px-1 text-xs font-medium text-muted-foreground md:hidden">Toque para adicionar um bloco</p>
      <div className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-x-visible md:pb-0">
      {paletteItems.map((item) => (
        <div
          key={item.type}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData("application/dmflow-node-type", item.type);
            e.dataTransfer.effectAllowed = "move";
          }}
          onClick={() => window.dispatchEvent(new CustomEvent("dmflow:add-node", { detail: item.type }))}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); window.dispatchEvent(new CustomEvent("dmflow:add-node", { detail: item.type })); } }}
          className="flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-[var(--radius)] border border-border bg-background px-3 py-2 text-xs active:cursor-grabbing md:cursor-grab md:text-sm"
        >
          <item.icon size={16} className="text-primary" />
          {item.label}
        </div>
      ))}
      </div>
    </div>
  );
}
