export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export type WorkspaceMembership = { id: string; name: string; role: "OWNER" | "ADMIN" | "MEMBER" };

// RF16 — toda chamada (exceto /auth/*) manda o workspace atual em
// X-Workspace-Id; o backend confere que o usuário é membro dele (ver
// backend/src/lib/auth.ts).
export function getCurrentWorkspaceId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("dmflow_workspace_id");
}

export function getWorkspaces(): WorkspaceMembership[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem("dmflow_workspaces") ?? "[]");
  } catch {
    return [];
  }
}

export function setSession(token: string, workspaces: WorkspaceMembership[], workspaceId?: string): void {
  localStorage.setItem("dmflow_token", token);
  localStorage.setItem("dmflow_workspaces", JSON.stringify(workspaces));
  const current = workspaceId ?? workspaces[0]?.id;
  if (current) localStorage.setItem("dmflow_workspace_id", current);
}

export function setCurrentWorkspaceId(id: string): void {
  localStorage.setItem("dmflow_workspace_id", id);
}

export function clearSession(): void {
  localStorage.removeItem("dmflow_token");
  localStorage.removeItem("dmflow_workspaces");
  localStorage.removeItem("dmflow_workspace_id");
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("dmflow_token") : null;
  const workspaceId = getCurrentWorkspaceId();

  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(workspaceId ? { "X-Workspace-Id": workspaceId } : {}),
      ...init?.headers,
    },
  });

  if (res.status === 401 && typeof window !== "undefined") {
    clearSession();
    window.location.href = "/login";
  }

  if (!res.ok) {
    const body = await res.text();
    let message = `Não foi possível concluir a solicitação (HTTP ${res.status})`;
    try {
      const data = JSON.parse(body) as { error?: string; detail?: string };
      if (typeof data.error === "string") message = data.error;
      if (typeof data.detail === "string") message += `: ${data.detail}`;
    } catch { /* Não apresentar HTML de proxy ou conteúdo bruto ao usuário. */ }
    throw new Error(message);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  upload: <T>(path: string, file: File, onProgress?: (percent: number) => void, signal?: AbortSignal): Promise<T> => new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest(); xhr.open("POST", `${API_URL}${path}`);
    const token = localStorage.getItem("dmflow_token"), workspaceId = getCurrentWorkspaceId();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    if (workspaceId) xhr.setRequestHeader("X-Workspace-Id", workspaceId);
    xhr.timeout = 120_000;
    const cancel = () => xhr.abort();
    if (signal?.aborted) { reject(new Error("Upload cancelado")); return; }
    signal?.addEventListener("abort", cancel, { once: true });
    const clear = () => signal?.removeEventListener("abort", cancel);
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress?.(Math.round(event.loaded / event.total * 100)); };
    xhr.onerror = () => { clear(); reject(new Error("Não foi possível enviar o arquivo")); };
    xhr.ontimeout = () => { clear(); reject(new Error("O upload excedeu o tempo limite")); };
    xhr.onabort = () => { clear(); reject(new Error("Upload cancelado")); };
    xhr.onload = () => { clear(); try { const body = JSON.parse(xhr.responseText); if (xhr.status >= 200 && xhr.status < 300) resolve(body); else reject(new Error(body.error ?? "Falha no upload")); } catch { reject(new Error("Resposta inválida ao enviar arquivo")); } };
    const body = new FormData(); body.append("file", file); xhr.send(body);
  }),
  blob: async (path: string, signal?: AbortSignal) => {
    const token = localStorage.getItem("dmflow_token"), workspaceId = getCurrentWorkspaceId();
    const response = await fetch(`${API_URL}${path}`, { signal, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(workspaceId ? { "X-Workspace-Id": workspaceId } : {}) } });
    if (!response.ok) throw new Error("Não foi possível abrir a prévia"); return response.blob();
  },
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown, headers?: Record<string, string>) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body), headers }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
