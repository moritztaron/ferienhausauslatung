import { useState, type FormEvent } from "react";
import { LockIcon } from "../components/Icons";
import { Button, ErrorBox, inputClass } from "../components/ui";
import { errorMessage } from "../lib/api";
import { SITE_NAME } from "../lib/config";

export function PasswordForm({
  title,
  subtitle,
  onSubmit,
}: {
  title: string;
  subtitle: string;
  onSubmit(password: string): Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit(password);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
        <div className="flex flex-col items-center gap-3 text-center">
          <img src="/icon.svg" alt="" className="h-16 w-16" />
          <div>
            <h1 className="text-xl font-semibold">{title}</h1>
            <p className="mt-1 text-sm text-stone-600">{subtitle}</p>
          </div>
        </div>
        <label className="block">
          <span className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-700">
            <LockIcon className="text-stone-500" /> Passwort
          </span>
          <input
            type="password"
            autoComplete="current-password"
            autoFocus
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </label>
        <ErrorBox>{error}</ErrorBox>
        <Button type="submit" disabled={busy || !password} className="w-full">
          {busy ? "Prüfe …" : "Anmelden"}
        </Button>
      </form>
    </div>
  );
}

export function LoginPage({ onLogin }: { onLogin(password: string): Promise<void> }) {
  return (
    <PasswordForm
      title={SITE_NAME}
      subtitle="Bitte das Familien-Passwort eingeben."
      onSubmit={onLogin}
    />
  );
}
