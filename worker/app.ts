import type { Context } from "hono";
import { Hono } from "hono";
import type { z } from "zod";

export type AppEnv = { Bindings: Env };

export function createRouter() {
  return new Hono<AppEnv>();
}

export class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 429 | 500 | 502,
    message: string,
  ) {
    super(message);
  }
}

/** Liest den JSON-Body und prüft ihn gegen ein zod-Schema. */
export async function readBody<S extends z.ZodType>(c: Context<AppEnv>, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HttpError(400, "Ungültige Anfrage.");
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new HttpError(400, result.error.issues[0]?.message ?? "Ungültige Eingabe.");
  }
  return result.data;
}

export function parseId(value: string): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, "Nicht gefunden.");
  return id;
}

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Error && /UNIQUE constraint failed/i.test(err.message);
}
