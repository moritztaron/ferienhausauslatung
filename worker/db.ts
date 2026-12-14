// Datenbankzugriffe, die von mehreren Routen gebraucht werden.
import type { Booking, Level, Member, Participant, PollSummary } from "../shared/types";

export interface MemberRow {
  id: number;
  name: string;
  color: string;
  text_color: string | null;
  active: number;
}

export const MEMBER_COLUMNS = "id, name, color, text_color, active";

export function toMember(r: MemberRow): Member {
  return { id: r.id, name: r.name, color: r.color, textColor: r.text_color, active: r.active === 1 };
}

interface BookingRow {
  id: number;
  member_id: number;
  member_name: string;
  member_color: string;
  member_text_color: string | null;
  start_date: string;
  end_date: string;
  status: "tentative" | "confirmed";
  persons: number;
  note: string;
  created_by_name: string | null;
  updated_by_name: string | null;
  created_at: string;
  updated_at: string;
}

const BOOKING_SELECT = `
  SELECT b.id, b.member_id, m.name AS member_name, m.color AS member_color, m.text_color AS member_text_color,
         b.start_date, b.end_date, b.status, b.persons, b.note,
         cb.name AS created_by_name, ub.name AS updated_by_name, b.created_at, b.updated_at
  FROM bookings b
  JOIN members m ON m.id = b.member_id
  LEFT JOIN members cb ON cb.id = b.created_by
  LEFT JOIN members ub ON ub.id = b.updated_by`;

function toBooking(r: BookingRow): Booking {
  return {
    id: r.id,
    memberId: r.member_id,
    memberName: r.member_name,
    memberColor: r.member_color,
    memberTextColor: r.member_text_color,
    startDate: r.start_date,
    endDate: r.end_date,
    status: r.status,
    persons: r.persons,
    note: r.note,
    createdByName: r.created_by_name,
    updatedByName: r.updated_by_name,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Alle Buchungen, deren Nächte sich mit [from, to) überschneiden. */
export async function bookingsOverlapping(db: D1Database, from: string, to: string, excludeId?: number) {
  const { results } = await db
    .prepare(`${BOOKING_SELECT} WHERE b.start_date < ?1 AND b.end_date > ?2 AND b.id != ?3 ORDER BY b.start_date, b.id`)
    .bind(to, from, excludeId ?? 0)
    .all<BookingRow>();
  return results.map(toBooking);
}

export async function bookingById(db: D1Database, id: number): Promise<Booking | null> {
  const row = await db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`).bind(id).first<BookingRow>();
  return row ? toBooking(row) : null;
}

/** Nur die Zeiträume (ohne Namen/Details) – für die Gästeansicht. */
export async function occupiedRanges(db: D1Database, from: string, to: string) {
  const { results } = await db
    .prepare("SELECT start_date AS startDate, end_date AS endDate FROM bookings WHERE start_date < ?1 AND end_date > ?2")
    .bind(to, from)
    .all<{ startDate: string; endDate: string }>();
  return results;
}

export async function memberExists(db: D1Database, id: number): Promise<boolean> {
  return !!(await db.prepare("SELECT 1 FROM members WHERE id = ?").bind(id).first());
}

// ---------- Umfragen ----------

export interface PollRow {
  id: number;
  slug: string;
  title: string;
  description: string;
  range_start: string;
  range_end: string;
  desired_nights: number;
  password: string;
  password_version: number;
  closed: number;
  created_by: number | null;
  created_at: string;
}

export async function pollBySlug(db: D1Database, slug: string): Promise<PollRow | null> {
  return db.prepare("SELECT * FROM polls WHERE slug = ?").bind(slug).first<PollRow>();
}

export async function pollById(db: D1Database, id: number): Promise<PollRow | null> {
  return db.prepare("SELECT * FROM polls WHERE id = ?").bind(id).first<PollRow>();
}

const POLL_SUMMARY_SELECT = `
  SELECT p.*, m.name AS created_by_name,
         (SELECT COUNT(*) FROM poll_participants pp WHERE pp.poll_id = p.id) AS participant_count
  FROM polls p LEFT JOIN members m ON m.id = p.created_by`;

type PollSummaryRow = PollRow & { created_by_name: string | null; participant_count: number };

function toPollSummary(r: PollSummaryRow): PollSummary {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    description: r.description,
    rangeStart: r.range_start,
    rangeEnd: r.range_end,
    desiredNights: r.desired_nights,
    password: r.password,
    closed: r.closed === 1,
    createdByName: r.created_by_name,
    createdAt: r.created_at,
    participantCount: r.participant_count,
  };
}

export async function listPollSummaries(db: D1Database): Promise<PollSummary[]> {
  const { results } = await db
    .prepare(`${POLL_SUMMARY_SELECT} ORDER BY p.closed ASC, p.created_at DESC`)
    .all<PollSummaryRow>();
  return results.map(toPollSummary);
}

export async function pollSummaryById(db: D1Database, id: number): Promise<PollSummary | null> {
  const row = await db.prepare(`${POLL_SUMMARY_SELECT} WHERE p.id = ?`).bind(id).first<PollSummaryRow>();
  return row ? toPollSummary(row) : null;
}

export async function pollParticipants(db: D1Database, poll: PollRow): Promise<Participant[]> {
  const [people, answers] = await db.batch<Record<string, unknown>>([
    db.prepare("SELECT id, name, updated_at FROM poll_participants WHERE poll_id = ? ORDER BY created_at, id").bind(poll.id),
    db
      .prepare(
        `SELECT a.participant_id, a.date, a.level FROM poll_answers a
         JOIN poll_participants pp ON pp.id = a.participant_id
         WHERE pp.poll_id = ?1 AND a.date >= ?2 AND a.date <= ?3`,
      )
      .bind(poll.id, poll.range_start, poll.range_end),
  ]);
  const byId = new Map<number, Participant>();
  for (const row of people.results as Array<{ id: number; name: string; updated_at: string }>) {
    byId.set(row.id, { id: row.id, name: row.name, answers: {}, updatedAt: row.updated_at });
  }
  for (const row of answers.results as Array<{ participant_id: number; date: string; level: Level }>) {
    const p = byId.get(row.participant_id);
    if (p) p.answers[row.date] = row.level;
  }
  return [...byId.values()];
}
