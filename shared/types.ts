// Gemeinsame Typen und Konstanten für Frontend und Worker (ohne zod, damit das Frontend klein bleibt).

export type Level = 0 | 1 | 2 | 3;

export const LEVELS: ReadonlyArray<{ value: Level; label: string; short: string }> = [
  { value: 0, label: "Auf keinen Fall", short: "Nein" },
  { value: 1, label: "Vielleicht", short: "Vielleicht" },
  { value: 2, label: "Wahrscheinlich", short: "Wahrsch." },
  { value: 3, label: "Auf jeden Fall", short: "Ja" },
];

export const MAX_POLL_DAYS = 400;

export const MEMBER_COLORS = [
  "#2563eb",
  "#db2777",
  "#16a34a",
  "#ea580c",
  "#7c3aed",
  "#0891b2",
  "#ca8a04",
  "#dc2626",
  "#4f46e5",
  "#059669",
  "#9333ea",
  "#64748b",
];

// ---------- Antworten der API ----------

export interface Member {
  id: number;
  name: string;
  color: string;
  /** Schriftfarbe auf der Personenfarbe; null = automatisch. */
  textColor: string | null;
  active: boolean;
}

export type BookingStatus = "tentative" | "confirmed";

export interface Booking {
  id: number;
  memberId: number;
  memberName: string;
  memberColor: string;
  memberTextColor: string | null;
  startDate: string;
  endDate: string;
  status: BookingStatus;
  persons: number;
  note: string;
  createdByName: string | null;
  updatedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookingSaveResult {
  booking: Booking;
  overlaps: Booking[];
}

export interface PollSummary {
  id: number;
  slug: string;
  title: string;
  description: string;
  rangeStart: string;
  rangeEnd: string;
  desiredNights: number;
  password: string;
  closed: boolean;
  createdByName: string | null;
  createdAt: string;
  participantCount: number;
}

export interface Participant {
  id: number;
  name: string;
  answers: Record<string, Level>;
  updatedAt: string;
}

export interface SchoolHoliday {
  name: string;
  /** erster Ferientag */
  startDate: string;
  /** letzter Ferientag (inklusive) */
  endDate: string;
}

export interface HolidayData {
  public: Array<{ date: string; name: string }>;
  school: SchoolHoliday[];
}

/** Was Gäste (und Familie) in einer Umfrage sehen. Enthält bewusst keine Namen der Familie. */
export interface PollView {
  viewer: "family" | "guest";
  poll: {
    slug: string;
    title: string;
    description: string;
    rangeStart: string;
    rangeEnd: string;
    desiredNights: number;
    closed: boolean;
  };
  participants: Participant[];
  /** Belegte Nächte im Zeitraum (nur das Datum, sonst nichts) */
  occupied: string[];
  holidays: HolidayData;
}

export interface HolidayStatus {
  count: number;
  lastFetched: string | null;
  firstDate: string | null;
  lastDate: string | null;
}
