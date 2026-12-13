// Login-Logik: Passwortvergleich, signierte Cookies, Brute-Force-Schutz.
import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppEnv } from "./app";

export const FAMILY_COOKIE = "fh_family";
export const pollCookieName = (slug: string) => `fh_poll_${slug}`;

const FAMILY_SESSION_DAYS = 180;
const GUEST_SESSION_DAYS = 120;

const RATE_WINDOW_SECONDS = 15 * 60;
const RATE_MAX_FAILURES = 10;

const encoder = new TextEncoder();

function base64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (const b of arr) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(s: string): string {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return base64url(await crypto.subtle.sign("HMAC", key, encoder.encode(data)));
}

/** Zeitkonstanter Vergleich zweier Zeichenketten (über ihre SHA-256-Werte). */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  return crypto.subtle.timingSafeEqual(ha, hb);
}

function requireSecret(env: Env): string {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 16) {
    throw new Error("SESSION_SECRET fehlt oder ist zu kurz (mind. 16 Zeichen).");
  }
  return env.SESSION_SECRET;
}

// Der Fingerabdruck steckt im Cookie. Ändert sich das Passwort, passt er nicht mehr → alle sind abgemeldet.
export async function familyFingerprint(env: Env): Promise<string> {
  return (await hmac(requireSecret(env), `family:${env.FAMILY_PASSWORD}`)).slice(0, 22);
}

export async function pollFingerprint(
  env: Env,
  poll: { id: number; password: string; password_version: number },
): Promise<string> {
  return (await hmac(requireSecret(env), `poll:${poll.id}:${poll.password_version}:${poll.password}`)).slice(0, 22);
}

interface TokenPayload {
  r: "family" | "guest";
  p?: number;
  v: string;
  exp: number;
}

export async function signToken(env: Env, payload: TokenPayload): Promise<string> {
  const body = base64url(encoder.encode(JSON.stringify(payload)));
  return `${body}.${await hmac(requireSecret(env), body)}`;
}

export async function verifyToken(env: Env, token: string | undefined): Promise<TokenPayload | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  if (!(await safeEqual(sig, await hmac(requireSecret(env), body)))) return null;
  try {
    const payload = JSON.parse(fromBase64url(body)) as TokenPayload;
    if (typeof payload.exp !== "number" || payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

function cookieOptions(days: number) {
  return {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "Lax" as const,
    maxAge: days * 86400,
  };
}

export async function issueFamilyCookie(c: Context<AppEnv>) {
  const token = await signToken(c.env, {
    r: "family",
    v: await familyFingerprint(c.env),
    exp: Math.floor(Date.now() / 1000) + FAMILY_SESSION_DAYS * 86400,
  });
  setCookie(c, FAMILY_COOKIE, token, cookieOptions(FAMILY_SESSION_DAYS));
}

export async function issuePollCookie(
  c: Context<AppEnv>,
  poll: { id: number; slug: string; password: string; password_version: number },
) {
  const token = await signToken(c.env, {
    r: "guest",
    p: poll.id,
    v: await pollFingerprint(c.env, poll),
    exp: Math.floor(Date.now() / 1000) + GUEST_SESSION_DAYS * 86400,
  });
  setCookie(c, pollCookieName(poll.slug), token, cookieOptions(GUEST_SESSION_DAYS));
}

export function clearFamilyCookie(c: Context<AppEnv>) {
  deleteCookie(c, FAMILY_COOKIE, { path: "/", secure: true });
}

export async function isFamily(c: Context<AppEnv>): Promise<boolean> {
  if (!c.env.FAMILY_PASSWORD) return false;
  const payload = await verifyToken(c.env, getCookie(c, FAMILY_COOKIE));
  return payload?.r === "family" && payload.v === (await familyFingerprint(c.env));
}

export async function hasPollAccess(
  c: Context<AppEnv>,
  poll: { id: number; slug: string; password: string; password_version: number },
): Promise<boolean> {
  const payload = await verifyToken(c.env, getCookie(c, pollCookieName(poll.slug)));
  return payload?.r === "guest" && payload.p === poll.id && payload.v === (await pollFingerprint(c.env, poll));
}

export const requireFamily: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!(await isFamily(c))) return c.json({ error: "Bitte zuerst anmelden." }, 401);
  await next();
};

// ---------- Brute-Force-Schutz ----------

async function attemptKey(c: Context<AppEnv>, scope: string): Promise<string> {
  const ip = c.req.header("CF-Connecting-IP") ?? "unbekannt";
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(`${scope}|${ip}`));
  return base64url(digest).slice(0, 32);
}

export async function isRateLimited(c: Context<AppEnv>, scope: string): Promise<boolean> {
  const key = await attemptKey(c, scope);
  const row = await c.env.DB.prepare("SELECT window_start, count FROM login_attempts WHERE key = ?")
    .bind(key)
    .first<{ window_start: number; count: number }>();
  const now = Math.floor(Date.now() / 1000);
  return !!row && row.window_start > now - RATE_WINDOW_SECONDS && row.count >= RATE_MAX_FAILURES;
}

export async function recordFailedLogin(c: Context<AppEnv>, scope: string): Promise<void> {
  const key = await attemptKey(c, scope);
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - RATE_WINDOW_SECONDS;
  await c.env.DB.prepare(
    `INSERT INTO login_attempts (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN window_start <= ?3 THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start <= ?3 THEN ?2 ELSE window_start END`,
  )
    .bind(key, now, windowStart)
    .run();
}

export async function clearFailedLogins(c: Context<AppEnv>, scope: string): Promise<void> {
  await c.env.DB.prepare("DELETE FROM login_attempts WHERE key = ?")
    .bind(await attemptKey(c, scope))
    .run();
}

export async function cleanupLoginAttempts(env: Env): Promise<void> {
  const cutoff = Math.floor(Date.now() / 1000) - RATE_WINDOW_SECONDS;
  await env.DB.prepare("DELETE FROM login_attempts WHERE window_start <= ?").bind(cutoff).run();
}

// ---------- Zufallswerte ----------

const SLUG_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function randomIndex(max: number): number {
  // Rejection Sampling für gleichverteilte Zufallszahlen
  const limit = 256 - (256 % max);
  const buf = new Uint8Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

export function randomSlug(length = 10): string {
  let s = "";
  for (let i = 0; i < length; i++) s += SLUG_ALPHABET[randomIndex(SLUG_ALPHABET.length)];
  return s;
}

const WORDS = [
  "adler", "ahorn", "anker", "apfel", "birke", "blume", "boot", "brise", "bucht", "burg",
  "dachs", "delfin", "duene", "eiche", "elster", "falke", "feder", "fels", "fichte", "fluss",
  "fuchs", "garten", "gipfel", "hafen", "hase", "hecht", "himmel", "hirsch", "honig", "igel",
  "insel", "kamin", "kiefer", "kiesel", "klee", "koje", "kranich", "lachs", "laterne", "linde",
  "luchs", "meer", "moewe", "mond", "moos", "muschel", "nebel", "otter", "palme", "pilz",
  "quelle", "regen", "reh", "robbe", "sand", "schnee", "sonne", "stern", "strand", "tanne",
  "teich", "wald", "welle", "wiese", "wolke", "zeder",
];

/** Gut lesbares, zufälliges Passwort wie "sonne-anker-47". */
export function randomPollPassword(): string {
  const a = WORDS[randomIndex(WORDS.length)];
  let b = WORDS[randomIndex(WORDS.length)];
  while (b === a) b = WORDS[randomIndex(WORDS.length)];
  const n = 10 + randomIndex(90);
  return `${a}-${b}-${n}`;
}
