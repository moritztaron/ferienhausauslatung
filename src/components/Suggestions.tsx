import { useMemo, useState } from "react";
import { diffDays } from "../../shared/dates";
import { suggestWindows, type Suggestion } from "../../shared/suggest";
import { LEVELS, type PollView } from "../../shared/types";
import { fmtRange, nightsLabel } from "../lib/format";
import { LEVEL_STYLE } from "../lib/levels";
import { Button, NumberStepper } from "./ui";

export function Suggestions({ view, onTakeOver }: { view: PollView; onTakeOver?: (s: Suggestion) => void }) {
  const maxNights = Math.max(1, diffDays(view.poll.rangeStart, view.poll.rangeEnd));
  const [nights, setNights] = useState(Math.min(view.poll.desiredNights, maxNights));
  const list = useMemo(
    () =>
      suggestWindows({
        rangeStart: view.poll.rangeStart,
        rangeEnd: view.poll.rangeEnd,
        nights,
        occupied: new Set(view.occupied),
        participants: view.participants,
      }),
    [view, nights],
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 text-sm">
        <span className="font-medium text-stone-700">Wie viele Nächte?</span>
        <NumberStepper label="Wie viele Nächte?" value={nights} onChange={setNights} min={1} max={Math.min(60, maxNights)} />
      </div>
      {list.length === 0 && (
        <p className="text-sm text-stone-600">
          {view.participants.length === 0
            ? "Für diese Dauer ist das Haus im Zeitraum nirgends frei. Probiert es mit weniger Nächten."
            : "Noch kein passender Zeitraum gefunden. Sobald mehr Antworten da sind – oder mit weniger Nächten – erscheinen hier Vorschläge."}
        </p>
      )}
      <ol className="space-y-2">
        {list.map((s, i) => (
          <li key={s.start} className="rounded-xl bg-white p-3 ring-1 ring-stone-200">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">{i + 1}</span>
              <span className="font-semibold">{fmtRange(s.start, s.end)}</span>
              <span className="text-sm text-stone-500">{nightsLabel(s.nights)} · Haus frei</span>
              {onTakeOver && (
                <Button variant="secondary" className="ml-auto text-xs" onClick={() => onTakeOver(s)}>
                  Als Aufenthalt eintragen
                </Button>
              )}
            </div>
            {s.fits.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[...s.fits]
                  .sort((a, b) => (b.level ?? -0.5) - (a.level ?? -0.5))
                  .map((f) => (
                    <span
                      key={f.participantId}
                      className="rounded-full px-2 py-0.5 text-xs font-medium"
                      style={
                        f.level === null
                          ? { backgroundColor: "#e7e5e4", color: "#44403c" }
                          : { backgroundColor: LEVEL_STYLE[f.level].bg, color: LEVEL_STYLE[f.level].fg }
                      }
                      title={f.level === null ? "Nicht für alle Tage angegeben" : LEVELS[f.level].label}
                    >
                      {f.name}: {f.level === null ? "unklar" : LEVELS[f.level].short}
                    </span>
                  ))}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
