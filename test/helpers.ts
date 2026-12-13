import { SELF } from "cloudflare:test";

export const BASE = "https://alpino.test";

export async function api(
  path: string,
  init: { method?: string; body?: unknown; cookie?: string; headers?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = { ...init.headers };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.cookie) headers.cookie = init.cookie;
  const res = await SELF.fetch(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  return res;
}

/** Wandelt Set-Cookie-Header in einen Cookie-Header für Folgeanfragen um. */
export function cookieFrom(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

export async function familyLogin(password = "test-familie"): Promise<string> {
  const res = await api("/api/auth/family", { method: "POST", body: { password } });
  if (res.status !== 200) throw new Error(`Login fehlgeschlagen: ${res.status}`);
  return cookieFrom(res);
}

export async function createMember(cookie: string, name: string, color = "#2563eb") {
  const res = await api("/api/members", { method: "POST", body: { name, color }, cookie });
  return (await res.json()) as { id: number; name: string };
}
