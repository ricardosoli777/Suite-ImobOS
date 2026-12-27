/* Oferta Ativa — utilidades compartilhadas por painel e atendimento. */
const AVATAR_COLORS = ['#c9a96e', '#4ade80', '#60a5fa', '#f472b6', '#fbbf24', '#a78bfa', '#f87171', '#34d399'];

function escapeHtml(value) {
  const node = document.createElement('span');
  node.textContent = String(value ?? '');
  return node.innerHTML;
}

function avatarInitials(nome) {
  const parts = (nome || '?').trim().split(/\s+/);
  return ((parts[0]?.[0] || '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

function avatarColor(nome) {
  let hash = 0;
  for (const char of (nome || '')) hash = (hash * 31 + char.charCodeAt(0)) % AVATAR_COLORS.length;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function avatarHtml(nome, sizePx = 32) {
  return `<div style="width:${sizePx}px;height:${sizePx}px;border-radius:50%;background:${avatarColor(nome)};display:flex;align-items:center;justify-content:center;color:#000;font-weight:700;font-size:${Math.round(sizePx * .4)}px;flex-shrink:0;">${escapeHtml(avatarInitials(nome))}</div>`;
}

function fmtPhone(phone) {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  if (digits.length === 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return phone || '';
}
