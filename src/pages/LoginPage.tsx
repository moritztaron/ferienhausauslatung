import { useId, useState, type FormEvent } from "react";
import { EyeIcon, EyeOffIcon, LockIcon } from "../components/Icons";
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
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const inputId = useId();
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
        <div>
          <label htmlFor={inputId} className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-700">
            <LockIcon className="text-stone-500" /> Passwort
          </label>
          <div className="relative">
            <input
              id={inputId}
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${inputClass} pr-11`}
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? "Eingabe verbergen" : "Eingabe anzeigen"}
              aria-pressed={visible}
              title={visible ? "Eingabe verbergen" : "Eingabe anzeigen"}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-stone-500 hover:text-stone-800"
            >
              {visible ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          </div>
        </div>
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
