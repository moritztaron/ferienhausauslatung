import { useMemo } from "react";
import type { Suggestion } from "../../shared/suggest";
import { LEVELS, type PollView } from "../../shared/types";
import { fmtRange, nightsLabel } from "../lib/format";
import { indexHolidays } from "../lib/holidays";
import { LEVEL_STYLE } from "../lib/levels";
import { AvailabilityEditor } from "./AvailabilityEditor";
import { PollMatrix } from "./PollMatrix";
import { Suggestions } from "./Suggestions";
import { Card } from "./ui";

/** Inhalt einer Umfrage – identisch für Gäste und Familie (Familie bekommt Zusatzfunktionen). */
export function PollViewPanel({
  view,
  reload,
  onTakeOver,
  onDeleteParticipant,
}: {
  view: PollView;
  reload(): void;
  onTakeOver?: (s: Suggestion) => void;
  onDeleteParticipant?: (id: number, name: string) => void;
}) {
  const holidays = useMemo(() => indexHolidays(view.holidays), [view.holidays]);
  const { poll } = view;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">{poll.title}</h1>
        <p className="mt-1 text-sm text-stone-600">
          Zeitraum {fmtRange(poll.rangeStart, poll.rangeEnd)} · gewünscht etwa {nightsLabel(poll.desiredNights)}
        </p>
        {poll.description && <p className="mt-2 whitespace-pre-line text-stone-700">{poll.description}</p>}
        {poll.closed && <p className="mt-2 inline-block rounded-full bg-stone-200 px-3 py-1 text-sm font-medium">Umfrage geschlossen</p>}
      </div>

      <Card>
        <h2 className="mb-1 text-lg font-semibold">Wann hast du Zeit?</h2>
        <div className="mb-4 flex flex-wrap gap-2 text-xs">
          {LEVELS.map((l) => (
            <span key={l.value} className="rounded-full px-2 py-0.5 font-medium" style={{ backgroundColor: LEVEL_STYLE[l.value].bg, color: LEVEL_STYLE[l.value].fg }}>
              {l.label}
            </span>
          ))}
          <span className="rounded-full bg-stone-100 px-2 py-0.5 font-medium text-stone-600">
            <span className="occupied-pattern mr-1 inline-block h-2.5 w-4 rounded-sm bg-stone-300 align-middle" />
            Haus belegt
          </span>
        </div>
        <AvailabilityEditor view={view} holidays={holidays} onSaved={reload} />
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-semibold">Beste Zeiträume</h2>
        <p className="mb-3 text-sm text-stone-600">
          Automatisch berechnet aus allen Antworten. Es werden nur Zeiträume vorgeschlagen, in denen das Haus frei ist.
        </p>
        <Suggestions view={view} onTakeOver={onTakeOver} />
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">
          Übersicht <span className="text-sm font-normal text-stone-500">({view.participants.length} Antworten)</span>
        </h2>
        {view.participants.length === 0 ? (
          <p className="text-sm text-stone-600">Noch hat sich niemand eingetragen.</p>
        ) : null}
        <PollMatrix view={view} holidays={holidays} onDeleteParticipant={onDeleteParticipant} />
      </Card>
    </div>
  );
}
