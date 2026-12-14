import { memberInput, memberPatch } from "../../shared/schemas";
import { HttpError, createRouter, isUniqueViolation, parseId, readBody } from "../app";
import { requireFamily } from "../auth";
import { MEMBER_COLUMNS, toMember, type MemberRow } from "../db";

export const memberRoutes = createRouter();
memberRoutes.use("*", requireFamily);

memberRoutes.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT ${MEMBER_COLUMNS} FROM members ORDER BY active DESC, name COLLATE NOCASE`,
  ).all<MemberRow>();
  return c.json(results.map(toMember));
});

memberRoutes.post("/", async (c) => {
  const input = await readBody(c, memberInput);
  try {
    const row = await c.env.DB.prepare(`INSERT INTO members (name, color, text_color) VALUES (?, ?, ?) RETURNING ${MEMBER_COLUMNS}`)
      .bind(input.name, input.color, input.textColor ?? null)
      .first<MemberRow>();
    return c.json(toMember(row!), 201);
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, "Diesen Namen gibt es schon.");
    throw err;
  }
});

memberRoutes.patch("/:id", async (c) => {
  const id = parseId(c.req.param("id"));
  const input = await readBody(c, memberPatch);
  // textColor: fehlt = unverändert, null = zurück auf automatisch
  const setTextColor = input.textColor !== undefined;
  try {
    const row = await c.env.DB.prepare(
      `UPDATE members SET name = COALESCE(?2, name), color = COALESCE(?3, color), active = COALESCE(?4, active),
         text_color = CASE WHEN ?5 = 1 THEN ?6 ELSE text_color END
       WHERE id = ?1 RETURNING ${MEMBER_COLUMNS}`,
    )
      .bind(
        id,
        input.name ?? null,
        input.color ?? null,
        input.active === undefined ? null : input.active ? 1 : 0,
        setTextColor ? 1 : 0,
        input.textColor ?? null,
      )
      .first<MemberRow>();
    if (!row) throw new HttpError(404, "Mitglied nicht gefunden.");
    return c.json(toMember(row));
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, "Diesen Namen gibt es schon.");
    throw err;
  }
});
