import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { diffDays } from "../../shared/dates";

export function fmt(iso: string, pattern: string): string {
  return format(parseISO(iso), pattern, { locale: de });
}

/** z. B. "Fr, 10.07." */
export const fmtShort = (iso: string) => fmt(iso, "EEEEEE, dd.MM.");
/** z. B. "Fr, 10.07.2026" */
export const fmtLong = (iso: string) => fmt(iso, "EEEEEE, dd.MM.yyyy");
export const fmtMonth = (iso: string) => fmt(iso, "LLLL yyyy");

export function fmtRange(start: string, end: string): string {
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${sameYear ? fmtShort(start) : fmtLong(start)} – ${fmtLong(end)}`;
}

export function nightsLabel(n: number): string {
  return n === 1 ? "1 Nacht" : `${n} Nächte`;
}

export function nightsBetween(start: string, end: string): string {
  return nightsLabel(diffDays(start, end));
}

export function fmtTimestamp(ts: string): string {
  return format(new Date(ts), "dd.MM.yyyy, HH:mm", { locale: de });
}
