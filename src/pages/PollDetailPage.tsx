import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { PollSummary, PollView } from "../../shared/types";
import { BookingDialog, type BookingDraft } from "../components/BookingDialog";
import { ChevronLeft, CopyIcon, ShareIcon, TrashIcon } from "../components/Icons";
import { PollForm } from "../components/PollForm";
import { PollViewPanel } from "../components/PollViewPanel";
import { Button, Card, ErrorBox } from "../components/ui";
import { api, errorMessage } from "../lib/api";
import { useApi } from "../lib/useApi";

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-stone-500 uppercase">{label}</div>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-stone-100 px-3 py-2 text-sm">{value}</code>
        <Button
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          <CopyIcon /> {copied ? "Kopiert" : "Kopieren"}
        </Button>
      </div>
    </div>
  );
}

function ShareBox({ poll, onChanged }: { poll: PollSummary; onChanged(p?: PollSummary): void }) {
  const link = `${location.origin}/u/${poll.slug}`;
  const text = `Hallo! Wann hättet ihr Zeit für „${poll.title}“? Tragt euch hier ein:\n${link}\nPasswort: ${poll.password}`;
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function run(action: () => Promise<PollSummary | void>) {
    setError("");
    try {
      const result = await action();
      onChanged(result ?? undefined);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-semibold">Mit Gästen teilen</h2>
      <CopyField label="Link" value={link} />
      <CopyField label="Passwort" value={poll.password} />
      <div className="flex flex-wrap gap-2 pt-1">
        <Button
          onClick={async () => {
            if (navigator.share) await navigator.share({ text }).catch(() => {});
            else {
              await navigator.clipboard.writeText(text);
              alert("Nachricht mit Link und Passwort wurde kopiert.");
            }
          }}
        >
          <ShareIcon /> Nachricht teilen
        </Button>
        <Button variant="secondary" onClick={() => setEditing(true)}>
          Bearbeiten
        </Button>
        <Button variant="secondary" onClick={() => run(() => api.patch<PollSummary>(`/api/polls/${poll.id}`, { closed: !poll.closed }))}>
          {poll.closed ? "Wieder öffnen" : "Umfrage schließen"}
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            confirm("Neues Passwort erzeugen? Gäste müssen dann das neue Passwort eingeben.") &&
            run(() => api.post<PollSummary>(`/api/polls/${poll.id}/regenerate-password`))
          }
        >
          Neues Passwort
        </Button>
        <Button
          variant="danger"
          onClick={() =>
            confirm(`Umfrage „${poll.title}“ mit allen Antworten löschen?`) &&
            run(async () => {
              await api.del(`/api/polls/${poll.id}`);
              navigate("/umfragen");
            })
          }
        >
          <TrashIcon /> Löschen
        </Button>
      </div>
      <ErrorBox>{error}</ErrorBox>
      {editing && (
        <PollForm
          poll={poll}
          onClose={() => setEditing(false)}
          onSaved={(p) => {
            setEditing(false);
            onChanged(p);
          }}
        />
      )}
    </Card>
  );
}

export function PollDetailPage() {
  const { slug = "" } = useParams();
  const polls = useApi<PollSummary[]>("/api/polls");
  const viewQ = useApi<PollView>(`/api/p/${slug}`);
  const summary = polls.data?.find((p) => p.slug === slug);
  const [draft, setDraft] = useState<BookingDraft | null>(null);
  const [error, setError] = useState("");

  if (polls.data && !summary) {
    return (
      <Card>
        Diese Umfrage gibt es nicht (mehr). <Link to="/umfragen" className="text-teal-700 underline">Zur Übersicht</Link>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Link to="/umfragen" className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900">
        <ChevronLeft /> Alle Umfragen
      </Link>
      {summary && (
        <ShareBox
          poll={summary}
          onChanged={() => {
            polls.reload();
            viewQ.reload();
          }}
        />
      )}
      <ErrorBox>{viewQ.error || error}</ErrorBox>
      {viewQ.data && (
        <PollViewPanel
          view={viewQ.data}
          reload={viewQ.reload}
          onTakeOver={(s) =>
            setDraft({
              startDate: s.start,
              endDate: s.end,
              status: "tentative",
              persons: Math.max(1, s.counts.definitely + s.counts.probably),
              note: viewQ.data?.poll.title ?? "",
            })
          }
          onDeleteParticipant={async (id, name) => {
            if (!confirm(`Antworten von ${name} löschen?`)) return;
            try {
              await api.del(`/api/p/${slug}/participants/${id}`);
              viewQ.reload();
              polls.reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
        />
      )}
      {draft && (
        <BookingDialog
          draft={draft}
          onClose={() => setDraft(null)}
          onSaved={() => {
            setDraft(null);
            viewQ.reload();
          }}
        />
      )}
    </div>
  );
}
