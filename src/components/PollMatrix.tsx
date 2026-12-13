import { eachDay, weekdayMon0 } from "../../shared/dates";
import { LEVELS, type PollView } from "../../shared/types";
import { fmt, fmtShort } from "../lib/format";
import { DAY_OFF_SHADE, isDayOff, type HolidayIndex } from "../lib/holidays";
import { LEVEL_STYLE } from "../lib/levels";
import { TrashIcon } from "./Icons";

const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/** Übersicht: alle Teilnehmer × alle Tage, plus Belegung des Hauses. */
export function PollMatrix({
  view,
  holidays,
  onDeleteParticipant,
}: {
  view: PollView;
  holidays: HolidayIndex;
  onDeleteParticipant?: (id: number, name: string) => void;
}) {
  const days = eachDay(view.poll.rangeStart, view.poll.rangeEnd);
  const occupied = new Set(view.occupied);
  const months: Array<{ key: string; count: number }> = [];
  for (const d of days) {
    const key = d.slice(0, 7);
    if (months.at(-1)?.key === key) months.at(-1)!.count++;
    else months.push({ key, count: 1 });
  }
  const n = view.participants.length;

  const stickyCell = "sticky left-0 z-10 bg-white pr-2 text-left font-medium whitespace-nowrap";

  return (
    <div className="overflow-x-auto rounded-xl bg-white pb-1 ring-1 ring-stone-200">
      <table className="border-separate border-spacing-0.5 text-xs">
        <thead>
          <tr>
            <th className={stickyCell} />
            {months.map((m) => (
              <th key={m.key} colSpan={m.count} className="px-1 py-1 text-left font-semibold whitespace-nowrap text-stone-700">
                {fmt(`${m.key}-01`, "LLLL yyyy")}
              </th>
            ))}
          </tr>
          <tr>
            <th className={stickyCell} />
            {days.map((d) => {
              const pub = holidays.publicName(d);
              const school = holidays.schoolName(d);
              const weekend = weekdayMon0(d) >= 5;
              return (
                <th
                  key={d}
                  title={[fmtShort(d), pub, school].filter(Boolean).join(" · ")}
                  className={`w-7 min-w-7 rounded-sm pt-0.5 font-normal ${school ? "border-t-4 border-sky-400" : "border-t-4 border-transparent"} ${
                    pub ? "font-bold text-red-600" : weekend ? "text-stone-900" : "text-stone-500"
                  }`}
                  style={isDayOff(holidays, d) ? { backgroundImage: DAY_OFF_SHADE } : undefined}
                >
                  <div className="text-[10px]">{WD[weekdayMon0(d)]}</div>
                  <div>{Number(d.slice(8))}</div>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th className={stickyCell}>Haus</th>
            {days.map((d) => (
              <td
                key={d}
                title={`${fmtShort(d)}: ${occupied.has(d) ? "belegt" : "frei"}`}
                className={`h-7 rounded-sm ${occupied.has(d) ? "occupied-pattern bg-stone-300" : "bg-emerald-50"}`}
              />
            ))}
          </tr>
          {view.participants.map((p) => (
            <tr key={p.id}>
              <th className={stickyCell}>
                <span className="inline-flex max-w-[9rem] items-center gap-1">
                  <span className="truncate">{p.name}</span>
                  {onDeleteParticipant && (
                    <button
                      type="button"
                      className="rounded p-0.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                      title={`${p.name} löschen`}
                      onClick={() => onDeleteParticipant(p.id, p.name)}
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              </th>
              {days.map((d) => {
                const level = p.answers[d];
                return (
                  <td
                    key={d}
                    title={`${p.name}, ${fmtShort(d)}: ${level === undefined ? "keine Angabe" : LEVELS[level].label}`}
                    className="h-7 rounded-sm ring-1 ring-stone-100 ring-inset"
                    style={level === undefined ? undefined : { backgroundColor: LEVEL_STYLE[level].bg }}
                  />
                );
              })}
            </tr>
          ))}
          {n > 0 && (
            <tr>
              <th className={stickyCell} title="Anzahl „wahrscheinlich“ oder „auf jeden Fall“">
                Zusagen
              </th>
              {days.map((d) => {
                const yes = view.participants.filter((p) => (p.answers[d] ?? -1) >= 2).length;
                const ratio = yes / n;
                return (
                  <td
                    key={d}
                    className="h-7 rounded-sm text-center font-semibold"
                    style={{ backgroundColor: `rgba(21, 128, 61, ${0.08 + ratio * 0.8})`, color: ratio > 0.5 ? "#fff" : "#14532d" }}
                    title={`${fmtShort(d)}: ${yes} von ${n} können (wahrscheinlich)`}
                  >
                    {yes}
                  </td>
                );
              })}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
