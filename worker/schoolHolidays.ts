// Schulferien NRW aus der freien OpenHolidays API (https://www.openholidaysapi.org), in D1 zwischengespeichert.
import { isISODate } from "../shared/dates";
import { publicHolidaysBetween } from "../shared/publicHolidays";
import type { HolidayData, HolidayStatus, SchoolHoliday } from "../shared/types";

const API = "https://openholidaysapi.org/SchoolHolidays";
const MAX_AGE_DAYS = 14;
const RETRY_AFTER_MS = 10 * 60_000;

// Nach einem Fehlschlag nicht bei jeder Anfrage erneut versuchen (pro Worker-Instanz).
let lastFailure = 0;

type WaitUntil = { waitUntil(promise: Promise<unknown>): void };
type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/** Liest die Antwort der OpenHolidays API defensiv aus. */
export function parseOpenHolidays(json: unknown): SchoolHoliday[] {
  if (!Array.isArray(json)) throw new Error("Unerwartetes Antwortformat der Ferien-API");
  const result: SchoolHoliday[] = [];
  for (const item of json) {
    if (!item || typeof item !== "object") continue;
    const { startDate, endDate, name } = item as { startDate?: unknown; endDate?: unknown; name?: unknown };
    if (!isISODate(startDate) || !isISODate(endDate) || endDate < startDate) continue;
    let label = "Schulferien";
    if (Array.isArray(name) && name.length > 0) {
      const de = name.find((n) => n && typeof n === "object" && String((n as { language?: unknown }).language).toUpperCase() === "DE");
      const text = (de ?? name[0])?.text;
      if (typeof text === "string" && text.trim()) label = text.trim();
    } else if (typeof name === "string" && name.trim()) {
      label = name.trim();
    }
    result.push({ name: label, startDate, endDate });
  }
  return result;
}

async function fetchYear(fetcher: Fetcher, year: number): Promise<SchoolHoliday[]> {
  const params = new URLSearchParams({
    countryIsoCode: "DE",
    subdivisionCode: "DE-NW",
    languageIsoCode: "DE",
    validFrom: `${year}-01-01`,
    validTo: `${year}-12-31`,
  });
  const res = await fetcher(`${API}?${params}`, {
    headers: { accept: "application/json", "user-agent": "ferienhaus-kalender" },
  });
  if (!res.ok) throw new Error(`Ferien-API antwortet mit Status ${res.status}`);
  return parseOpenHolidays(await res.json());
}

/** Lädt die Schulferien für Vorjahr bis +2 Jahre neu. Bei einem Fehler bleiben die alten Daten erhalten. */
export async function refreshSchoolHolidays(env: Env, fetcher: Fetcher = fetch, now = new Date()): Promise<number> {
  const thisYear = now.getUTCFullYear();
  const years = [thisYear - 1, thisYear, thisYear + 1, thisYear + 2];
  const perYear = await Promise.all(years.map((y) => fetchYear(fetcher, y)));

  const unique = new Map<string, SchoolHoliday>();
  for (const h of perYear.flat()) unique.set(`${h.startDate}|${h.endDate}|${h.name}`, h);
  const all = [...unique.values()].sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (all.length === 0) throw new Error("Die Ferien-API hat keine Daten geliefert");

  const fetchedAt = now.toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM school_holidays"),
    ...all.map((h) =>
      env.DB.prepare("INSERT INTO school_holidays (name, start_date, end_date, fetched_at) VALUES (?, ?, ?, ?)").bind(
        h.name,
        h.startDate,
        h.endDate,
        fetchedAt,
      ),
    ),
  ]);
  return all.length;
}

export async function schoolHolidayStatus(env: Env): Promise<HolidayStatus> {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS count, MAX(fetched_at) AS lastFetched, MIN(start_date) AS firstDate, MAX(end_date) AS lastDate FROM school_holidays",
  ).first<HolidayStatus>();
  return row ?? { count: 0, lastFetched: null, firstDate: null, lastDate: null };
}

/**
 * Sorgt dafür, dass Ferien-Daten vorhanden sind: Ist der Speicher leer, wird sofort geladen;
 * sind die Daten älter als 14 Tage, wird im Hintergrund aktualisiert.
 */
export async function ensureSchoolHolidays(env: Env, ctx?: WaitUntil): Promise<void> {
  const status = await schoolHolidayStatus(env);
  if (Date.now() - lastFailure < RETRY_AFTER_MS) return;
  const onError = (err: unknown) => {
    lastFailure = Date.now();
    console.warn("Schulferien konnten nicht geladen werden:", err);
  };
  if (status.count === 0) {
    await refreshSchoolHolidays(env).catch(onError);
    return;
  }
  const ageDays = status.lastFetched ? (Date.now() - Date.parse(status.lastFetched)) / 86_400_000 : Infinity;
  if (ageDays > MAX_AGE_DAYS && ctx) {
    ctx.waitUntil(refreshSchoolHolidays(env).catch(onError));
  }
}

/** Feiertage (berechnet) und Schulferien (aus dem Zwischenspeicher) zwischen from und to. */
export async function holidaysBetween(env: Env, from: string, to: string, ctx?: WaitUntil): Promise<HolidayData> {
  await ensureSchoolHolidays(env, ctx);
  const { results } = await env.DB.prepare(
    `SELECT name, start_date AS startDate, end_date AS endDate FROM school_holidays
     WHERE start_date <= ?2 AND end_date >= ?1 ORDER BY start_date`,
  )
    .bind(from, to)
    .all<SchoolHoliday>();
  return { public: publicHolidaysBetween(from, to), school: results };
}
