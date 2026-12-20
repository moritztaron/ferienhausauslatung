import type { CSSProperties } from "react";
import { hatch, memberTextColor } from "../../shared/colors";
import { addDays, eachDay, endOfMonth, startOfMonth, todayISO, weekdayMon0 } from "../../shared/dates";
import type { Booking } from "../../shared/types";
import { fmtLong } from "../lib/format";
import { DAY_OFF_SHADE, isDayOff, type HolidayIndex } from "../lib/holidays";

export const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/** Erster und letzter sichtbarer Tag (Montag bis Sonntag) eines Monats. */
export function monthGridRange(month: string): { first: string; last: string } {
  const start = startOfMonth(month);
  const end = endOfMonth(month);
  return { first: addDays(start, -weekdayMon0(start)), last: addDays(end, 6 - weekdayMon0(end)) };
}

interface Segment {
  booking: Booking;
  /** Halbe Spalten 0–14: Balken beginnen/enden in der Tagesmitte (Anreise mittags, Abreise vormittags). */
  startCol: number;
  endCol: number;
  lane: number;
  openLeft: boolean;
  openRight: boolean;
}

function weekSegments(bookings: Booking[], monday: string): { segments: Segment[]; lanes: number } {
  const sunday = addDays(monday, 6);
  const raw = bookings
    .filter((b) => b.startDate <= sunday && b.endDate >= monday)
    .map((b) => {
      const openLeft = b.startDate < monday;
      const openRight = b.endDate > sunday;
      const startCol = openLeft ? 0 : weekdayMon0(b.startDate) * 2 + 1;
      const endCol = openRight ? 14 : weekdayMon0(b.endDate) * 2 + 1;
      return { booking: b, startCol, endCol, openLeft, openRight, lane: 0 };
    })
    .filter((s) => s.endCol > s.startCol)
    .sort((a, b) => a.startCol - b.startCol || b.endCol - a.endCol);

  const laneEnds: number[] = [];
  for (const s of raw) {
    let lane = laneEnds.findIndex((end) => end <= s.startCol);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = s.endCol;
    s.lane = lane;
  }
  return { segments: raw, lanes: laneEnds.length };
}

function barStyle(b: Booking): CSSProperties {
  if (b.status === "confirmed") return { background: b.memberColor, color: memberTextColor(b.memberColor, b.memberTextColor) };
  // Geplant: deutlich schraffiert; der Name steht auf einem hellen Schild (siehe unten), damit er lesbar bleibt.
  return { background: hatch(b.memberColor, 4), boxShadow: `inset 0 0 0 1.5px ${b.memberColor}` };
}

export function MonthGrid({
  month,
  bookings,
  holidays,
  selectionStart,
  onDayClick,
  onBookingClick,
}: {
  month: string;
  bookings: Booking[];
  holidays: HolidayIndex;
  selectionStart: string | null;
  onDayClick(date: string): void;
  onBookingClick(b: Booking): void;
}) {
  const { first, last } = monthGridRange(month);
  const days = eachDay(first, last);
  const weeks: string[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const monthKey = month.slice(0, 7);
  const today = todayISO();

  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
      <div className="grid grid-cols-7 border-b border-stone-200 bg-stone-50 text-center text-xs font-medium text-stone-500">
        {WEEKDAYS.map((d, i) => (
          <div key={d} className={`py-1.5 ${i >= 5 ? "text-stone-700" : ""}`} style={i >= 5 ? { backgroundImage: DAY_OFF_SHADE } : undefined}>
            {d}
          </div>
        ))}
      </div>
      {weeks.map((week) => {
        const { segments, lanes } = weekSegments(bookings, week[0]);
        return (
          <div key={week[0]} className="relative border-b border-stone-200 last:border-b-0" style={{ minHeight: `${3.1 + Math.max(lanes, 1) * 1.6 + 0.3}rem` }}>
            <div className="absolute inset-0 grid grid-cols-7">
              {week.map((day) => {
                const inMonth = day.slice(0, 7) === monthKey;
                const pub = holidays.publicName(day);
                const school = holidays.schoolName(day);
                const showSchoolLabel = school && (holidays.schoolStart(day) || weekdayMon0(day) === 0 || day.slice(8) === "01");
                const selected = selectionStart === day;
                const dayOff = isDayOff(holidays, day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => onDayClick(day)}
                    aria-label={[fmtLong(day), pub, school].filter(Boolean).join(" · ")}
                    title={[pub, school].filter(Boolean).join(" · ") || undefined}
                    style={dayOff ? { backgroundImage: DAY_OFF_SHADE } : undefined}
                    className={`relative flex flex-col items-stretch border-r border-stone-100 px-1 pt-1 text-left last:border-r-0 hover:bg-teal-50/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-inset ${
                      school ? "bg-sky-50" : ""
                    } ${selected ? "bg-teal-100 ring-2 ring-teal-600 ring-inset" : ""}`}
                  >
                    {school && <span className="absolute inset-x-0 top-0 h-1 bg-sky-300" />}
                    <span className="flex items-center gap-1">
                      <span
                        className={`flex h-6 min-w-6 items-center justify-center rounded-full text-sm ${
                          day === today ? "bg-teal-700 font-semibold text-white" : pub ? "font-semibold text-red-600" : inMonth ? "text-stone-800" : "text-stone-300"
                        }`}
                      >
                        {Number(day.slice(8))}
                      </span>
                      {showSchoolLabel && (
                        <span className={`hidden truncate text-[10px] leading-none font-medium sm:inline ${inMonth ? "text-sky-700" : "text-sky-700/40"}`}>
                          {school}
                        </span>
                      )}
                    </span>
                    {pub && (
                      <span className={`truncate text-[10px] leading-tight font-medium ${inMonth ? "text-red-600" : "text-red-600/40"}`}>
                        {pub}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div
              className="pointer-events-none absolute inset-x-0 grid gap-y-1"
              style={{ top: "2.8rem", gridTemplateColumns: "repeat(14, minmax(0, 1fr))", gridAutoRows: "1.35rem" }}
            >
              {segments.map((s) => (
                <button
                  key={s.booking.id}
                  type="button"
                  onClick={() => onBookingClick(s.booking)}
                  // Während ein Anreisetag gewählt ist, gehen Tipps durch die Balken an den Tag darunter –
                  // sonst öffnet ein Tipp auf den Abreisetag versehentlich einen fremden Eintrag zum Bearbeiten.
                  tabIndex={selectionStart ? -1 : undefined}
                  className={`${selectionStart ? "pointer-events-none" : "pointer-events-auto"} mx-px flex items-center overflow-hidden px-1.5 text-left text-[11px] leading-none font-semibold whitespace-nowrap hover:brightness-95 ${
                    s.openLeft ? "" : "rounded-l-full"
                  } ${s.openRight ? "" : "rounded-r-full"}`}
                  style={{ gridColumn: `${s.startCol + 1} / ${s.endCol + 1}`, gridRow: s.lane + 1, ...barStyle(s.booking) }}
                  title={`${s.booking.memberName}${s.booking.status === "tentative" ? " (geplant)" : ""} · ${s.booking.persons} Pers.${s.booking.note ? ` · ${s.booking.note}` : ""}`}
                >
                  <span className={`truncate ${s.booking.status === "tentative" ? "rounded-full bg-white/90 px-1.5 py-0.5 text-stone-800" : ""}`}>
                    {s.booking.memberName}
                    {s.booking.status === "tentative" ? " ?" : ""}
                    {s.booking.persons > 1 ? ` · ${s.booking.persons}` : ""}
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
