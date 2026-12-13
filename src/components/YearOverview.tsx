import { addMonths, eachDay, todayISO } from "../../shared/dates";
import type { Booking } from "../../shared/types";
import { fmt } from "../lib/format";
import type { HolidayIndex } from "../lib/holidays";
import { monthGridRange, WEEKDAYS } from "./MonthGrid";

function nightFill(list: Booking[]): string | undefined {
  if (list.length === 0) return undefined;
  const colorOf = (b: Booking) => (b.status === "confirmed" ? b.memberColor : `${b.memberColor}66`);
  if (list.length === 1) return colorOf(list[0]);
  return `linear-gradient(135deg, ${colorOf(list[0])} 50%, ${colorOf(list[1])} 50%)`;
}

/** 12 kleine Monate mit Belegung pro Nacht – zum groben Planen. */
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
  const byNight = new Map<string, Booking[]>();
  for (const b of bookings) {
    for (const d of eachDay(b.startDate, b.endDate)) {
      if (d === b.endDate) continue;
      byNight.set(d, [...(byNight.get(d) ?? []), b]);
    }
  }
  const today = todayISO();
  const months = Array.from({ length: 12 }, (_, i) => addMonths(`${year}-01-01`, i));

  return (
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
                const list = byNight.get(d) ?? [];
                const fill = nightFill(list);
                const pub = holidays.publicName(d);
                const school = holidays.schoolName(d);
                const darkText = list.length > 0 && list.some((b) => b.status === "confirmed");
                return (
                  <div
                    key={d}
                    title={[...list.map((b) => b.memberName), pub, school].filter(Boolean).join(" · ") || undefined}
                    className={`relative flex aspect-square items-center justify-center rounded-[3px] ${
                      pub ? "font-bold" : ""
                    } ${d === today ? "ring-2 ring-teal-700" : ""}`}
                    style={{
                      background: fill ?? (school ? "#e0f2fe" : undefined),
                      color: darkText ? "#fff" : pub ? "#dc2626" : undefined,
                    }}
                  >
                    {Number(d.slice(8))}
                    {school && fill && <span className="absolute inset-x-0.5 bottom-0 h-[2px] rounded bg-sky-400" />}
                  </div>
                );
              })}
            </div>
          </button>
        );
      })}
    </div>
  );
}
