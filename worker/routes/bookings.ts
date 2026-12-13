import { isISODate } from "../../shared/dates";
import { bookingInput } from "../../shared/schemas";
import { HttpError, createRouter, parseId, readBody } from "../app";
import { requireFamily } from "../auth";
import { bookingById, bookingsOverlapping, memberExists } from "../db";

export const bookingRoutes = createRouter();
bookingRoutes.use("*", requireFamily);

function readRange(from: string | undefined, to: string | undefined) {
  if (!isISODate(from) || !isISODate(to) || to < from) throw new HttpError(400, "Ungültiger Zeitraum.");
  return { from, to };
}

// Alle Aufenthalte, deren Nächte in [from, to) liegen
bookingRoutes.get("/", async (c) => {
  const { from, to } = readRange(c.req.query("from"), c.req.query("to"));
  return c.json(await bookingsOverlapping(c.env.DB, from, to));
});

// Für die Live-Warnung im Formular
bookingRoutes.get("/overlaps", async (c) => {
  const { from, to } = readRange(c.req.query("start"), c.req.query("end"));
  const exclude = Number(c.req.query("exclude") ?? 0) || undefined;
  return c.json(await bookingsOverlapping(c.env.DB, from, to, exclude));
});

async function validateMembers(db: D1Database, memberId: number, actorId: number | null | undefined) {
  if (!(await memberExists(db, memberId))) throw new HttpError(400, "Unbekanntes Familienmitglied.");
  if (actorId && !(await memberExists(db, actorId))) return null;
  return actorId ?? null;
}

bookingRoutes.post("/", async (c) => {
  const input = await readBody(c, bookingInput);
  const actor = await validateMembers(c.env.DB, input.memberId, input.actorId);
  const row = await c.env.DB.prepare(
    `INSERT INTO bookings (member_id, start_date, end_date, status, persons, note, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(input.memberId, input.startDate, input.endDate, input.status, input.persons, input.note, actor, actor)
    .first<{ id: number }>();
  const booking = await bookingById(c.env.DB, row!.id);
  const overlaps = await bookingsOverlapping(c.env.DB, input.startDate, input.endDate, row!.id);
  return c.json({ booking, overlaps }, 201);
});

bookingRoutes.patch("/:id", async (c) => {
  const id = parseId(c.req.param("id"));
  const input = await readBody(c, bookingInput);
  const actor = await validateMembers(c.env.DB, input.memberId, input.actorId);
  const res = await c.env.DB.prepare(
    `UPDATE bookings SET member_id = ?, start_date = ?, end_date = ?, status = ?, persons = ?, note = ?,
       updated_by = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ?`,
  )
    .bind(input.memberId, input.startDate, input.endDate, input.status, input.persons, input.note, actor, id)
    .run();
  if (res.meta.changes === 0) throw new HttpError(404, "Eintrag nicht gefunden.");
  const booking = await bookingById(c.env.DB, id);
  const overlaps = await bookingsOverlapping(c.env.DB, input.startDate, input.endDate, id);
  return c.json({ booking, overlaps });
});

bookingRoutes.delete("/:id", async (c) => {
  const id = parseId(c.req.param("id"));
  const res = await c.env.DB.prepare("DELETE FROM bookings WHERE id = ?").bind(id).run();
  if (res.meta.changes === 0) throw new HttpError(404, "Eintrag nicht gefunden.");
  return c.json({ ok: true });
});
