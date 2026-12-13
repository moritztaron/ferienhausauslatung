// Bindings und Secrets des Workers (siehe wrangler.jsonc).
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    /** Gemeinsames Passwort der Familie (Secret). */
    FAMILY_PASSWORD: string;
    /** Langer Zufallswert zum Signieren der Login-Cookies (Secret). */
    SESSION_SECRET: string;
    /** Nur in Tests gesetzt. */
    TEST_MIGRATIONS?: Array<{ name: string; queries: string[] }>;
  }
}

type Env = Cloudflare.Env;
