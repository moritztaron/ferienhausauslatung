import { memberInput, memberPatch } from "../../shared/schemas";
import { HttpError, createRouter, isUniqueViolation, parseId, readBody } from "../app";
import { requireFamily } from "../auth";
import { toMember } from "../db";

export const memberRoutes = createRouter();
memberRoutes.use("*", requireFamily);

memberRoutes.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, name, color, active FROM members ORDER BY active DESC, name COLLATE NOCASE",
  ).all<{ id: number; name: string; color: string; active: number }>();
  return c.json(results.map(toMember));
});

memberRoutes.post("/", async (c) => {
  const input = await readBody(c, memberInput);
  try {
    const row = await c.env.DB.prepare("INSERT INTO members (name, color) VALUES (?, ?) RETURNING id, name, color, active")
      .bind(input.name, input.color)
      .first<{ id: number; name: string; color: string; active: number }>();
    return c.json(toMember(row!), 201);
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, "Diesen Namen gibt es schon.");
    throw err;
  }
});

memberRoutes.patch("/:id", async (c) => {
  const id = parseId(c.req.param("id"));
  const input = await readBody(c, memberPatch);
  try {
    const row = await c.env.DB.prepare(
      `UPDATE members SET name = COALESCE(?2, name), color = COALESCE(?3, color), active = COALESCE(?4, active)
       WHERE id = ?1 RETURNING id, name, color, active`,
    )
      .bind(id, input.name ?? null, input.color ?? null, input.active === undefined ? null : input.active ? 1 : 0)
      .first<{ id: number; name: string; color: string; active: number }>();
    if (!row) throw new HttpError(404, "Mitglied nicht gefunden.");
    return c.json(toMember(row));
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, "Diesen Namen gibt es schon.");
    throw err;
  }
});
