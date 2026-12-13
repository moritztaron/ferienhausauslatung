// Sucht in einer Umfrage die besten Zeiträume für einen Aufenthalt mit N Nächten.
//
// Ein Vorschlag ab Tag S mit N Nächten umfasst die Tage S … S+N (Anreise bis Abreise).
// - Das Haus muss in allen Nächten S … S+N-1 frei sein.
// - Für jeden Teilnehmer zählt der schlechteste Tag im Zeitraum (man muss ja die ganze Zeit können).
//   Fehlen Angaben (und ist kein Tag "auf keinen Fall"), ist der Teilnehmer für diesen Vorschlag "unklar".
// - Gibt es Antworten, wird ein Zeitraum nur vorgeschlagen, wenn mindestens eine Person zumindest "vielleicht" kann.
import { addDays, diffDays, eachDay, nightsOverlap } from "./dates";
import type { Level } from "./types";

export interface SuggestParticipant {
  id: number;
  name: string;
  answers: Record<string, Level>;
}

export interface ParticipantFit {
  participantId: number;
  name: string;
  /** Schlechteste Stufe im Zeitraum, null = unklar (Angaben fehlen). */
  level: Level | null;
}

export interface Suggestion {
  start: string;
  /** Abreisetag */
  end: string;
  nights: number;
  fits: ParticipantFit[];
  counts: { definitely: number; probably: number; maybe: number; no: number; unknown: number };
}

export interface SuggestOptions {
  rangeStart: string;
  rangeEnd: string;
  nights: number;
  occupied: ReadonlySet<string>;
  participants: ReadonlyArray<SuggestParticipant>;
  limit?: number;
}

function fitFor(p: SuggestParticipant, days: string[]): Level | null {
  let min: Level | null = 3;
  let missing = false;
  for (const day of days) {
    const level = p.answers[day];
    if (level === undefined) {
      missing = true;
      continue;
    }
    if (level === 0) return 0;
    if (min === null || level < min) min = level;
  }
  return missing ? null : min;
}

export function suggestWindows(opts: SuggestOptions): Suggestion[] {
  const { rangeStart, rangeEnd, nights, occupied, participants } = opts;
  const limit = opts.limit ?? 5;
  if (nights < 1 || diffDays(rangeStart, rangeEnd) < nights) return [];

  const candidates: Array<Suggestion & { score: number[] }> = [];
  for (let start = rangeStart; addDays(start, nights) <= rangeEnd; start = addDays(start, 1)) {
    const end = addDays(start, nights);
    const nightsList = eachDay(start, addDays(end, -1));
    if (nightsList.some((n) => occupied.has(n))) continue;

    const days = eachDay(start, end);
    const fits = participants.map((p) => ({ participantId: p.id, name: p.name, level: fitFor(p, days) }));
    const counts = { definitely: 0, probably: 0, maybe: 0, no: 0, unknown: 0 };
    let levelSum = 0;
    for (const f of fits) {
      if (f.level === null) counts.unknown++;
      else {
        levelSum += f.level;
        if (f.level === 3) counts.definitely++;
        else if (f.level === 2) counts.probably++;
        else if (f.level === 1) counts.maybe++;
        else counts.no++;
      }
    }
    // Gibt es Antworten, aber niemand kann (auch nicht vielleicht)? Dann ist der Zeitraum kein Vorschlag.
    if (participants.length > 0 && counts.definitely + counts.probably + counts.maybe === 0) continue;
    const score = [counts.definitely + counts.probably, counts.definitely, levelSum, -counts.no];
    candidates.push({ start, end, nights, fits, counts, score });
  }

  candidates.sort((a, b) => {
    for (let i = 0; i < a.score.length; i++) {
      if (a.score[i] !== b.score[i]) return b.score[i] - a.score[i];
    }
    return a.start.localeCompare(b.start);
  });

  // Möglichst unterschiedliche Vorschläge: keine zwei Vorschläge, die sich überschneiden.
  const picked: Suggestion[] = [];
  for (const c of candidates) {
    if (picked.length >= limit) break;
    if (picked.some((p) => nightsOverlap(p.start, p.end, c.start, c.end))) continue;
    const { score: _score, ...suggestion } = c;
    picked.push(suggestion);
  }
  return picked;
}
