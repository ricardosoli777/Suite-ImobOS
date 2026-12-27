"use client";
import { useEffect, useRef, useState, type ReactNode, type PointerEvent, type KeyboardEvent } from "react";
import { CheckCircle2, ClipboardCheck, GripVertical, Maximize2, Minimize2 } from "lucide-react";

type Position = { x: number; y: number };
export function FlowReviewPanel({ approved, children }: { approved: boolean; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [position, setPosition] = useState<Position | null>(null);
  const panel = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; y: number; origin: Position } | null>(null);
  const moved = useRef(false);
  const title = approved ? "Fluxo aprovado" : "Revisar fluxo";
  function bounded(next: Position): Position {
    const element = panel.current, parent = element?.parentElement;
    if (!element || !parent) return next;
    return { x: Math.max(0, Math.min(next.x, parent.clientWidth - element.offsetWidth)), y: Math.max(0, Math.min(next.y, parent.clientHeight - element.offsetHeight)) };
  }
  function origin(): Position {
    const element = panel.current!, parent = element.parentElement!;
    const rect = element.getBoundingClientRect(), bounds = parent.getBoundingClientRect();
    return { x: rect.left - bounds.left, y: rect.top - bounds.top };
  }
  useEffect(() => {
    const element = panel.current, parent = element?.parentElement;
    const clamp = () => setPosition(current => current ? bounded(current) : current);
    clamp();
    if (!parent || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(clamp); observer.observe(parent); if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [collapsed]);
  function start(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    event.stopPropagation(); moved.current = false;
    drag.current = { x: event.clientX, y: event.clientY, origin: origin() };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLElement>) {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x, dy = event.clientY - drag.current.y;
    if (!moved.current && Math.hypot(dx, dy) < 4) return;
    moved.current = true;
    setPosition(bounded({ x: drag.current.origin.x + dx, y: drag.current.origin.y + dy }));
  }
  function end() { drag.current = null; }
  function keyboard(event: KeyboardEvent<HTMLElement>) {
    const offset = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[event.key];
    if (!offset) return;
    event.preventDefault(); const current = position ?? origin();
    setPosition(bounded({ x: current.x + offset[0], y: current.y + offset[1] }));
  }
  const dragging = { onPointerDown: start, onPointerMove: move, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end, onKeyDown: keyboard };
  return <section ref={panel} aria-label="Revisão e aprovação do fluxo" style={position ? { left: position.x, top: position.y, right: "auto" } : undefined} className={`absolute right-3 top-3 z-20 flex max-h-[calc(100%_-_1.5rem)] max-w-[calc(100%_-_1.5rem)] flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-lg ${collapsed ? "h-12 w-12" : "h-60 w-60"}`}>
    {collapsed ? <button type="button" {...dragging} aria-label="Expandir revisão do fluxo" aria-expanded={false} title={`${title} · Clique para expandir ou arraste para mover`} onClick={() => { if (!moved.current) setCollapsed(false); moved.current = false; }} className="relative flex h-full w-full touch-none cursor-move items-center justify-center rounded-xl text-primary hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">{approved ? <CheckCircle2 size={22} /> : <ClipboardCheck size={22} />}<Maximize2 size={10} className="absolute bottom-1 right-1" /></button> : <>
      <div className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-2"><button type="button" {...dragging} aria-label="Mover painel de revisão" title="Arraste para mover · Use as setas no teclado" className="flex min-w-0 flex-1 touch-none cursor-move items-center gap-1 rounded py-2 text-left text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><GripVertical size={14} className="shrink-0 text-muted-foreground" />{approved ? <CheckCircle2 size={14} className="shrink-0 text-success" /> : <ClipboardCheck size={14} className="shrink-0 text-primary" />}{title}</button><button type="button" aria-label="Recolher revisão do fluxo" aria-expanded={true} title="Recolher painel" onClick={() => setCollapsed(true)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Minimize2 size={16} /></button></div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3 text-xs [overflow-wrap:anywhere]">{children}</div>
    </>}
  </section>;
}
