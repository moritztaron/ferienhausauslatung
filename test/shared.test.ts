import { describe, expect, it } from "vitest";
import { addDays, bookingsOnDay, diffDays, eachDay, isISODate, nightsOverlap, occupiedNights, todayISO } from "../shared/dates";
import { easterSunday, nrwPublicHolidays, publicHolidaysBetween } from "../shared/publicHolidays";
import { suggestWindows } from "../shared/suggest";

describe("Datumslogik", () => {
  it("prüft ISO-Daten", () => {
    expect(isISODate("2026-02-28")).toBe(true);
    expect(isISODate("2026-02-30")).toBe(false);
    expect(isISODate("26-02-01")).toBe(false);
  });

  it("rechnet über Monats- und Jahresgrenzen", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(diffDays("2026-03-28", "2026-03-30")).toBe(2); // Zeitumstellung egal
    expect(eachDay("2026-01-30", "2026-02-02")).toEqual(["2026-01-30", "2026-01-31", "2026-02-01", "2026-02-02"]);
  });

  it("zählt Nächte: Abreisetag ist nicht belegt", () => {
    const nights = occupiedNights([{ startDate: "2026-07-10", endDate: "2026-07-13" }], "2026-07-01", "2026-07-31");
    expect([...nights]).toEqual(["2026-07-10", "2026-07-11", "2026-07-12"]);
    // Wechseltag: A reist am 13. ab, B am 13. an → keine Überschneidung
    expect(nightsOverlap("2026-07-10", "2026-07-13", "2026-07-13", "2026-07-15")).toBe(false);
    expect(nightsOverlap("2026-07-10", "2026-07-13", "2026-07-12", "2026-07-15")).toBe(true);
  });

  it("ordnet An-, Abreise- und volle Tage zu (29.01.–31.01.)", () => {
    const stay = { startDate: "2027-01-29", endDate: "2027-01-31" };
    const next = { startDate: "2027-01-31", endDate: "2027-02-02" };
    expect(bookingsOnDay([stay], "2027-01-28")).toEqual({ through: [], arrivals: [], departures: [] });
    expect(bookingsOnDay([stay], "2027-01-29")).toEqual({ through: [], arrivals: [stay], departures: [] });
    expect(bookingsOnDay([stay], "2027-01-30")).toEqual({ through: [stay], arrivals: [], departures: [] });
    // Abreisetag ist sichtbar – und am Wechseltag gleichzeitig Anreise des nächsten Aufenthalts
    expect(bookingsOnDay([stay, next], "2027-01-31")).toEqual({ through: [], arrivals: [next], departures: [stay] });
  });

  it("liefert das heutige Datum in deutscher Zeit", () => {
    expect(todayISO(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
});

describe("Feiertage NRW", () => {
  it("berechnet Ostern korrekt", () => {
    expect(easterSunday(2025)).toBe("2025-04-20");
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
    expect(easterSunday(2028)).toBe("2028-04-16");
  });

  it("enthält alle 11 Feiertage in NRW", () => {
    const h = nrwPublicHolidays(2026);
    expect(h).toHaveLength(11);
    expect(h.map((x) => x.date)).toEqual([
      "2026-01-01",
      "2026-04-03",
      "2026-04-06",
      "2026-05-01",
      "2026-05-14",
      "2026-05-25",
      "2026-06-04",
      "2026-10-03",
      "2026-11-01",
      "2026-12-25",
      "2026-12-26",
    ]);
  });

  it("filtert über Jahresgrenzen", () => {
    const h = publicHolidaysBetween("2026-12-20", "2027-01-10");
    expect(h.map((x) => x.name)).toEqual(["1. Weihnachtstag", "2. Weihnachtstag", "Neujahr"]);
  });
});

describe("Vorschläge", () => {
  const range = { rangeStart: "2026-06-01", rangeEnd: "2026-06-14" };

  it("schlägt nur freie Zeiträume vor und bevorzugt die meisten Zusagen", () => {
    const answers = (from: string, to: string, level: 0 | 1 | 2 | 3) =>
      Object.fromEntries(eachDay(from, to).map((d) => [d, level]));
    const result = suggestWindows({
      ...range,
      nights: 3,
      occupied: new Set(["2026-06-01", "2026-06-02"]),
      participants: [
        { id: 1, name: "Anna", answers: { ...answers("2026-06-01", "2026-06-14", 1), ...answers("2026-06-05", "2026-06-08", 3) } },
        { id: 2, name: "Ben", answers: { ...answers("2026-06-01", "2026-06-14", 0), ...answers("2026-06-04", "2026-06-09", 2) } },
      ],
    });
    expect(result[0]).toMatchObject({ start: "2026-06-05", end: "2026-06-08", nights: 3 });
    expect(result[0].counts).toMatchObject({ definitely: 1, probably: 1 });
    // Keine Vorschläge, die eine belegte Nacht enthalten
    for (const s of result) expect(s.start >= "2026-06-03").toBe(true);
    // Vorschläge überschneiden sich nicht
    for (let i = 0; i < result.length; i++)
      for (let j = i + 1; j < result.length; j++)
        expect(nightsOverlap(result[i].start, result[i].end, result[j].start, result[j].end)).toBe(false);
  });

  it("markiert fehlende Angaben als unklar", () => {
    const allYes = Object.fromEntries(eachDay(range.rangeStart, range.rangeEnd).map((d) => [d, 3 as const]));
    const [first] = suggestWindows({
      ...range,
      nights: 2,
      occupied: new Set(),
      participants: [
        { id: 1, name: "Anna", answers: allYes },
        { id: 2, name: "Ben", answers: { "2026-06-01": 3 } },
      ],
    });
    expect(first.fits.map((f) => f.level)).toEqual([3, null]);
  });

  it("schlägt keine Zeiträume vor, in denen niemand kann", () => {
    const allNo = Object.fromEntries(eachDay(range.rangeStart, range.rangeEnd).map((d) => [d, 0 as const]));
    expect(
      suggestWindows({ ...range, nights: 2, occupied: new Set(), participants: [{ id: 1, name: "Anna", answers: allNo }] }),
    ).toEqual([]);
    // Ohne Antworten: einfach freie Zeiträume
    expect(suggestWindows({ ...range, nights: 2, occupied: new Set(), participants: [] })).toHaveLength(5);
  });

  it("liefert nichts, wenn der Zeitraum zu kurz ist", () => {
    expect(suggestWindows({ ...range, nights: 30, occupied: new Set(), participants: [] })).toEqual([]);
  });
});
