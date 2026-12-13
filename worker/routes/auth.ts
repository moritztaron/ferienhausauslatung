import { loginInput } from "../../shared/schemas";
import { HttpError, createRouter, readBody } from "../app";
import {
  clearFailedLogins,
  clearFamilyCookie,
  isFamily,
  isRateLimited,
  issueFamilyCookie,
  recordFailedLogin,
  safeEqual,
} from "../auth";

export const authRoutes = createRouter();

authRoutes.post("/family", async (c) => {
  if (!c.env.FAMILY_PASSWORD) throw new HttpError(500, "Das Familien-Passwort ist noch nicht eingerichtet.");
  if (await isRateLimited(c, "family")) {
    throw new HttpError(429, "Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.");
  }
  const { password } = await readBody(c, loginInput);
  if (!(await safeEqual(password.trim(), c.env.FAMILY_PASSWORD.trim()))) {
    await recordFailedLogin(c, "family");
    throw new HttpError(401, "Das Passwort stimmt nicht.");
  }
  await clearFailedLogins(c, "family");
  await issueFamilyCookie(c);
  return c.json({ ok: true });
});

authRoutes.post("/logout", (c) => {
  clearFamilyCookie(c);
  return c.json({ ok: true });
});

authRoutes.get("/me", async (c) => c.json({ family: await isFamily(c) }));
