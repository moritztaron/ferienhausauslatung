import { addMonths, eachDay, todayISO } from "../../shared/dates";
import { hatch, memberTextColor } from "../../shared/colors";
import type { Booking } from "../../shared/types";
import { daySlices, sliceMask, type DayRole } from "../lib/daySlices";
import { fmt, fmtShort } from "../lib/format";
import { dayTint, isDayOff, type HolidayIndex } from "../lib/holidays";
import { monthGridRange, WEEKDAYS } from "./MonthGrid";

const ROLE_LABEL: Record<DayRole, string | null> = { through: null, arrival: "Anreise", departure: "Abreise" };

function sliceTitle(b: Booking, role: DayRole): string {
  const extra = [b.status === "tentative" ? "geplant" : null, ROLE_LABEL[role]].filter(Boolean);
  return extra.length ? `${b.memberName} (${extra.join(", ")})` : b.memberName;
}

/** 12 kleine Monate mit Belegung – zum groben Planen. */
export function YearOverview({
  year,
  bookings,
  holidays,
  onMonthClick,
}: {
  year: number;
  bookings: Booking[];
  holidays: HolidayIndex;
  onMonthClick(month: string): void;
}) {
  const today = todayISO();
  const months = Array.from({ length: 12 }, (_, i) => addMonths(`${year}-01-01`, i));

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {months.map((month) => {
          const { first, last } = monthGridRange(month);
          const key = month.slice(0, 7);
          return (
            <button
              key={month}
              type="button"
              onClick={() => onMonthClick(month)}
              className="flex flex-col justify-start rounded-xl bg-white p-3 text-left shadow-sm ring-1 ring-stone-200 hover:ring-teal-600"
            >
              <div className="mb-1.5 text-sm font-semibold">{fmt(month, "LLLL")}</div>
              <div className="grid grid-cols-7 gap-0.5 text-center text-[10px]">
                {WEEKDAYS.map((w) => (
                  <div key={w} className="text-stone-400">
                    {w[0]}
                  </div>
                ))}
                {eachDay(first, last).map((d) => {
                  if (d.slice(0, 7) !== key) return <div key={d} />;
                  const pub = holidays.publicName(d);
                  const school = holidays.schoolName(d);
                  const slices = daySlices(bookings, d);
                  // Ein einzelner fester Aufenthalt füllt die ganze Zelle → Schrift in der Schriftfarbe der Person.
                  const solo = slices.length === 1 && slices[0].to - slices[0].from >= 100 && slices[0].booking.status === "confirmed" ? slices[0].booking : null;
                  const titles = [...new Set(slices.map((sl) => sliceTitle(sl.booking, sl.role)))];
                  return (
                    <div
                      key={d}
                      title={[fmtShort(d), ...titles, pub, school].filter(Boolean).join(" · ")}
                      className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-[3px] ${pub ? "font-bold" : ""} ${
                        d === today ? "ring-2 ring-teal-700" : ""
                      }`}
                      style={{ backgroundColor: dayTint(isDayOff(holidays, d), Boolean(school)) }}
                    >
                      {slices.map((sl, i) => {
                        const mask = sliceMask(sl);
                        const color = sl.booking.memberColor;
                        return (
                          <span
                            key={i}
                            aria-hidden
                            className="absolute inset-0"
                            style={{
                              background: sl.booking.status === "confirmed" ? color : hatch(color, 2),
                              maskImage: mask,
                              WebkitMaskImage: mask,
                            }}
                          />
                        );
                      })}
                      <span
                        className="relative"
                        style={{
                          color: solo ? memberTextColor(solo.memberColor, solo.memberTextColor) : pub ? "#dc2626" : undefined,
                          textShadow: !solo && slices.length > 0 ? "0 0 2px #fff, 0 0 2px #fff, 0 0 3px #fff" : undefined,
                        }}
                      >
                        {Number(d.slice(8))}
                      </span>
                      {school && slices.length > 0 && <span className="absolute inset-x-0.5 bottom-0 h-[2px] rounded bg-sky-400" />}
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-stone-500">
        Geteilte Tage: unten rechts = Anreise, oben links = Abreise; mehrere Personen an einem Tag stehen nebeneinander. Schraffiert = geplant, volle Farbe = fest.
      </p>
    </div>
  );
}
