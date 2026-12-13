import { Hono } from "hono";
import { type AppEnv, HttpError } from "./app";
import { cleanupLoginAttempts } from "./auth";
import { authRoutes } from "./routes/auth";
import { bookingRoutes } from "./routes/bookings";
import { guestRoutes } from "./routes/guest";
import { holidayRoutes } from "./routes/holidays";
import { memberRoutes } from "./routes/members";
import { pollRoutes } from "./routes/polls";
import { refreshSchoolHolidays } from "./schoolHolidays";

const app = new Hono<AppEnv>().basePath("/api");

app.use("*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "same-origin");
});

// Einfacher CSRF-Schutz: Schreibende Anfragen müssen von der eigenen Seite kommen.
app.use("*", async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("Origin");
    if (origin && origin !== new URL(c.req.url).origin) {
      return c.json({ error: "Anfrage von fremder Seite abgelehnt." }, 403);
    }
  }
  await next();
});

app.route("/auth", authRoutes);
app.route("/members", memberRoutes);
app.route("/bookings", bookingRoutes);
app.route("/polls", pollRoutes);
app.route("/p", guestRoutes);
app.route("/holidays", holidayRoutes);

app.notFound((c) => c.json({ error: "Nicht gefunden." }, 404));

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: "Interner Fehler. Bitte später erneut versuchen." }, 500);
});

export default {
  fetch: app.fetch,
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      Promise.allSettled([
        refreshSchoolHolidays(env).then((n) => console.log(`Schulferien aktualisiert: ${n} Einträge`)),
        cleanupLoginAttempts(env),
      ]).then((results) => {
        for (const r of results) if (r.status === "rejected") console.error(r.reason);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
