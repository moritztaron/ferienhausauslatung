// Gesetzliche Feiertage in Nordrhein-Westfalen, lokal berechnet (keine externe Datenquelle nötig).
import { addDays, toISODate } from "./dates";

export interface PublicHoliday {
  date: string;
  name: string;
}

/** Ostersonntag nach der Gaußschen Osterformel (anonymer gregorianischer Algorithmus). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toISODate(new Date(Date.UTC(year, month - 1, day)));
}

export function nrwPublicHolidays(year: number): PublicHoliday[] {
  const easter = easterSunday(year);
  const y = String(year).padStart(4, "0");
  return [
    { date: `${y}-01-01`, name: "Neujahr" },
    { date: addDays(easter, -2), name: "Karfreitag" },
    { date: addDays(easter, 1), name: "Ostermontag" },
    { date: `${y}-05-01`, name: "Tag der Arbeit" },
    { date: addDays(easter, 39), name: "Christi Himmelfahrt" },
    { date: addDays(easter, 50), name: "Pfingstmontag" },
    { date: addDays(easter, 60), name: "Fronleichnam" },
    { date: `${y}-10-03`, name: "Tag der Deutschen Einheit" },
    { date: `${y}-11-01`, name: "Allerheiligen" },
    { date: `${y}-12-25`, name: "1. Weihnachtstag" },
    { date: `${y}-12-26`, name: "2. Weihnachtstag" },
  ].sort((p, q) => p.date.localeCompare(q.date));
}

/** Alle NRW-Feiertage zwischen `from` und `to` (inklusive). */
export function publicHolidaysBetween(from: string, to: string): PublicHoliday[] {
  const result: PublicHoliday[] = [];
  const fromYear = Number(from.slice(0, 4));
  const toYear = Number(to.slice(0, 4));
  for (let year = fromYear; year <= toYear; year++) {
    for (const h of nrwPublicHolidays(year)) {
      if (h.date >= from && h.date <= to) result.push(h);
    }
  }
  return result;
}
