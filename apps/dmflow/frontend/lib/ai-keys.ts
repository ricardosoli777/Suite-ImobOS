import type { AIProvider } from "@dmflow/flow-core";
import { getCurrentWorkspaceId } from "./api";

export function aiKeyScope(): string {
  const token = localStorage.getItem("dmflow_token");
  if (!token) throw new Error("Entre no painel para configurar a IA.");
  let userId: string;
  try { userId = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub; }
  catch { throw new Error("Sessão inválida. Entre novamente."); }
  const workspace = getCurrentWorkspaceId();
  if (!userId || !workspace) throw new Error("Selecione um workspace.");
  return `${userId}:${workspace}`;
}
async function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("dmflow-private-settings", 1);
    request.onupgradeneeded = () => { request.result.createObjectStore("ai-keys"); };
    request.onerror = () => reject(new Error("O navegador não permitiu abrir o armazenamento de chaves."));
    request.onblocked = () => reject(new Error("Feche outras abas antigas do painel e tente novamente."));
    request.onsuccess = () => resolve(request.result);
  });
}
export async function readAIKey(provider: AIProvider): Promise<string> {
  return readScopedKey(aiKeyScope(), provider);
}
async function readScopedKey(scope: string, provider: AIProvider): Promise<string> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("ai-keys", "readonly"); const request = tx.objectStore("ai-keys").get(`${scope}:${provider}`);
    let value = "";
    request.onsuccess = () => { value = typeof request.result === "string" ? request.result : ""; };
    request.onerror = () => reject(new Error("Não foi possível ler a chave local."));
    tx.oncomplete = () => { db.close(); resolve(value); }; tx.onabort = () => { db.close(); reject(new Error("Leitura interrompida.")); };
  });
}
export async function saveAIKey(provider: AIProvider, key: string): Promise<void> {
  const scope = aiKeyScope(), db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("ai-keys", "readwrite"); const store = tx.objectStore("ai-keys");
    if (key.trim()) store.put(key.trim(), `${scope}:${provider}`); else store.delete(`${scope}:${provider}`);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onabort = tx.onerror = () => { db.close(); reject(new Error("Não foi possível salvar a chave neste navegador.")); };
  });
  if (await readScopedKey(scope, provider) !== key.trim()) throw new Error("Não foi possível confirmar a gravação da chave. Tente salvar novamente.");
}
