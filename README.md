# Alpino – Ferienhaus-Kalender

Gemeinsamer Belegungskalender für das Ferienhaus der Familie, gehostet auf Cloudflare unter **https://alpino.info**
(auch erreichbar über https://www.alpino.info).

## Was die Seite kann

**Familienbereich** (ein gemeinsamer Link, ein gemeinsames Passwort)

- Monats- und Jahresansicht mit allen Aufenthalten – jede Person hat eine eigene Farbe und Schriftfarbe
  (automatisch gut lesbar oder unter *Einstellungen* selbst gewählt). Geplante Aufenthalte sind schraffiert.
- Aufenthalt eintragen: im Kalender Anreisetag und Abreisetag antippen (oder „Eintragen“).
  Jeder Eintrag hat Status **geplant/unsicher** oder **fest**, Personenzahl und Notiz.
- Überschneidungen sind erlaubt, werden aber beim Eintragen deutlich angezeigt.
  An- und Abreise am selben Tag (Wechseltag) gilt nicht als Überschneidung.
- **Gesetzliche Feiertage NRW** (rot) und **Schulferien NRW** (blau) im Kalender.
- Liste aller kommenden Aufenthalte.
- Nach dem Login wählt man einmal seinen Namen („Wer bist du?“) – das Gerät merkt sich das.
  Alle dürfen alles bearbeiten; gespeichert wird, wer zuletzt geändert hat.

**Gäste-Umfragen** (für Reisen mit Freunden)

- Jedes Familienmitglied kann Umfragen für einen Zeitraum erstellen, alle sehen alle Umfragen.
- Jede Umfrage hat einen **eigenen Link** und ein **eigenes Passwort** (automatisch erzeugt, z. B. `sonne-anker-47`).
- Gäste sehen nur, ob das Haus **belegt oder frei** ist – nie von wem, keine Notizen.
- Gäste markieren pro Tag: *auf keinen Fall / vielleicht / wahrscheinlich / auf jeden Fall*.
- Alle sehen die Antworten aller (wie bei Doodle) und eine automatische Liste der **besten Zeiträume**
  für die gewünschte Anzahl Nächte (nur Zeiträume, in denen das Haus frei ist).
- Familie kann einen Vorschlag mit einem Klick als Aufenthalt übernehmen, die Umfrage schließen,
  das Passwort erneuern oder Antworten löschen.

## Technik in Kürze

| Teil | Technik |
| --- | --- |
| Hosting | Ein Cloudflare Worker (Free-Plan reicht) mit statischen Dateien |
| Datenbank | Cloudflare D1 (SQLite) – Schema in `migrations/` |
| Backend | [Hono](https://hono.dev) unter `/api/*` (`worker/`) |
| Frontend | React + Vite + Tailwind (`src/`) |
| Gemeinsamer Code | Datumslogik, Feiertage, Vorschlagsalgorithmus (`shared/`) |
| Schulferien | [OpenHolidays API](https://www.openholidaysapi.org), wöchentlich per Cron aktualisiert und in D1 zwischengespeichert |
| Feiertage | werden lokal berechnet (Osterformel) |

## Einmalige Einrichtung auf Cloudflare – nur im Browser (empfohlen)

Kein Programm nötig, alles passiert auf github.com und dash.cloudflare.com.

1. **Datenbank anlegen:** Cloudflare-Dashboard → *Storage & Databases* → *D1 SQL Database* → *Create Database*.
   Name: `ferienhaus`, Location: *Western Europe*. Danach die angezeigte **Database ID** kopieren.
2. **ID eintragen:** Auf GitHub `wrangler.jsonc` öffnen → Stift-Symbol (*Edit*) → `HIER-DATABASE-ID-EINTRAGEN`
   durch die kopierte ID ersetzen (Anführungszeichen bleiben stehen) → *Commit changes*.
3. **Worker aus GitHub anlegen:** Cloudflare-Dashboard → *Workers & Pages* → *Create* → *Import a repository* →
   GitHub verbinden → Repository `ferienhausauslatung` wählen. Einstellungen:
   - Project name: `ferienhaus` (muss genau so heißen)
   - Build command: `npm run build`
   - Deploy command: `npm run deploy:cf`

   → *Deploy*. Der erste Durchlauf dauert 1–3 Minuten.
4. **Passwörter setzen:** *Workers & Pages* → `ferienhaus` → *Settings* → *Variables and Secrets* → *Add*,
   Typ jeweils **Secret**:
   - `FAMILY_PASSWORD` – das Familien-Passwort
   - `SESSION_SECRET` – eine lange, zufällige Zeichenfolge (mind. 16 Zeichen, z. B. aus dem Passwort-Manager),
     die niemand kennen muss
5. **Fertig:** https://alpino.info öffnen und mit dem Familien-Passwort anmelden.

Wenn etwas hakt:
- Build schlägt bei `d1 migrations` fehl (fehlende Berechtigung): Im D1-Dashboard die Datenbank `ferienhaus` →
  *Console* öffnen, den Inhalt von `migrations/0001_init.sql` einfügen und ausführen. Dann in den Build-Einstellungen
  den Deploy command auf `npx wrangler deploy` ändern und neu deployen.
- Domain lädt nicht: Beim ersten Mal braucht Cloudflare einige Minuten für DNS und Zertifikat. Hilft das nicht:
  *Workers & Pages* → `ferienhaus` → *Settings* → *Domains & Routes* → *Add* → *Custom domain* → `alpino.info`
  (bzw. `www.alpino.info`).

Danach wird jeder Push auf `main` automatisch veröffentlicht.

## Alternative: Einrichtung über das Terminal

Voraussetzungen: [Node.js](https://nodejs.org) 22 oder neuer, ein (kostenloses) Cloudflare-Konto und die Domain
`alpino.info` als Zone im selben Cloudflare-Konto (beim Kauf über Cloudflare Registrar ist das automatisch so).

```bash
git clone https://github.com/moritztaron/ferienhausauslatung.git
```

```bash
cd ferienhausauslatung && npm install
```

1. **Bei Cloudflare anmelden**

   ```bash
   npx wrangler login
   ```

2. **Datenbank anlegen** (`weur` = Westeuropa)

   ```bash
   npx wrangler d1 create ferienhaus --location weur
   ```

   Die angezeigte `database_id` in `wrangler.jsonc` bei `"HIER-DATABASE-ID-EINTRAGEN"` eintragen und committen.

3. **Passwörter setzen** (werden verschlüsselt bei Cloudflare gespeichert, nicht im Code)

   ```bash
   npx wrangler secret put FAMILY_PASSWORD
   ```

   Das ist das Passwort, das alle Familienmitglieder bekommen.

   ```bash
   openssl rand -base64 32
   ```

   ```bash
   npx wrangler secret put SESSION_SECRET
   ```

   Für `SESSION_SECRET` den eben erzeugten Zufallswert einfügen (mindestens 16 Zeichen, niemandem sagen).
   Falls Wrangler fragt, ob der Worker `ferienhaus` angelegt werden soll: mit Ja bestätigen.

4. **Veröffentlichen** – baut die Seite, richtet die Datenbank-Tabellen ein und lädt alles hoch:

   ```bash
   npm run deploy
   ```

   Die Domains `alpino.info` und `www.alpino.info` sind in `wrangler.jsonc` als *Custom Domains* eingetragen und
   werden dabei automatisch verknüpft (DNS-Eintrag und Zertifikat legt Cloudflare selbst an – das kann beim ersten
   Mal einige Minuten dauern).

5. **Fertig:** https://alpino.info öffnen, mit dem Familien-Passwort anmelden und als Erstes die Namen der
   Familienmitglieder anlegen (bei „Wer bist du?“ oder unter *Einstellungen*).

Optional lässt sich danach unter *Workers & Pages* → `ferienhaus` → *Settings* → *Builds* das GitHub-Repository
verbinden (Build command `npm run build`, Deploy command `npm run deploy:cf`), damit jeder Push automatisch
veröffentlicht wird.

## Im Alltag

- **Familien-Passwort ändern:** Cloudflare-Dashboard → *Workers & Pages* → `ferienhaus` → *Settings* →
  *Variables and Secrets* → `FAMILY_PASSWORD` bearbeiten (oder erneut `npx wrangler secret put FAMILY_PASSWORD`).
  Danach sind alle Geräte abgemeldet.
- **Umfrage-Passwort ändern:** in der Umfrage auf „Neues Passwort“ – alte Gäste-Zugänge sind dann ungültig.
- **Name der Seite** („Alpino“) steht in `src/lib/config.ts`.
- **Schulferien** werden jeden Montag automatisch aktualisiert. Unter *Einstellungen* sieht man den Stand
  und kann sie manuell neu laden.

## Sicherheit & Datenschutz

- Login per HttpOnly-/Secure-Cookie, signiert mit `SESSION_SECRET`. Passwortvergleich zeitkonstant.
- Nach 10 falschen Passwörtern innerhalb von 15 Minuten wird die IP für diesen Bereich kurz gesperrt.
- Gäste-Zugänge gelten nur für die jeweilige Umfrage. Die Gäste-Schnittstelle liefert für die Belegung
  ausschließlich belegte Daten (ohne Namen, Notizen, Status) – das ist durch Tests abgesichert.
- Suchmaschinen werden ausgesperrt (`robots.txt`, `noindex`), strenge Sicherheits-Header (`public/_headers`).

## Lokale Entwicklung

```bash
cp .dev.vars.example .dev.vars
```

```bash
npm run db:migrate:local
```

```bash
npm run dev
```

Die Seite läuft dann unter http://localhost:5173 (Familien-Passwort lokal: `familie`, siehe `.dev.vars`).

```bash
npm run check
```

Führt Typprüfung, Tests (Vitest im echten Workers-Runtime mit lokaler D1) und den Produktions-Build aus.

### Projektstruktur

```
migrations/         Datenbankschema (D1)
worker/             API (Hono): Login, Aufenthalte, Mitglieder, Umfragen, Ferien
shared/             Datumslogik, Feiertage NRW, Vorschlagsalgorithmus, Typen, Validierung
src/                React-Oberfläche (pages/ = Seiten, components/ = Bausteine)
public/             Icons, Manifest, robots.txt, Sicherheits-Header
test/               Tests für API und gemeinsame Logik
```

### Datenbank ändern

Neue Datei `migrations/0002_….sql` anlegen. `npm run deploy` (bzw. der automatische Deploy) wendet sie an.
