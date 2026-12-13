import { eachDay, weekdayMon0 } from "../../shared/dates";
import type { HolidayData } from "../../shared/types";

export interface HolidayIndex {
  publicName(date: string): string | undefined;
  schoolName(date: string): string | undefined;
  /** Ist dies der erste Ferientag? */
  schoolStart(date: string): boolean;
}

export const emptyHolidays: HolidayData = { public: [], school: [] };

export function indexHolidays(data: HolidayData): HolidayIndex {
  const pub = new Map(data.public.map((h) => [h.date, h.name]));
  const school = new Map<string, string>();
  const starts = new Set<string>();
  for (const h of data.school) {
    starts.add(h.startDate);
    for (const d of eachDay(h.startDate, h.endDate)) school.set(d, h.name);
  }
  return {
    publicName: (d) => pub.get(d),
    schoolName: (d) => school.get(d),
    schoolStart: (d) => starts.has(d),
  };
}

/** Wochenende oder Feiertag: Diese Tage werden grau hinterlegt. */
export function isDayOff(holidays: HolidayIndex, date: string): boolean {
  return weekdayMon0(date) >= 5 || holidays.publicName(date) !== undefined;
}

/**
 * Graue Lasur für Wochenenden und Feiertage. Sie liegt als background-image über der
 * Grundfarbe (weiß, Schulferien-Blau, Auswahl), sodass beides erkennbar bleibt.
 */
export const DAY_OFF_SHADE = "linear-gradient(rgb(68 64 60 / 0.1), rgb(68 64 60 / 0.1))";

/** Feste Farben für die kleinen Tageszellen der Jahresansicht. */
export const DAY_TINT = { dayOff: "#e7e5e4", school: "#e0f2fe", both: "#ccdbe5" } as const;

export function dayTint(dayOff: boolean, school: boolean): string | undefined {
  if (dayOff && school) return DAY_TINT.both;
  if (dayOff) return DAY_TINT.dayOff;
  if (school) return DAY_TINT.school;
  return undefined;
}
