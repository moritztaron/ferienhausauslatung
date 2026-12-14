// Eingabe-Validierung (nur im Worker verwendet).
import { z } from "zod";
import { diffDays, isISODate } from "./dates";
import { MAX_POLL_DAYS } from "./types";

const isoDate = z.string().refine(isISODate, "Ungültiges Datum");
const name = z.string().trim().min(1, "Bitte einen Namen angeben").max(40, "Name ist zu lang");
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Ungültige Farbe");

// ---------- Eingaben ----------

export const memberInput = z.object({
  name,
  color: hexColor,
  textColor: hexColor.nullable().optional(),
});

export const memberPatch = z.object({
  name: name.optional(),
  color: hexColor.optional(),
  /** null = zurück auf automatisch */
  textColor: hexColor.nullable().optional(),
  active: z.boolean().optional(),
});

export const bookingInput = z
  .object({
    memberId: z.number().int().positive(),
    startDate: isoDate,
    endDate: isoDate,
    status: z.enum(["tentative", "confirmed"]),
    persons: z.number().int().min(1).max(99),
    note: z.string().trim().max(500).default(""),
    actorId: z.number().int().positive().nullable().optional(),
  })
  .refine((b) => b.endDate > b.startDate, {
    message: "Die Abreise muss nach der Anreise liegen",
    path: ["endDate"],
  })
  .refine((b) => diffDays(b.startDate, b.endDate) <= 366, {
    message: "Ein Aufenthalt kann höchstens ein Jahr lang sein",
    path: ["endDate"],
  });

export const loginInput = z.object({ password: z.string().min(1).max(200) });

const pollFields = {
  title: z.string().trim().min(1, "Bitte einen Titel angeben").max(100),
  description: z.string().trim().max(1000).default(""),
  rangeStart: isoDate,
  rangeEnd: isoDate,
  desiredNights: z.number().int().min(1).max(60),
};

function checkPollRange(p: { rangeStart: string; rangeEnd: string }) {
  return p.rangeEnd > p.rangeStart && diffDays(p.rangeStart, p.rangeEnd) <= MAX_POLL_DAYS;
}
const pollRangeMessage = {
  message: `Der Zeitraum muss mindestens 2 und höchstens ${MAX_POLL_DAYS} Tage umfassen`,
  path: ["rangeEnd"],
};

export const pollInput = z
  .object({ ...pollFields, actorId: z.number().int().positive().nullable().optional() })
  .refine(checkPollRange, pollRangeMessage);

export const pollPatch = z
  .object({ ...pollFields, closed: z.boolean() })
  .partial()
  .refine((p) => !p.rangeStart || !p.rangeEnd || checkPollRange({ rangeStart: p.rangeStart, rangeEnd: p.rangeEnd }), pollRangeMessage);

export const participantInput = z.object({
  participantId: z.number().int().positive().nullable().optional(),
  name,
  answers: z.record(isoDate, z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])),
});
