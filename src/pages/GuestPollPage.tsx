import { useParams } from "react-router";
import type { PollView } from "../../shared/types";
import { PollViewPanel } from "../components/PollViewPanel";
import { api } from "../lib/api";
import { SITE_NAME } from "../lib/config";
import { useApi } from "../lib/useApi";
import { PasswordForm } from "./LoginPage";

export function GuestPollPage() {
  const { slug = "" } = useParams();
  const q = useApi<PollView>(`/api/p/${slug}`);

  if (q.status === 401) {
    return (
      <PasswordForm
        title={`${SITE_NAME} – Terminumfrage`}
        subtitle="Bitte das Passwort eingeben, das du zusammen mit dem Link bekommen hast."
        onSubmit={async (password) => {
          await api.post(`/api/p/${slug}/auth`, { password });
          q.reload();
        }}
      />
    );
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5">
          <img src="/icon.svg" alt="" className="h-8 w-8" />
          <span className="font-semibold">{SITE_NAME}</span>
          <span className="text-sm text-stone-500">· Terminumfrage</span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 py-5 sm:px-4">
        {q.status === 404 && <p className="rounded-xl bg-white p-6 text-center">Diese Umfrage gibt es nicht (mehr).</p>}
        {q.error && q.status !== 404 && <p className="rounded-xl bg-white p-6 text-center text-red-700">{q.error}</p>}
        {!q.data && !q.error && <p className="p-6 text-center text-stone-500">Lade …</p>}
        {q.data && <PollViewPanel view={q.data} reload={q.reload} />}
      </main>
    </div>
  );
}
