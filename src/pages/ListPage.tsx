import { useState } from "react";
import { addDays, todayISO } from "../../shared/dates";
import type { Booking } from "../../shared/types";
import { BookingDialog } from "../components/BookingDialog";
import { Card, ColorDot, ErrorBox } from "../components/ui";
import { fmt, fmtRange, nightsBetween } from "../lib/format";
import { useApi } from "../lib/useApi";

export function ListPage() {
  const today = todayISO();
  const q = useApi<Booking[]>(`/api/bookings?from=${today}&to=${addDays(today, 3 * 366)}`);
  const [editing, setEditing] = useState<Booking | null>(null);

  const groups = new Map<string, Booking[]>();
  for (const b of q.data ?? []) {
    const key = (b.startDate < today ? today : b.startDate).slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Kommende Aufenthalte</h1>
      <ErrorBox>{q.error}</ErrorBox>
      {q.data && q.data.length === 0 && <Card>Noch nichts eingetragen. Im Kalender kannst du einen Aufenthalt eintragen.</Card>}
      {[...groups.entries()].map(([month, list]) => (
        <section key={month}>
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-stone-500 uppercase">{fmt(`${month}-01`, "LLLL yyyy")}</h2>
          <div className="space-y-2">
            {list.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setEditing(b)}
                className="flex w-full items-start gap-3 rounded-xl bg-white p-3 text-left shadow-sm ring-1 ring-stone-200 hover:ring-teal-600"
              >
                <ColorDot color={b.memberColor} className="mt-1.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <span className="font-semibold">{b.memberName}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        b.status === "confirmed" ? "bg-teal-100 text-teal-800" : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {b.status === "confirmed" ? "fest" : "geplant"}
                    </span>
                    <span className="text-sm text-stone-500">{b.persons} Pers.</span>
                  </div>
                  <div className="text-sm text-stone-700">
                    {fmtRange(b.startDate, b.endDate)} · {nightsBetween(b.startDate, b.endDate)}
                  </div>
                  {b.note && <div className="mt-0.5 text-sm text-stone-500">{b.note}</div>}
                </div>
              </button>
            ))}
          </div>
        </section>
      ))}
      {editing && (
        <BookingDialog
          booking={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            q.reload();
          }}
        />
      )}
    </div>
  );
}
