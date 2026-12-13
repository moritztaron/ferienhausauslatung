import type { CSSProperties } from "react";
import { addMonths, bookingsOnDay, eachDay, todayISO } from "../../shared/dates";
import type { Booking } from "../../shared/types";
import { fmt, fmtShort } from "../lib/format";
import { dayTint, isDayOff, type HolidayIndex } from "../lib/holidays";
import { monthGridRange, WEEKDAYS } from "./MonthGrid";

const colorOf = (b: Booking) => (b.status === "confirmed" ? b.memberColor : `${b.memberColor}66`);

/**
 * Färbung einer Tageszelle, passend zu den Balken der Monatsansicht:
 * - ganzer Tag belegt → volle Farbe (zwei gleichzeitige Aufenthalte: links/rechts geteilt)
 * - Anreisetag → untere rechte Hälfte, Abreisetag → obere linke Hälfte
 *   (Wechseltag: oben links der abreisende, unten rechts der anreisende Aufenthalt)
 */
function dayStyle(bookings: Booking[], day: string, base: string | undefined): { style: CSSProperties; full: boolean; title: string[] } {
  const { through, arrivals, departures } = bookingsOnDay(bookings, day);
  const title = [
    ...through.map((b) => b.memberName),
    ...arrivals.map((b) => `${b.memberName} (Anreise)`),
    ...departures.map((b) => `${b.memberName} (Abreise)`),
  ];
  if (through.length === 1) return { style: { background: colorOf(through[0]) }, full: through[0].status === "confirmed", title };
  if (through.length > 1) {
    return {
      style: { background: `linear-gradient(90deg, ${colorOf(through[0])} 50%, ${colorOf(through[1])} 50%)` },
      full: through.some((b) => b.status === "confirmed"),
      title,
    };
  }
  if (arrivals.length === 0 && departures.length === 0) return { style: base ? { background: base } : {}, full: false, title };
  const empty = base ?? "transparent";
  const topLeft = departures[0] ? colorOf(departures[0]) : empty;
  const bottomRight = arrivals[0] ? colorOf(arrivals[0]) : empty;
  return { style: { background: `linear-gradient(135deg, ${topLeft} 50%, ${bottomRight} 50%)` }, full: false, title };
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
                  const { style, full, title } = dayStyle(bookings, d, dayTint(isDayOff(holidays, d), Boolean(school)));
                  const half = !full && title.length > 0;
                  return (
                    <div
                      key={d}
                      title={[fmtShort(d), ...title, pub, school].filter(Boolean).join(" · ")}
                      className={`relative flex aspect-square items-center justify-center rounded-[3px] ${pub ? "font-bold" : ""} ${
                        d === today ? "ring-2 ring-teal-700" : ""
                      }`}
                      style={{
                        ...style,
                        color: full ? "#fff" : pub ? "#dc2626" : undefined,
                        textShadow: half ? "0 0 2px #fff, 0 0 2px #fff, 0 0 3px #fff" : undefined,
                      }}
                    >
                      {Number(d.slice(8))}
                      {school && title.length > 0 && <span className="absolute inset-x-0.5 bottom-0 h-[2px] rounded bg-sky-400" />}
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-stone-500">
        Halb gefärbte Tage: unten rechts = Anreise, oben links = Abreise. Blasse Farbe = geplant, kräftige Farbe = fest.
      </p>
    </div>
  );
}
