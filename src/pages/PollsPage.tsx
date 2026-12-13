import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { PollSummary } from "../../shared/types";
import { PlusIcon } from "../components/Icons";
import { PollForm } from "../components/PollForm";
import { Button, Card, ErrorBox } from "../components/ui";
import { fmtRange } from "../lib/format";
import { useApi } from "../lib/useApi";

export function PollsPage() {
  const q = useApi<PollSummary[]>("/api/polls");
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-semibold">Umfragen für Gäste</h1>
        <Button className="ml-auto" onClick={() => setCreating(true)}>
          <PlusIcon /> Neue Umfrage
        </Button>
      </div>
      <p className="text-sm text-stone-600">
        Ihr wollt mit Freunden ins Haus? Erstellt eine Umfrage für einen Zeitraum. Die Gäste bekommen einen eigenen Link und ein eigenes Passwort, sehen nur
        ob das Haus <strong>belegt oder frei</strong> ist (nicht von wem) und tragen ein, wann sie Zeit haben.
      </p>
      <ErrorBox>{q.error}</ErrorBox>
      {q.data?.length === 0 && <Card>Noch keine Umfragen.</Card>}
      <div className="grid gap-3 sm:grid-cols-2">
        {q.data?.map((p) => (
          <Link key={p.id} to={`/umfragen/${p.slug}`} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200 hover:ring-teal-600">
            <div className="flex items-start gap-2">
              <h2 className="font-semibold">{p.title}</h2>
              {p.closed && <span className="ml-auto shrink-0 rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium">geschlossen</span>}
            </div>
            <p className="mt-1 text-sm text-stone-600">{fmtRange(p.rangeStart, p.rangeEnd)}</p>
            <p className="mt-1 text-xs text-stone-500">
              {p.participantCount} {p.participantCount === 1 ? "Antwort" : "Antworten"}
              {p.createdByName ? ` · erstellt von ${p.createdByName}` : ""}
            </p>
          </Link>
        ))}
      </div>
      {creating && <PollForm onClose={() => setCreating(false)} onSaved={(p) => navigate(`/umfragen/${p.slug}`)} />}
    </div>
  );
}
