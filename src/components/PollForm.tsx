import { useState, type FormEvent } from "react";
import { addDays, addMonths, isISODate, todayISO } from "../../shared/dates";
import type { PollSummary } from "../../shared/types";
import { api, errorMessage } from "../lib/api";
import { useFamily } from "../lib/family";
import { Button, ErrorBox, Field, inputClass, Modal } from "./ui";

export function PollForm({ poll, onClose, onSaved }: { poll?: PollSummary; onClose(): void; onSaved(p: PollSummary): void }) {
  const { me } = useFamily();
  const today = todayISO();
  const [title, setTitle] = useState(poll?.title ?? "");
  const [description, setDescription] = useState(poll?.description ?? "");
  const [rangeStart, setRangeStart] = useState(poll?.rangeStart ?? today);
  const [rangeEnd, setRangeEnd] = useState(poll?.rangeEnd ?? addDays(addMonths(today, 3), -1));
  const [desiredNights, setDesiredNights] = useState(poll?.desiredNights ?? 3);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const body = { title, description, rangeStart, rangeEnd, desiredNights };
      const saved = poll
        ? await api.patch<PollSummary>(`/api/polls/${poll.id}`, body)
        : await api.post<PollSummary>("/api/polls", { ...body, actorId: me?.id ?? null });
      onSaved(saved);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={poll ? "Umfrage bearbeiten" : "Neue Umfrage"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Titel">
          <input className={inputClass} required maxLength={100} value={title} placeholder="z. B. Wochenende mit der Uni-Clique" onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Beschreibung (optional)" hint="Wird den Gästen angezeigt.">
          <textarea className={inputClass} rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Zeitraum von">
            <input
              type="date"
              required
              className={inputClass}
              value={rangeStart}
              onChange={(e) => {
                const v = e.target.value;
                setRangeStart(v);
                if (isISODate(v) && rangeEnd <= v) setRangeEnd(addDays(v, 7));
              }}
            />
          </Field>
          <Field label="bis">
            <input type="date" required min={rangeStart ? addDays(rangeStart, 1) : undefined} className={inputClass} value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} />
          </Field>
        </div>
        <Field label="Gewünschte Anzahl Nächte" hint="Für die automatischen Terminvorschläge – Gäste können das ändern.">
          <input
            type="number"
            min={1}
            max={60}
            className={`${inputClass} max-w-24`}
            value={desiredNights}
            onChange={(e) => setDesiredNights(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
          />
        </Field>
        <ErrorBox>{error}</ErrorBox>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Abbrechen
          </Button>
          <Button type="submit" disabled={busy || !title.trim()}>
            {poll ? "Speichern" : "Umfrage erstellen"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
