import { useMemo, useRef, useState, type PointerEvent } from "react";
import { addMonths, eachDay, startOfMonth } from "../../shared/dates";
import { LEVELS, type Level, type Participant, type PollView } from "../../shared/types";
import { api, errorMessage } from "../lib/api";
import { fmt, fmtShort } from "../lib/format";
import { DAY_OFF_SHADE, isDayOff, type HolidayIndex } from "../lib/holidays";
import { LEVEL_STYLE } from "../lib/levels";
import { monthGridRange, WEEKDAYS } from "./MonthGrid";
import { Button, ErrorBox, inputClass } from "./ui";

const NEW = "new";

function storageKey(slug: string) {
  return `fh_poll_${slug}_me`;
}

/** Monate des Umfrage-Zeitraums mit Mal-Funktion für die eigene Verfügbarkeit. */
function PaintCalendar({
  view,
  holidays,
  answers,
  anchor,
  onTap,
  onDrag,
}: {
  view: PollView;
  holidays: HolidayIndex;
  answers: Record<string, Level>;
  anchor: string | null;
  onTap(date: string): void;
  onDrag(date: string): void;
}) {
  const { rangeStart, rangeEnd } = view.poll;
  const occupied = useMemo(() => new Set(view.occupied), [view.occupied]);
  const months: string[] = [];
  for (let m = startOfMonth(rangeStart); m <= rangeEnd; m = addMonths(m, 1)) months.push(m);

  const dragging = useRef(false);
  const lastDragged = useRef<string | null>(null);

  function dateAt(e: PointerEvent): string | null {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-date]");
    return el && !el.hasAttribute("disabled") ? (el.dataset.date ?? null) : null;
  }

  return (
    <div
      className="grid gap-4 select-none sm:grid-cols-2 lg:grid-cols-3"
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse" || e.button !== 0) return;
        dragging.current = true;
        lastDragged.current = null;
      }}
      onPointerMove={(e) => {
        if (!dragging.current) return;
        const d = dateAt(e);
        if (d && d !== lastDragged.current) {
          lastDragged.current = d;
          onDrag(d);
        }
      }}
      onPointerUp={() => (dragging.current = false)}
      onPointerLeave={() => (dragging.current = false)}
    >
      {months.map((month) => {
        const { first, last } = monthGridRange(month);
        const key = month.slice(0, 7);
        return (
          <div key={month}>
            <div className="mb-1 text-sm font-semibold">{fmt(month, "LLLL yyyy")}</div>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
              {WEEKDAYS.map((w) => (
                <div key={w} className="text-stone-400">
                  {w}
                </div>
              ))}
              {eachDay(first, last).map((d) => {
                if (d.slice(0, 7) !== key) return <div key={d} />;
                const outside = d < rangeStart || d > rangeEnd;
                const level = answers[d];
                const style = level !== undefined ? LEVEL_STYLE[level] : null;
                const pub = holidays.publicName(d);
                const school = holidays.schoolName(d);
                const isOccupied = occupied.has(d);
                const label = [
                  fmtShort(d),
                  level !== undefined ? LEVELS[level].label : "keine Angabe",
                  isOccupied ? "Haus belegt" : null,
                  pub,
                  school,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <button
                    key={d}
                    type="button"
                    data-date={d}
                    disabled={outside}
                    title={label}
                    aria-label={label}
                    onClick={() => onTap(d)}
                    className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-md text-sm font-medium ring-1 transition-colors ${
                      outside ? "cursor-default text-stone-300 ring-transparent" : "ring-stone-200 hover:ring-2 hover:ring-teal-600"
                    } ${anchor === d ? "ring-2 ring-teal-700" : ""}`}
                    style={
                      style
                        ? { backgroundColor: style.bg, color: style.fg }
                        : outside
                          ? undefined
                          : { backgroundColor: "#fff", backgroundImage: isDayOff(holidays, d) ? DAY_OFF_SHADE : undefined }
                    }
                  >
                    {isOccupied && !outside && <span className="occupied-pattern pointer-events-none absolute inset-0" />}
                    {school && !outside && <span className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-sky-400" />}
                    <span className={`relative ${pub && !style ? "font-bold text-red-600" : ""}`}>{Number(d.slice(8))}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AvailabilityEditor({
  view,
  holidays,
  onSaved,
}: {
  view: PollView;
  holidays: HolidayIndex;
  onSaved(): void;
}) {
  const { slug, rangeStart, rangeEnd, closed } = view.poll;
  const readOnly = closed && view.viewer === "guest";
  const [selected, setSelected] = useState<number | typeof NEW>(() => {
    const stored = Number(localStorage.getItem(storageKey(slug)));
    return view.participants.some((p) => p.id === stored) ? stored : NEW;
  });
  const participant: Participant | undefined = view.participants.find((p) => p.id === selected);
  const [name, setName] = useState(participant?.name ?? "");
  const [answers, setAnswers] = useState<Record<string, Level>>(participant?.answers ?? {});
  const [dirty, setDirty] = useState(false);
  const [brush, setBrush] = useState<Level | null>(3);
  const [mode, setMode] = useState<"single" | "range">("single");
  const [anchor, setAnchor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  function paint(from: string, to: string) {
    const [a, b] = from <= to ? [from, to] : [to, from];
    setAnswers((prev) => {
      const next = { ...prev };
      for (const d of eachDay(a < rangeStart ? rangeStart : a, b > rangeEnd ? rangeEnd : b)) {
        if (brush === null) delete next[d];
        else next[d] = brush;
      }
      return next;
    });
    setDirty(true);
    setSavedMsg("");
  }

  function onTap(d: string) {
    if (readOnly) return;
    if (mode === "single") return paint(d, d);
    if (!anchor) return setAnchor(d);
    paint(anchor, d);
    setAnchor(null);
  }

  function fillRest() {
    if (brush === null) return;
    setAnswers((prev) => {
      const next = { ...prev };
      for (const d of eachDay(rangeStart, rangeEnd)) if (next[d] === undefined) next[d] = brush;
      return next;
    });
    setDirty(true);
  }

  async function save() {
    setError("");
    setBusy(true);
    try {
      const saved = await api.put<Participant>(`/api/p/${slug}/participants`, {
        participantId: selected === NEW ? null : selected,
        name,
        answers,
      });
      localStorage.setItem(storageKey(slug), String(saved.id));
      setDirty(false);
      setSavedMsg("Gespeichert – danke!");
      if (selected !== saved.id) setSelected(saved.id);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function choose(value: string) {
    if (dirty && !confirm("Deine Änderungen sind noch nicht gespeichert. Trotzdem wechseln?")) return;
    const id = value === NEW ? NEW : Number(value);
    // Gespeicherte Angaben der gewählten Person laden
    const p = view.participants.find((x) => x.id === id);
    setSelected(id);
    setName(p?.name ?? "");
    setAnswers(p?.answers ?? {});
    setDirty(false);
    setAnchor(null);
    setSavedMsg("");
  }

  const answered = Object.keys(answers).length;
  const total = eachDay(rangeStart, rangeEnd).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">Wer bist du?</span>
          <select className={inputClass} value={String(selected)} onChange={(e) => choose(e.target.value)}>
            <option value={NEW}>Ich bin neu hier</option>
            {view.participants.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">Dein Name</span>
          <input
            className={inputClass}
            value={name}
            maxLength={40}
            placeholder="Vorname"
            disabled={readOnly}
            onChange={(e) => {
              setName(e.target.value);
              setDirty(true);
            }}
          />
        </label>
      </div>

      {readOnly ? (
        <p className="rounded-lg bg-stone-100 p-3 text-sm text-stone-700">Diese Umfrage ist geschlossen – Änderungen sind nicht mehr möglich.</p>
      ) : (
        <div className="space-y-2">
          <div className="text-sm font-medium text-stone-700">1. Stufe wählen</div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {LEVELS.map((l) => (
              <button
                key={l.value}
                type="button"
                onClick={() => setBrush(l.value)}
                className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${brush === l.value ? "ring-2 ring-stone-900 ring-offset-2" : "opacity-80 hover:opacity-100"}`}
                style={{ backgroundColor: LEVEL_STYLE[l.value].bg, color: LEVEL_STYLE[l.value].fg }}
              >
                {l.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setBrush(null)}
              className={`rounded-lg bg-white px-3 py-2 text-sm font-semibold text-stone-700 ring-1 ring-stone-300 ${
                brush === null ? "ring-2 ring-stone-900 ring-offset-2" : ""
              }`}
            >
              Radiergummi
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-sm">
            <span className="font-medium text-stone-700">2. Tage antippen:</span>
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={mode === "single"} onChange={() => (setMode("single"), setAnchor(null))} /> einzeln
            </label>
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={mode === "range"} onChange={() => setMode("range")} /> von – bis (erster und letzter Tag)
            </label>
          </div>
          {anchor && (
            <p className="rounded-lg bg-teal-700 px-3 py-2 text-sm text-white">
              Start {fmtShort(anchor)} gewählt – jetzt den letzten Tag antippen.
            </p>
          )}
        </div>
      )}

      <PaintCalendar view={view} holidays={holidays} answers={answers} anchor={anchor} onTap={onTap} onDrag={(d) => !readOnly && paint(d, d)} />

      <p className="text-xs text-stone-500">
        Markiere alle Tage, an denen du da sein könntest – inklusive An- und Abreisetag. Schraffierte Tage: Haus ist belegt. Grau: Wochenende
        und Feiertage (rote Zahl). Blauer Strich: Schulferien NRW.
      </p>

      {!readOnly && (
        <div className="sticky bottom-[calc(var(--bottom-nav,0px)+0.75rem)] z-10 flex flex-wrap items-center gap-2 rounded-xl bg-white/95 p-3 shadow-md ring-1 ring-stone-200 backdrop-blur">
          <span className="text-sm text-stone-600">
            {answered} von {total} Tagen ausgefüllt
          </span>
          {brush !== null && answered < total && (
            <Button variant="ghost" onClick={fillRest} className="text-xs">
              Rest mit „{LEVELS[brush].label}“ füllen
            </Button>
          )}
          <div className="ml-auto flex items-center gap-2">
            {savedMsg && !dirty && <span className="text-sm font-medium text-green-700">{savedMsg}</span>}
            {dirty && <span className="text-sm text-amber-700">Nicht gespeichert</span>}
            <Button onClick={save} disabled={busy || !name.trim() || (!dirty && selected !== NEW)}>
              {busy ? "Speichere …" : "Speichern"}
            </Button>
          </div>
          {error && (
            <div className="w-full">
              <ErrorBox>{error}</ErrorBox>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
