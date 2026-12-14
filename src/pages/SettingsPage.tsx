import { useState, type FormEvent } from "react";
import { memberTextColor } from "../../shared/colors";
import type { HolidayStatus, Member } from "../../shared/types";
import { nextColor } from "../components/MemberPicker";
import { Button, Card, ErrorBox, inputClass } from "../components/ui";
import { api, errorMessage } from "../lib/api";
import { useFamily } from "../lib/family";
import { fmt, fmtTimestamp } from "../lib/format";
import { useApi } from "../lib/useApi";

function MemberRow({ member, onChanged }: { member: Member; onChanged(): Promise<void> }) {
  const [name, setName] = useState(member.name);
  const [color, setColor] = useState(member.color);
  /** null = Schriftfarbe automatisch */
  const [textColor, setTextColor] = useState<string | null>(member.textColor);
  const [error, setError] = useState("");
  const changed = name !== member.name || color !== member.color || textColor !== member.textColor;
  const effectiveText = memberTextColor(color, textColor);

  async function patch(body: Partial<Member>) {
    setError("");
    try {
      await api.patch(`/api/members/${member.id}`, body);
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <li className="space-y-2 py-3">
      <div className="flex items-center gap-2">
        <input
          className={`${inputClass} ${member.active ? "" : "text-stone-400"}`}
          value={name}
          maxLength={40}
          aria-label={`Name von ${member.name}`}
          onChange={(e) => setName(e.target.value)}
        />
        {changed && (
          <Button onClick={() => patch({ name, color, textColor })} disabled={!name.trim()}>
            Speichern
          </Button>
        )}
        <Button variant="ghost" className="shrink-0 text-xs" onClick={() => patch({ active: !member.active })}>
          {member.active ? "Ausblenden" : "Aktivieren"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-stone-600">
        <label className="flex cursor-pointer items-center gap-1.5">
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-8 w-9 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
            aria-label={`Farbe von ${member.name}`}
          />
          Farbe
        </label>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input
            type="color"
            value={effectiveText}
            onChange={(e) => setTextColor(e.target.value)}
            className="h-8 w-9 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
            aria-label={`Schriftfarbe von ${member.name}`}
          />
          Schrift
        </label>
        {textColor === null ? (
          <span className="text-xs text-stone-400">automatisch</span>
        ) : (
          <button type="button" className="text-xs font-medium text-teal-700 underline" onClick={() => setTextColor(null)}>
            Automatisch
          </button>
        )}
        <span
          className="ml-auto max-w-[10rem] truncate rounded-full px-2.5 py-1 text-[11px] leading-none font-semibold"
          style={{ backgroundColor: color, color: effectiveText }}
          title="Vorschau im Kalender"
          data-testid={`vorschau-${member.id}`}
        >
          {name.trim() || member.name} · 3
        </span>
      </div>
      <ErrorBox>{error}</ErrorBox>
    </li>
  );
}

export function SettingsPage() {
  const { members, me, setMe, reloadMembers } = useFamily();
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");
  const status = useApi<HolidayStatus>("/api/holidays/status");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");

  async function addMember(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api.post("/api/members", { name: newName, color: nextColor(members) });
      setNewName("");
      await reloadMembers();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function refreshHolidays() {
    setRefreshing(true);
    setRefreshError("");
    try {
      await api.post("/api/holidays/refresh");
      status.reload();
    } catch (err) {
      setRefreshError(errorMessage(err));
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-semibold">Einstellungen</h1>

      <Card>
        <h2 className="mb-1 text-lg font-semibold">Familienmitglieder</h2>
        <p className="mb-2 text-sm text-stone-600">
          Farbe und Schriftfarbe bestimmen, wie die Aufenthalte im Kalender aussehen. Ausgeblendete Personen erscheinen nicht mehr in der
          Auswahl, ihre Einträge bleiben erhalten.
        </p>
        <ul className="divide-y divide-stone-100">
          {members.map((m) => (
            <MemberRow key={`${m.id}-${m.name}-${m.color}-${m.textColor}-${m.active}`} member={m} onChanged={reloadMembers} />
          ))}
        </ul>
        <form onSubmit={addMember} className="mt-3 flex gap-2">
          <input className={inputClass} placeholder="Neuer Name" value={newName} maxLength={40} onChange={(e) => setNewName(e.target.value)} />
          <Button type="submit" disabled={!newName.trim()}>
            Hinzufügen
          </Button>
        </form>
        <div className="mt-2">
          <ErrorBox>{error}</ErrorBox>
        </div>
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-semibold">Dieses Gerät</h2>
        <p className="text-sm text-stone-600">
          Du bist hier als <strong>{me?.name ?? "–"}</strong> unterwegs.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setMe(null)}>
            Person wechseln
          </Button>
          <Button
            variant="secondary"
            onClick={async () => {
              await api.post("/api/auth/logout");
              location.href = "/";
            }}
          >
            Abmelden
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-semibold">Feiertage & Schulferien NRW</h2>
        <p className="text-sm text-stone-600">
          Feiertage werden automatisch berechnet. Schulferien kommen aus der freien OpenHolidays-Datenbank und werden wöchentlich aktualisiert.
        </p>
        {status.data && (
          <p className="mt-2 text-sm">
            {status.data.count > 0 ? (
              <>
                {status.data.count} Ferienabschnitte von {fmt(status.data.firstDate!, "MM/yyyy")} bis {fmt(status.data.lastDate!, "MM/yyyy")} · zuletzt
                aktualisiert {fmtTimestamp(status.data.lastFetched!)}
              </>
            ) : (
              "Noch keine Schulferien geladen."
            )}
          </p>
        )}
        <div className="mt-3">
          <Button variant="secondary" onClick={refreshHolidays} disabled={refreshing}>
            {refreshing ? "Lade …" : "Jetzt neu laden"}
          </Button>
        </div>
        <div className="mt-2">
          <ErrorBox>{refreshError}</ErrorBox>
        </div>
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-semibold">Familien-Passwort ändern</h2>
        <p className="text-sm text-stone-600">
          Das Passwort wird im Cloudflare-Dashboard geändert: Workers &amp; Pages → <em>ferienhaus</em> → Einstellungen → Variablen und Geheimnisse →{" "}
          <code>FAMILY_PASSWORD</code>. Danach sind alle Geräte abgemeldet und brauchen das neue Passwort.
        </p>
      </Card>
    </div>
  );
}
