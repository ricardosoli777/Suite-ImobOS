"use client";
import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { describeAction } from '@/lib/action-help';

type Hint = { text: string; left: number; top: number; width: number; above: boolean };
export function UsageGuide() {
  const id = useId();
  const [hint, setHint] = useState<Hint | null>(null);
  useEffect(() => {
    let active: HTMLElement | null = null;
    let originalTitle: string | null = null;
    function hide() {
      if (active) {
        const described = (active.getAttribute('aria-describedby') ?? '').split(' ').filter(value => value && value !== id).join(' ');
        if (described) active.setAttribute('aria-describedby', described); else active.removeAttribute('aria-describedby');
        if (originalTitle && !active.hasAttribute('title')) active.setAttribute('title', originalTitle);
      }
      active = null; originalTitle = null; setHint(null);
    }
    function show(target: EventTarget | null) {
      const element = target instanceof Element ? target.closest<HTMLElement>('button, [role="button"], a[data-help]') : null;
      if (!element || element === active) return;
      hide();
      const label = element.getAttribute('aria-label') || element.getAttribute('title') || element.textContent || '';
      const text = element.dataset.help || describeAction(label) || describeAction(element.textContent || '');
      if (!text) return;
      const rect = element.getBoundingClientRect(), width = Math.min(288, window.innerWidth - 16);
      active = element; originalTitle = element.getAttribute('title');
      if (originalTitle) element.removeAttribute('title');
      element.setAttribute('aria-describedby', [element.getAttribute('aria-describedby'), id].filter(Boolean).join(' '));
      const above = rect.top > 115;
      setHint({ text, width, left: Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8)), top: above ? rect.top - 8 : rect.bottom + 8, above });
    }
    const over = (event: Event) => show(event.target);
    const out = (event: Event) => { const related = (event as PointerEvent).relatedTarget; if (active && (!(related instanceof Node) || !active.contains(related))) hide(); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') hide(); };
    document.addEventListener('pointerover', over); document.addEventListener('pointerout', out);
    document.addEventListener('focusin', over); document.addEventListener('focusout', out);
    document.addEventListener('pointerdown', hide); document.addEventListener('click', hide); document.addEventListener('keydown', key);
    window.addEventListener('scroll', hide, true); window.addEventListener('resize', hide);
    return () => {
      hide(); document.removeEventListener('pointerover', over); document.removeEventListener('pointerout', out);
      document.removeEventListener('focusin', over); document.removeEventListener('focusout', out);
      document.removeEventListener('pointerdown', hide); document.removeEventListener('click', hide); document.removeEventListener('keydown', key);
      window.removeEventListener('scroll', hide, true); window.removeEventListener('resize', hide);
    };
  }, [id]);
  if (!hint) return null;
  return createPortal(<div id={id} role="tooltip" className="pointer-events-none fixed z-[100] rounded-lg border border-border bg-card px-3 py-2 text-xs leading-relaxed text-card-foreground shadow-xl [overflow-wrap:anywhere]" style={{ left: hint.left, top: hint.top, width: hint.width, transform: hint.above ? 'translateY(-100%)' : undefined }}>{hint.text}</div>, document.body);
}
