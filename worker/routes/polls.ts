// Verwaltung der Umfragen – nur für die Familie.
import { pollInput, pollPatch } from "../../shared/schemas";
import { HttpError, createRouter, isUniqueViolation, parseId, readBody } from "../app";
import { randomPollPassword, randomSlug, requireFamily } from "../auth";
import { listPollSummaries, memberExists, pollById, pollSummaryById } from "../db";

export const pollRoutes = createRouter();
pollRoutes.use("*", requireFamily);

pollRoutes.get("/", async (c) => c.json(await listPollSummaries(c.env.DB)));

pollRoutes.post("/", async (c) => {
  const input = await readBody(c, pollInput);
  const actor = input.actorId && (await memberExists(c.env.DB, input.actorId)) ? input.actorId : null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const row = await c.env.DB.prepare(
        `INSERT INTO polls (slug, title, description, range_start, range_end, desired_nights, password, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
        .bind(
          randomSlug(),
          input.title,
          input.description,
          input.rangeStart,
          input.rangeEnd,
          input.desiredNights,
          randomPollPassword(),
          actor,
        )
        .first<{ id: number }>();
      return c.json(await pollSummaryById(c.env.DB, row!.id), 201);
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  throw new HttpError(500, "Umfrage konnte nicht angelegt werden.");
});

pollRoutes.patch("/:id", async (c) => {
  const id = parseId(c.req.param("id"));
  const input = await readBody(c, pollPatch);
  const poll = await pollById(c.env.DB, id);
  if (!poll) throw new HttpError(404, "Umfrage nicht gefunden.");
  const rangeStart = input.rangeStart ?? poll.range_start;
  const rangeEnd = input.rangeEnd ?? poll.range_end;
  if (rangeEnd <= rangeStart) throw new HttpError(400, "Das Ende muss nach dem Beginn liegen.");
  await c.env.DB.prepare(
    `UPDATE polls SET title = ?, description = ?, range_start = ?, range_end = ?, desired_nights = ?, closed = ?
     WHERE id = ?`,
  )
    .bind(
      input.title ?? poll.title,
      input.description ?? poll.description,
      rangeStart,
      rangeEnd,
      input.desiredNights ?? poll.desired_nights,
      input.closed === undefined ? poll.closed : input.closed ? 1 : 0,
      id,
    )
    .run();
  return c.json(await pollSummaryById(c.env.DB, id));
});

// Neues Passwort → alle bisherigen Gäste müssen es neu eingeben
pollRoutes.post("/:id/regenerate-password", async (c) => {
  const id = parseId(c.req.param("id"));
  const res = await c.env.DB.prepare("UPDATE polls SET password = ?, password_version = password_version + 1 WHERE id = ?")
    .bind(randomPollPassword(), id)
    .run();
  if (res.meta.changes === 0) throw new HttpError(404, "Umfrage nicht gefunden.");
  return c.json(await pollSummaryById(c.env.DB, id));
});

pollRoutes.delete("/:id", async (c) => {
  const id = parseId(c.req.param("id"));
  const res = await c.env.DB.prepare("DELETE FROM polls WHERE id = ?").bind(id).run();
  if (res.meta.changes === 0) throw new HttpError(404, "Umfrage nicht gefunden.");
  return c.json({ ok: true });
});
