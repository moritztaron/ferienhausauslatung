// Datumshilfen. Alle Daten sind ISO-Strings "YYYY-MM-DD" und werden als UTC-Kalendertage behandelt,
// damit Worker und Browser unabhängig von der Zeitzone gleich rechnen.
//
// Semantik einer Buchung: start = Anreisetag, end = Abreisetag.
// Belegt sind die Nächte d mit start <= d < end (die Nacht "gehört" zum Tag, an dem sie beginnt).

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export function isISODate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function parseISODate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return toISODate(new Date(parseISODate(iso).getTime() + days * DAY_MS));
}

/** Anzahl Tage von a nach b (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / DAY_MS);
}

/** Alle Tage von `from` bis einschließlich `to`. */
export function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

/** Wochentag 0 = Montag … 6 = Sonntag. */
export function weekdayMon0(iso: string): number {
  return (parseISODate(iso).getUTCDay() + 6) % 7;
}

export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function endOfMonth(iso: string): string {
  const d = parseISODate(startOfMonth(iso));
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return toISODate(d);
}

export function addMonths(iso: string, months: number): string {
  const d = parseISODate(startOfMonth(iso));
  d.setUTCMonth(d.getUTCMonth() + months);
  return toISODate(d);
}

/** Heutiges Datum in deutscher Zeit (für Worker und Browser gleich). */
export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(now);
}

/** Überschneiden sich zwei Nacht-Zeiträume [aStart, aEnd) und [bStart, bEnd)? */
export function nightsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/** Alle belegten Nächte innerhalb von [from, to] (beide inklusive) als Set. */
export function occupiedNights(
  bookings: ReadonlyArray<{ startDate: string; endDate: string }>,
  from: string,
  to: string,
): Set<string> {
  const result = new Set<string>();
  for (const b of bookings) {
    const first = b.startDate > from ? b.startDate : from;
    const lastNight = addDays(b.endDate, -1);
    const last = lastNight < to ? lastNight : to;
    for (let d = first; d <= last; d = addDays(d, 1)) result.add(d);
  }
  return result;
}

/**
 * Was an einem Tag los ist – für die Darstellung als Tageszelle:
 * - through: Aufenthalte, die über den ganzen Tag gehen (Anreise vorher, Abreise nachher)
 * - arrivals: Aufenthalte mit Anreise an diesem Tag
 * - departures: Aufenthalte mit Abreise an diesem Tag
 */
export function bookingsOnDay<B extends { startDate: string; endDate: string }>(
  bookings: ReadonlyArray<B>,
  day: string,
): { through: B[]; arrivals: B[]; departures: B[] } {
  const through: B[] = [];
  const arrivals: B[] = [];
  const departures: B[] = [];
  for (const b of bookings) {
    if (b.startDate < day && b.endDate > day) through.push(b);
    else if (b.startDate === day) arrivals.push(b);
    else if (b.endDate === day) departures.push(b);
  }
  return { through, arrivals, departures };
}
