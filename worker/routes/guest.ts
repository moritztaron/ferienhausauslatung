// Umfrage-Ansicht unter /api/p/:slug – erreichbar mit Umfrage-Passwort oder Familien-Login.
// WICHTIG: Hier werden niemals Namen, Notizen oder Details von Familien-Einträgen ausgegeben,
// sondern nur, welche Nächte belegt sind.
import type { Context } from "hono";
import { addDays, occupiedNights } from "../../shared/dates";
import { loginInput, participantInput } from "../../shared/schemas";
import type { PollView } from "../../shared/types";
import { type AppEnv, HttpError, createRouter, isUniqueViolation, parseId, readBody } from "../app";
import {
  clearFailedLogins,
  hasPollAccess,
  isFamily,
  isRateLimited,
  issuePollCookie,
  recordFailedLogin,
  safeEqual,
} from "../auth";
import { occupiedRanges, pollBySlug, pollParticipants, type PollRow } from "../db";
import { holidaysBetween } from "../schoolHolidays";

export const guestRoutes = createRouter();

async function loadPoll(c: Context<AppEnv>): Promise<PollRow> {
  const poll = await pollBySlug(c.env.DB, c.req.param("slug") ?? "");
  if (!poll) throw new HttpError(404, "Diese Umfrage gibt es nicht (mehr).");
  return poll;
}

async function viewerOf(c: Context<AppEnv>, poll: PollRow): Promise<"family" | "guest" | null> {
  if (await isFamily(c)) return "family";
  if (await hasPollAccess(c, poll)) return "guest";
  return null;
}

guestRoutes.post("/:slug/auth", async (c) => {
  const poll = await loadPoll(c);
  const scope = `poll:${poll.id}`;
  if (await isRateLimited(c, scope)) {
    throw new HttpError(429, "Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.");
  }
  const { password } = await readBody(c, loginInput);
  if (!(await safeEqual(password.trim().toLowerCase(), poll.password.toLowerCase()))) {
    await recordFailedLogin(c, scope);
    throw new HttpError(401, "Das Passwort stimmt nicht.");
  }
  await clearFailedLogins(c, scope);
  await issuePollCookie(c, poll);
  return c.json({ ok: true });
});

guestRoutes.get("/:slug", async (c) => {
  const poll = await loadPoll(c);
  const viewer = await viewerOf(c, poll);
  if (!viewer) throw new HttpError(401, "Bitte das Passwort der Umfrage eingeben.");

  const [participants, ranges, holidays] = await Promise.all([
    pollParticipants(c.env.DB, poll),
    occupiedRanges(c.env.DB, poll.range_start, addDays(poll.range_end, 1)),
    holidaysBetween(c.env, poll.range_start, poll.range_end, c.executionCtx),
  ]);
  const occupied = [...occupiedNights(ranges, poll.range_start, poll.range_end)].sort();

  const view: PollView = {
    viewer,
    poll: {
      slug: poll.slug,
      title: poll.title,
      description: poll.description,
      rangeStart: poll.range_start,
      rangeEnd: poll.range_end,
      desiredNights: poll.desired_nights,
      closed: poll.closed === 1,
    },
    participants,
    occupied,
    holidays,
  };
  return c.json(view);
});

guestRoutes.put("/:slug/participants", async (c) => {
  const poll = await loadPoll(c);
  const viewer = await viewerOf(c, poll);
  if (!viewer) throw new HttpError(401, "Bitte das Passwort der Umfrage eingeben.");
  if (poll.closed === 1 && viewer === "guest") throw new HttpError(403, "Diese Umfrage ist bereits geschlossen.");

  const input = await readBody(c, participantInput);
  const answers = Object.entries(input.answers);
  if (answers.some(([date]) => date < poll.range_start || date > poll.range_end)) {
    throw new HttpError(400, "Einige Tage liegen außerhalb des Umfrage-Zeitraums.");
  }

  const db = c.env.DB;
  let participantId: number;
  try {
    if (input.participantId) {
      const res = await db
        .prepare(
          `UPDATE poll_participants SET name = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ? AND poll_id = ?`,
        )
        .bind(input.name, input.participantId, poll.id)
        .run();
      if (res.meta.changes === 0) throw new HttpError(404, "Dieser Eintrag wurde inzwischen gelöscht.");
      participantId = input.participantId;
    } else {
      const row = await db
        .prepare("INSERT INTO poll_participants (poll_id, name) VALUES (?, ?) RETURNING id")
        .bind(poll.id, input.name)
        .first<{ id: number }>();
      participantId = row!.id;
    }
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new HttpError(409, "Diesen Namen gibt es in der Umfrage schon. Wähle ihn oben aus der Liste aus.");
    }
    throw err;
  }

  // Antworten komplett ersetzen (in einer Transaktion)
  const statements = [db.prepare("DELETE FROM poll_answers WHERE participant_id = ?").bind(participantId)];
  const CHUNK = 30;
  for (let i = 0; i < answers.length; i += CHUNK) {
    const chunk = answers.slice(i, i + CHUNK);
    statements.push(
      db
        .prepare(`INSERT INTO poll_answers (participant_id, date, level) VALUES ${chunk.map(() => "(?, ?, ?)").join(", ")}`)
        .bind(...chunk.flatMap(([date, level]) => [participantId, date, level])),
    );
  }
  await db.batch(statements);

  const participants = await pollParticipants(db, poll);
  return c.json(participants.find((p) => p.id === participantId));
});

guestRoutes.delete("/:slug/participants/:id", async (c) => {
  const poll = await loadPoll(c);
  if (!(await isFamily(c))) throw new HttpError(403, "Nur die Familie kann Einträge löschen.");
  const id = parseId(c.req.param("id"));
  const res = await c.env.DB.prepare("DELETE FROM poll_participants WHERE id = ? AND poll_id = ?").bind(id, poll.id).run();
  if (res.meta.changes === 0) throw new HttpError(404, "Eintrag nicht gefunden.");
  return c.json({ ok: true });
});
