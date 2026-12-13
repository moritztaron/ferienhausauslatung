import { eachDay } from "../../shared/dates";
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
