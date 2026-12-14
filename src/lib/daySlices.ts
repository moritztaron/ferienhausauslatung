import { bookingsOnDay } from "../../shared/dates";

export type DayRole = "through" | "arrival" | "departure";

/**
 * Ein Stück einer Tageszelle in der Jahresansicht.
 * axis "vertical": Streifen von links (from %) nach rechts (to %).
 * axis "diagonal": Band entlang 135° – 0 % = Ecke oben links, 50 % = Diagonale, 100 % = Ecke unten rechts.
 */
export interface DaySlice<B> {
  booking: B;
  role: DayRole;
  axis: "vertical" | "diagonal";
  from: number;
  to: number;
}

/**
 * Teilt eine Tageszelle auf alle Aufenthalte des Tages auf, passend zu den Balken der Monatsansicht:
 * - Nur ganztägige Aufenthalte → senkrechte Streifen nebeneinander.
 * - Sonst diagonal: obere linke Hälfte = Nacht davor (Abreisende in der Ecke, dann Ganztägige),
 *   untere rechte Hälfte = Nacht danach (Ganztägige, dann Anreisende in der Ecke).
 *   Ganztägige liegen so über der Diagonale zusammen (bei mehreren bleibt der innerste zusammenhängend).
 */
export function daySlices<B extends { startDate: string; endDate: string }>(bookings: ReadonlyArray<B>, day: string): DaySlice<B>[] {
  const { through, arrivals, departures } = bookingsOnDay(bookings, day);
  if (arrivals.length === 0 && departures.length === 0) {
    const w = 100 / through.length;
    return through.map((booking, i) => ({ booking, role: "through", axis: "vertical", from: i * w, to: (i + 1) * w }));
  }

  const slices: DaySlice<B>[] = [];
  const top: Array<[B, DayRole]> = [...departures.map((b): [B, DayRole] => [b, "departure"]), ...through.map((b): [B, DayRole] => [b, "through"])];
  const bottom: Array<[B, DayRole]> = [
    ...[...through].reverse().map((b): [B, DayRole] => [b, "through"]),
    ...arrivals.map((b): [B, DayRole] => [b, "arrival"]),
  ];
  top.forEach(([booking, role], i) => {
    const w = 50 / top.length;
    slices.push({ booking, role, axis: "diagonal", from: i * w, to: (i + 1) * w });
  });
  bottom.forEach(([booking, role], i) => {
    const w = 50 / bottom.length;
    slices.push({ booking, role, axis: "diagonal", from: 50 + i * w, to: 50 + (i + 1) * w });
  });

  // Aneinanderstoßende Stücke desselben Aufenthalts zusammenfassen (z. B. Ganztägiger über die Diagonale).
  const merged: DaySlice<B>[] = [];
  for (const s of slices.sort((a, b) => a.from - b.from)) {
    const last = merged.at(-1);
    if (last && last.booking === s.booking && Math.abs(last.to - s.from) < 1e-9) last.to = s.to;
    else merged.push({ ...s });
  }
  return merged;
}

/** CSS-Maske, die nur das Stück [from, to] einer Zelle sichtbar lässt. */
export function sliceMask(s: { axis: "vertical" | "diagonal"; from: number; to: number }): string {
  const angle = s.axis === "vertical" ? "90deg" : "135deg";
  // Kanten leicht überlappen lassen, damit zwischen zwei Stücken keine Haarlinie entsteht.
  const from = s.from <= 0 ? 0 : s.from - 0.5;
  const to = s.to >= 100 ? 100 : s.to + 0.5;
  return `linear-gradient(${angle}, transparent ${from}%, #000 ${from}%, #000 ${to}%, transparent ${to}%)`;
}
