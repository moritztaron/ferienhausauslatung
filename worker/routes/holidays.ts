import { diffDays, isISODate } from "../../shared/dates";
import { HttpError, createRouter } from "../app";
import { requireFamily } from "../auth";
import { holidaysBetween, refreshSchoolHolidays, schoolHolidayStatus } from "../schoolHolidays";

export const holidayRoutes = createRouter();
holidayRoutes.use("*", requireFamily);

holidayRoutes.get("/", async (c) => {
  const from = c.req.query("from");
  const to = c.req.query("to");
  if (!isISODate(from) || !isISODate(to) || to < from || diffDays(from, to) > 800) {
    throw new HttpError(400, "Ungültiger Zeitraum.");
  }
  return c.json(await holidaysBetween(c.env, from, to, c.executionCtx));
});

holidayRoutes.get("/status", async (c) => c.json(await schoolHolidayStatus(c.env)));

holidayRoutes.post("/refresh", async (c) => {
  try {
    await refreshSchoolHolidays(c.env);
  } catch (err) {
    throw new HttpError(502, `Die Schulferien konnten nicht geladen werden: ${(err as Error).message}`);
  }
  return c.json(await schoolHolidayStatus(c.env));
});
