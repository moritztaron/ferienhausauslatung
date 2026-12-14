import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Booking, BookingSaveResult, Member, PollSummary, PollView } from "../shared/types";
import { parseOpenHolidays, refreshSchoolHolidays } from "../worker/schoolHolidays";
import { api, cookieFrom, createMember, familyLogin } from "./helpers";

beforeEach(async () => {
  // Jeder Test startet mit leerer Datenbank
  for (const table of ["poll_answers", "poll_participants", "polls", "bookings", "members", "login_attempts", "school_holidays"]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  // Damit keine echte Ferien-API angefragt wird
  await env.DB.prepare(
    "INSERT INTO school_holidays (name, start_date, end_date, fetched_at) VALUES ('Sommerferien', '2026-07-20', '2026-09-01', ?)",
  )
    .bind(new Date().toISOString())
    .run();
});

describe("Familien-Login", () => {
  it("lehnt Zugriffe ohne Login ab", async () => {
    expect((await api("/api/bookings?from=2026-01-01&to=2026-02-01")).status).toBe(401);
    expect((await api("/api/polls")).status).toBe(401);
    expect((await api("/api/members")).status).toBe(401);
    const me = await (await api("/api/auth/me")).json();
    expect(me).toEqual({ family: false });
  });

  it("lehnt falsche Passwörter ab und akzeptiert das richtige", async () => {
    const wrong = await api("/api/auth/family", { method: "POST", body: { password: "falsch" } });
    expect(wrong.status).toBe(401);
    const cookie = await familyLogin();
    expect(cookie).toContain("fh_family=");
    const me = await (await api("/api/auth/me", { cookie })).json();
    expect(me).toEqual({ family: true });
  });

  it("setzt ein sicheres Cookie", async () => {
    const res = await api("/api/auth/family", { method: "POST", body: { password: "test-familie" } });
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/Secure/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
  });

  it("akzeptiert kein manipuliertes Cookie", async () => {
    const cookie = await familyLogin();
    const tampered = cookie.replace(/fh_family=([^.]+)\./, (_m, body: string) => `fh_family=${body}x.`);
    expect((await api("/api/members", { cookie: tampered })).status).toBe(401);
  });

  it("meldet alle ab, wenn das Passwort geändert wird", async () => {
    const cookie = await familyLogin();
    const original = env.FAMILY_PASSWORD;
    try {
      (env as { FAMILY_PASSWORD: string }).FAMILY_PASSWORD = "neues-passwort";
      expect((await api("/api/members", { cookie })).status).toBe(401);
    } finally {
      (env as { FAMILY_PASSWORD: string }).FAMILY_PASSWORD = original;
    }
    expect((await api("/api/members", { cookie })).status).toBe(200);
  });

  it("sperrt nach zu vielen Fehlversuchen", async () => {
    const headers = { "CF-Connecting-IP": "203.0.113.9" };
    for (let i = 0; i < 10; i++) {
      const r = await api("/api/auth/family", { method: "POST", body: { password: "x" }, headers });
      expect(r.status).toBe(401);
    }
    const blocked = await api("/api/auth/family", { method: "POST", body: { password: "test-familie" }, headers });
    expect(blocked.status).toBe(429);
    // Andere IP ist nicht betroffen
    const other = await api("/api/auth/family", {
      method: "POST",
      body: { password: "test-familie" },
      headers: { "CF-Connecting-IP": "203.0.113.10" },
    });
    expect(other.status).toBe(200);
  });

  it("lehnt schreibende Anfragen von fremden Seiten ab", async () => {
    const cookie = await familyLogin();
    const res = await api("/api/members", {
      method: "POST",
      body: { name: "Evil", color: "#000000" },
      cookie,
      headers: { Origin: "https://evil.example" },
    });
    expect(res.status).toBe(403);
  });
});

describe("Mitglieder und Aufenthalte", () => {
  it("legt Mitglieder an und verhindert doppelte Namen", async () => {
    const cookie = await familyLogin();
    await createMember(cookie, "Moritz");
    const dup = await api("/api/members", { method: "POST", body: { name: "moritz", color: "#000000" }, cookie });
    expect(dup.status).toBe(409);
  });

  it("speichert eine eigene Schriftfarbe und setzt sie auf automatisch zurück", async () => {
    const cookie = await familyLogin();
    const gelb = await createMember(cookie, "Gelb", "#fde047");
    const list = (await (await api("/api/members", { cookie })).json()) as Member[];
    expect(list.find((m) => m.id === gelb.id)?.textColor).toBeNull();

    const set = await api(`/api/members/${gelb.id}`, { method: "PATCH", cookie, body: { textColor: "#ffffff" } });
    expect(set.status).toBe(200);
    expect(((await set.json()) as Member).textColor).toBe("#ffffff");

    // Andere Änderungen lassen die Schriftfarbe unverändert
    const renamed = (await (await api(`/api/members/${gelb.id}`, { method: "PATCH", cookie, body: { name: "Gelbi" } })).json()) as Member;
    expect(renamed).toMatchObject({ name: "Gelbi", color: "#fde047", textColor: "#ffffff" });

    const booking = (await (
      await api("/api/bookings", {
        method: "POST",
        cookie,
        body: { memberId: gelb.id, startDate: "2026-08-01", endDate: "2026-08-03", status: "confirmed", persons: 1, actorId: gelb.id },
      })
    ).json()) as BookingSaveResult;
    expect(booking.booking).toMatchObject({ memberColor: "#fde047", memberTextColor: "#ffffff" });

    const reset = (await (await api(`/api/members/${gelb.id}`, { method: "PATCH", cookie, body: { textColor: null } })).json()) as Member;
    expect(reset.textColor).toBeNull();

    const invalid = await api(`/api/members/${gelb.id}`, { method: "PATCH", cookie, body: { textColor: "weiß" } });
    expect(invalid.status).toBe(400);
  });

  it("speichert Aufenthalte und meldet Überschneidungen", async () => {
    const cookie = await familyLogin();
    const anna = await createMember(cookie, "Anna");
    const ben = await createMember(cookie, "Ben");

    const first = await api("/api/bookings", {
      method: "POST",
      cookie,
      body: { memberId: anna.id, startDate: "2026-07-10", endDate: "2026-07-17", status: "confirmed", persons: 4, note: "Sommer", actorId: anna.id },
    });
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as BookingSaveResult;
    expect(firstBody.overlaps).toEqual([]);
    expect(firstBody.booking).toMatchObject({ memberName: "Anna", createdByName: "Anna", persons: 4 });

    // Wechseltag am 17. ist keine Überschneidung
    const adjacent = (await (
      await api("/api/bookings", {
        method: "POST",
        cookie,
        body: { memberId: ben.id, startDate: "2026-07-17", endDate: "2026-07-20", status: "tentative", persons: 2, actorId: ben.id },
      })
    ).json()) as BookingSaveResult;
    expect(adjacent.overlaps).toEqual([]);

    const overlapping = (await (
      await api("/api/bookings", {
        method: "POST",
        cookie,
        body: { memberId: ben.id, startDate: "2026-07-15", endDate: "2026-07-18", status: "tentative", persons: 2, actorId: ben.id },
      })
    ).json()) as BookingSaveResult;
    expect(overlapping.overlaps.map((b) => b.memberName).sort()).toEqual(["Anna", "Ben"]);

    const list = (await (await api("/api/bookings?from=2026-07-01&to=2026-08-01", { cookie })).json()) as Booking[];
    expect(list).toHaveLength(3);

    // Bearbeiten speichert, wer zuletzt geändert hat
    const edited = (await (
      await api(`/api/bookings/${firstBody.booking.id}`, {
        method: "PATCH",
        cookie,
        body: { memberId: anna.id, startDate: "2026-07-10", endDate: "2026-07-14", status: "confirmed", persons: 3, actorId: ben.id },
      })
    ).json()) as BookingSaveResult;
    expect(edited.booking).toMatchObject({ endDate: "2026-07-14", updatedByName: "Ben", createdByName: "Anna" });

    expect((await api(`/api/bookings/${firstBody.booking.id}`, { method: "DELETE", cookie })).status).toBe(200);
  });

  it("prüft die Eingaben", async () => {
    const cookie = await familyLogin();
    const anna = await createMember(cookie, "Anna");
    const res = await api("/api/bookings", {
      method: "POST",
      cookie,
      body: { memberId: anna.id, startDate: "2026-07-10", endDate: "2026-07-10", status: "confirmed", persons: 1 },
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain("Abreise");
  });
});

describe("Umfragen", () => {
  async function setup() {
    const cookie = await familyLogin();
    const anna = await createMember(cookie, "Anna Geheimname");
    await api("/api/bookings", {
      method: "POST",
      cookie,
      body: {
        memberId: anna.id,
        startDate: "2026-07-24",
        endDate: "2026-07-27",
        status: "tentative",
        persons: 5,
        note: "Geheime Notiz",
        actorId: anna.id,
      },
    });
    const pollRes = await api("/api/polls", {
      method: "POST",
      cookie,
      body: { title: "Segeltörn mit Freunden", rangeStart: "2026-07-20", rangeEnd: "2026-08-10", desiredNights: 3, actorId: anna.id },
    });
    expect(pollRes.status).toBe(201);
    const poll = (await pollRes.json()) as PollSummary;
    return { cookie, poll };
  }

  it("erstellt Umfragen mit Link-Kürzel und Passwort", async () => {
    const { poll, cookie } = await setup();
    expect(poll.slug).toMatch(/^[a-z2-9]{10}$/);
    expect(poll.password).toMatch(/^[a-z]+-[a-z]+-\d{2}$/);
    expect(poll.createdByName).toBe("Anna Geheimname");
    const list = (await (await api("/api/polls", { cookie })).json()) as PollSummary[];
    expect(list.map((p) => p.slug)).toContain(poll.slug);
  });

  it("verlangt das Umfrage-Passwort", async () => {
    const { poll } = await setup();
    expect((await api(`/api/p/${poll.slug}`)).status).toBe(401);
    const wrong = await api(`/api/p/${poll.slug}/auth`, { method: "POST", body: { password: "falsch" } });
    expect(wrong.status).toBe(401);
    expect((await api(`/api/p/doesnotexist`)).status).toBe(404);
  });

  it("zeigt Gästen nur belegt/frei – keine Namen oder Details der Familie", async () => {
    const { poll } = await setup();
    const auth = await api(`/api/p/${poll.slug}/auth`, { method: "POST", body: { password: ` ${poll.password.toUpperCase()} ` } });
    expect(auth.status).toBe(200);
    const guestCookie = cookieFrom(auth);

    const res = await api(`/api/p/${poll.slug}`, { cookie: guestCookie });
    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toContain("Anna");
    expect(raw).not.toContain("Geheim");
    expect(raw).not.toContain("tentative");
    expect(raw).not.toContain(poll.password);

    const view = JSON.parse(raw) as PollView;
    expect(view.viewer).toBe("guest");
    expect(view.occupied).toEqual(["2026-07-24", "2026-07-25", "2026-07-26"]);
    expect(view.holidays.school[0].name).toBe("Sommerferien");

    // Gäste kommen nicht an Familiendaten
    expect((await api("/api/bookings?from=2026-07-01&to=2026-08-01", { cookie: guestCookie })).status).toBe(401);
    expect((await api("/api/polls", { cookie: guestCookie })).status).toBe(401);
    expect((await api("/api/holidays?from=2026-07-01&to=2026-08-01", { cookie: guestCookie })).status).toBe(401);
  });

  it("Gast-Zugang gilt nur für die eigene Umfrage", async () => {
    const { poll, cookie } = await setup();
    const other = (await (
      await api("/api/polls", {
        method: "POST",
        cookie,
        body: { title: "Andere", rangeStart: "2026-09-01", rangeEnd: "2026-09-30", desiredNights: 2 },
      })
    ).json()) as PollSummary;
    const guestCookie = cookieFrom(await api(`/api/p/${poll.slug}/auth`, { method: "POST", body: { password: poll.password } }));
    expect((await api(`/api/p/${other.slug}`, { cookie: guestCookie })).status).toBe(401);
  });

  it("Gäste tragen sich ein, bearbeiten und sehen alle Antworten", async () => {
    const { poll, cookie } = await setup();
    const guestCookie = cookieFrom(await api(`/api/p/${poll.slug}/auth`, { method: "POST", body: { password: poll.password } }));

    const created = await api(`/api/p/${poll.slug}/participants`, {
      method: "PUT",
      cookie: guestCookie,
      body: { name: "Lena", answers: { "2026-07-28": 3, "2026-07-29": 2, "2026-07-30": 0 } },
    });
    expect(created.status).toBe(200);
    const lena = (await created.json()) as { id: number; answers: Record<string, number> };
    expect(lena.answers).toEqual({ "2026-07-28": 3, "2026-07-29": 2, "2026-07-30": 0 });

    // Gleicher Name nochmal als neuer Teilnehmer → Konflikt
    const dup = await api(`/api/p/${poll.slug}/participants`, {
      method: "PUT",
      cookie: guestCookie,
      body: { name: "lena", answers: {} },
    });
    expect(dup.status).toBe(409);

    // Bearbeiten ersetzt die Antworten
    const updated = (await (
      await api(`/api/p/${poll.slug}/participants`, {
        method: "PUT",
        cookie: guestCookie,
        body: { participantId: lena.id, name: "Lena", answers: { "2026-07-31": 1 } },
      })
    ).json()) as { answers: Record<string, number> };
    expect(updated.answers).toEqual({ "2026-07-31": 1 });

    // Tage außerhalb des Zeitraums werden abgelehnt
    const outside = await api(`/api/p/${poll.slug}/participants`, {
      method: "PUT",
      cookie: guestCookie,
      body: { participantId: lena.id, name: "Lena", answers: { "2026-12-24": 3 } },
    });
    expect(outside.status).toBe(400);

    // Gäste dürfen nicht löschen, Familie schon
    expect((await api(`/api/p/${poll.slug}/participants/${lena.id}`, { method: "DELETE", cookie: guestCookie })).status).toBe(403);

    const familyView = (await (await api(`/api/p/${poll.slug}`, { cookie })).json()) as PollView;
    expect(familyView.viewer).toBe("family");
    expect(familyView.participants.map((p) => p.name)).toEqual(["Lena"]);

    expect((await api(`/api/p/${poll.slug}/participants/${lena.id}`, { method: "DELETE", cookie })).status).toBe(200);
  });

  it("geschlossene Umfragen nehmen keine Gäste-Antworten mehr an", async () => {
    const { poll, cookie } = await setup();
    const guestCookie = cookieFrom(await api(`/api/p/${poll.slug}/auth`, { method: "POST", body: { password: poll.password } }));
    await api(`/api/polls/${poll.id}`, { method: "PATCH", cookie, body: { closed: true } });
    const res = await api(`/api/p/${poll.slug}/participants`, {
      method: "PUT",
      cookie: guestCookie,
      body: { name: "Tom", answers: {} },
    });
    expect(res.status).toBe(403);
  });

  it("neues Passwort sperrt alte Gäste-Zugänge", async () => {
    const { poll, cookie } = await setup();
    const guestCookie = cookieFrom(await api(`/api/p/${poll.slug}/auth`, { method: "POST", body: { password: poll.password } }));
    const updated = (await (await api(`/api/polls/${poll.id}/regenerate-password`, { method: "POST", cookie })).json()) as PollSummary;
    expect(updated.password).not.toBe(poll.password);
    expect((await api(`/api/p/${poll.slug}`, { cookie: guestCookie })).status).toBe(401);
  });

  it("löscht Umfragen samt Antworten", async () => {
    const { poll, cookie } = await setup();
    await api(`/api/p/${poll.slug}/participants`, { method: "PUT", cookie, body: { name: "Tom", answers: { "2026-07-21": 3 } } });
    expect((await api(`/api/polls/${poll.id}`, { method: "DELETE", cookie })).status).toBe(200);
    const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM poll_answers").first<{ n: number }>();
    expect(left?.n).toBe(0);
  });
});

describe("Schulferien", () => {
  const sample = [
    {
      id: "abc",
      startDate: "2026-03-30",
      endDate: "2026-04-11",
      type: "School",
      name: [
        { language: "EN", text: "Easter holidays" },
        { language: "DE", text: "Osterferien" },
      ],
      regionalScope: "Regional",
      temporalScope: "FullDay",
      nationwide: false,
      subdivisions: [{ code: "DE-NW", shortName: "NW" }],
    },
    { startDate: "kaputt", endDate: "2026-01-01", name: [] },
  ];

  it("liest die Antwort der OpenHolidays API", () => {
    expect(parseOpenHolidays(sample)).toEqual([{ name: "Osterferien", startDate: "2026-03-30", endDate: "2026-04-11" }]);
    expect(() => parseOpenHolidays({ error: "x" })).toThrow();
  });

  it("speichert neu geladene Ferien und behält alte Daten bei Fehlern", async () => {
    const fetcher = vi.fn(async (url: string) => {
      expect(url).toContain("subdivisionCode=DE-NW");
      return Response.json(sample);
    });
    const count = await refreshSchoolHolidays(env, fetcher, new Date("2026-05-01T00:00:00Z"));
    expect(count).toBe(1);
    expect(fetcher).toHaveBeenCalledTimes(4);

    const failing = async () => new Response("kaputt", { status: 503 });
    await expect(refreshSchoolHolidays(env, failing)).rejects.toThrow();
    const rows = await env.DB.prepare("SELECT name FROM school_holidays").all<{ name: string }>();
    expect(rows.results.map((r) => r.name)).toEqual(["Osterferien"]);
  });

  it("liefert Feiertage und Ferien an die Familie", async () => {
    const cookie = await familyLogin();
    const res = await api("/api/holidays?from=2026-07-01&to=2026-12-31", { cookie });
    const data = (await res.json()) as { public: Array<{ name: string }>; school: Array<{ name: string }> };
    expect(data.school.map((s) => s.name)).toEqual(["Sommerferien"]);
    expect(data.public.map((p) => p.name)).toContain("Tag der Deutschen Einheit");
  });
});
