import { useEffect, useState, type FormEvent } from "react";
import { addDays, diffDays, isISODate } from "../../shared/dates";
import type { Booking, BookingSaveResult, BookingStatus } from "../../shared/types";
import { api, errorMessage } from "../lib/api";
import { useFamily } from "../lib/family";
import { fmtRange, fmtTimestamp, nightsLabel } from "../lib/format";
import { TrashIcon, WarnIcon } from "./Icons";
import { Button, ErrorBox, Field, inputClass, Modal, NumberStepper } from "./ui";

export interface BookingDraft {
  startDate: string;
  endDate: string;
  status?: BookingStatus;
  persons?: number;
  note?: string;
}

export function BookingDialog({
  booking,
  draft,
  onClose,
  onSaved,
}: {
  booking?: Booking;
  draft?: BookingDraft;
  onClose(): void;
  onSaved(): void;
}) {
  const { members, me } = useFamily();
  const active = members.filter((m) => m.active || m.id === booking?.memberId);
  const [memberId, setMemberId] = useState(booking?.memberId ?? me?.id ?? active[0]?.id ?? 0);
  const [startDate, setStartDate] = useState(booking?.startDate ?? draft?.startDate ?? "");
  const [endDate, setEndDate] = useState(booking?.endDate ?? draft?.endDate ?? "");
  const [status, setStatus] = useState<BookingStatus>(booking?.status ?? draft?.status ?? "tentative");
  const [persons, setPersons] = useState(booking?.persons ?? draft?.persons ?? 1);
  const [note, setNote] = useState(booking?.note ?? draft?.note ?? "");
  const [overlaps, setOverlaps] = useState<Booking[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const validRange = isISODate(startDate) && isISODate(endDate) && endDate > startDate;
  // Beim Bearbeiten eine andere Person gewählt: Das ist fast immer ein eigener, neuer Aufenthalt.
  const otherMember = booking && memberId !== booking.memberId ? (members.find((m) => m.id === memberId)?.name ?? "") : null;

  useEffect(() => {
    if (!validRange) {
      setOverlaps([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      api
        .get<Booking[]>(`/api/bookings/overlaps?start=${startDate}&end=${endDate}&exclude=${booking?.id ?? 0}`)
        .then((list) => !cancelled && setOverlaps(list))
        .catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [startDate, endDate, validRange, booking?.id]);

  async function save(e: FormEvent, mode: "auto" | "new" | "overwrite" = "auto") {
    e.preventDefault();
    setError("");
    if (!validRange) {
      setError("Die Abreise muss nach der Anreise liegen.");
      return;
    }
    // Ohne ausdrückliche Wahl wird ein fremder Eintrag nie umgeschrieben.
    const asNew = !booking || mode === "new" || (mode === "auto" && otherMember !== null);
    setBusy(true);
    try {
      const body = { memberId, startDate, endDate, status, persons, note, actorId: me?.id ?? null };
      if (asNew) await api.post<BookingSaveResult>("/api/bookings", body);
      else await api.patch<BookingSaveResult>(`/api/bookings/${booking.id}`, body);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  async function remove() {
    if (!booking || !confirm("Diesen Eintrag wirklich löschen?")) return;
    setBusy(true);
    try {
      await api.del(`/api/bookings/${booking.id}`);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={booking ? `Aufenthalt von ${booking.memberName} bearbeiten` : "Aufenthalt eintragen"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Wer?">
          <select className={inputClass} value={memberId} onChange={(e) => setMemberId(Number(e.target.value))}>
            {active.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </Field>
        {booking && otherMember !== null && (
          <div className="-mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200" role="status">
            <p className="flex items-center gap-1.5 font-medium">
              <WarnIcon /> Das ist der Eintrag von {booking.memberName}.
            </p>
            <p className="mt-1">
              Möchtest du einen eigenen Aufenthalt für {otherMember} eintragen? Dann bleibt der Eintrag von {booking.memberName} unverändert.
            </p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Anreise">
            <input
              type="date"
              required
              className={inputClass}
              value={startDate}
              onChange={(e) => {
                const v = e.target.value;
                setStartDate(v);
                if (isISODate(v) && (!isISODate(endDate) || endDate <= v)) setEndDate(addDays(v, 1));
              }}
            />
          </Field>
          <Field label="Abreise">
            <input
              type="date"
              required
              min={startDate ? addDays(startDate, 1) : undefined}
              className={inputClass}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </Field>
        </div>
        {validRange && (
          <p className="-mt-2 text-sm text-stone-600">
            {fmtRange(startDate, endDate)} · {nightsLabel(diffDays(startDate, endDate))}
          </p>
        )}

        <fieldset>
          <legend className="mb-1 text-sm font-medium text-stone-700">Wie sicher?</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["tentative", "Geplant / unsicher", "Noch nicht fix"],
                ["confirmed", "Fest", "Steht sicher"],
              ] as const
            ).map(([value, label, hint]) => (
              <label
                key={value}
                className={`cursor-pointer rounded-lg px-3 py-2 text-sm ring-1 ${
                  status === value ? "bg-teal-50 ring-2 ring-teal-600" : "ring-stone-300"
                }`}
              >
                <input type="radio" name="status" value={value} checked={status === value} onChange={() => setStatus(value)} className="sr-only" />
                <span className="block font-medium">{label}</span>
                <span className="block text-xs text-stone-500">{hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <Field label="Personen (inkl. dir)" asGroup>
          <NumberStepper label="Personen (inkl. dir)" value={persons} onChange={setPersons} min={1} max={99} />
        </Field>
        <Field label="Notiz (optional)">
          <textarea
            rows={2}
            maxLength={500}
            className={inputClass}
            value={note}
            placeholder="z. B. mit Freunden, Handwerker kommt, …"
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>

        {overlaps.length > 0 && (
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            <p className="flex items-center gap-1.5 font-medium">
              <WarnIcon /> Überschneidung mit anderen Einträgen
            </p>
            <ul className="mt-1 list-disc pl-6">
              {overlaps.map((o) => (
                <li key={o.id}>
                  {o.memberName}: {fmtRange(o.startDate, o.endDate)} ({o.status === "confirmed" ? "fest" : "geplant"}, {o.persons} Pers.)
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs">Speichern ist trotzdem möglich – sprecht euch am besten kurz ab.</p>
          </div>
        )}

        {booking && (
          <p className="text-xs text-stone-500">
            Eingetragen{booking.createdByName ? ` von ${booking.createdByName}` : ""} am {fmtTimestamp(booking.createdAt)}
            {booking.updatedAt !== booking.createdAt &&
              ` · zuletzt geändert${booking.updatedByName ? ` von ${booking.updatedByName}` : ""} am ${fmtTimestamp(booking.updatedAt)}`}
          </p>
        )}

        <ErrorBox>{error}</ErrorBox>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {booking && (
            <Button variant="danger" onClick={remove} disabled={busy}>
              <TrashIcon /> Löschen
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Abbrechen
            </Button>
            {otherMember === null && (
              <Button type="submit" disabled={busy || !memberId}>
                Speichern
              </Button>
            )}
          </div>
        </div>
        {booking && otherMember !== null && (
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button type="submit" disabled={busy || !memberId}>
              Als neuen Eintrag speichern
            </Button>
            <Button variant="secondary" disabled={busy || !memberId} onClick={(e) => save(e, "overwrite")}>
              Eintrag von {booking.memberName} auf {otherMember} umschreiben
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
