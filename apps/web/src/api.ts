import { askText, hasDialogHost } from "./dialog";
export const clientId = Math.random().toString(36).slice(2, 10);

function token() {
  return localStorage.getItem("dm-token") ?? "";
}

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as any) };
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  const t = token();
  if (t) headers.Authorization = `Bearer ${t}`;
  const res = await fetch(path, { ...init, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body });
  if (res.status === 401) {
    const t2 = hasDialogHost()
      ? (await askText({ title: "Access token", message: "This DrawMind server requires an access token.", ok: "Connect", fields: [{ name: "token", label: "Token", type: "password" }] }))?.token
      : prompt("This DrawMind server requires an access token:");
    if (t2) {
      localStorage.setItem("dm-token", t2);
      return api(path, init);
    }
  }
  const ct = res.headers.get("content-type") ?? "";
  const data = ct.includes("json") ? await res.json() : await res.text();
  if (!res.ok) throw new Error((data as any)?.error ?? `HTTP ${res.status}`);
  return data as T;
}

export function eventSource(path: string) {
  const t = token();
  return new EventSource(t ? `${path}${path.includes("?") ? "&" : "?"}token=${encodeURIComponent(t)}` : path);
}

export function iconUrl(id: string, color = "#888888", size = 24) {
  const [set, name] = id.split(":");
  return `/api/icons/${set}/${name}.svg?color=${encodeURIComponent(color)}&size=${size}`;
}

export interface ProjectInfo {
  id: string;
  name: string;
  slug: string;
  git_remote: string | null;
  git_branch: string | null;
  git_username: string | null;
  git_author_name: string | null;
  git_author_email: string | null;
  has_token: boolean;
}

export interface DiagramInfo {
  id: string;
  name: string;
  path: string;
  version: number;
  element_count: number;
  updated_at: number;
}
