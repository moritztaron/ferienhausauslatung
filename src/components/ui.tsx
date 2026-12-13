import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useEffect, useState } from "react";
import { XIcon } from "./Icons";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-teal-700 text-white hover:bg-teal-800 disabled:bg-teal-700/50",
  secondary: "bg-white text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50 disabled:text-stone-400",
  danger: "bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-50",
  ghost: "text-stone-700 hover:bg-stone-200/60",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200 sm:p-5 ${className}`}>{children}</section>;
}

export function Field({
  label,
  children,
  hint,
  asGroup = false,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  /** Für Felder mit mehreren Bedienelementen (z. B. NumberStepper): kein <label>-Element verwenden. */
  asGroup?: boolean;
}) {
  const Tag = asGroup ? "div" : "label";
  return (
    <Tag className="block">
      <span className="mb-1 block text-sm font-medium text-stone-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </Tag>
  );
}

/**
 * Zahlenfeld mit − / + Knöpfen. Funktioniert auch auf dem Handy (dort fehlen die Pfeile normaler Zahlenfelder)
 * und lässt sich beim Tippen komplett leeren; erst beim Verlassen wird auf min/max begrenzt.
 */
export function NumberStepper({
  value,
  onChange,
  min,
  max,
  label,
}: {
  value: number;
  onChange(value: number): void;
  min: number;
  max: number;
  label: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const commit = (n: number) => {
    const next = clamp(n);
    setText(String(next));
    if (next !== value) onChange(next);
  };

  const btn =
    "flex w-11 items-center justify-center text-xl font-medium text-stone-700 hover:bg-stone-100 active:bg-stone-200 disabled:text-stone-300 disabled:hover:bg-transparent";
  return (
    <div className="inline-flex h-10 overflow-hidden rounded-lg bg-white ring-1 ring-stone-300 focus-within:ring-2 focus-within:ring-teal-600">
      <button type="button" className={btn} aria-label={`${label}: weniger`} disabled={value <= min} onClick={() => commit(value - 1)}>
        −
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={label}
        value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const t = e.target.value.replace(/\D/g, "").slice(0, String(max).length);
          setText(t);
          if (t !== "" && Number(t) >= min && Number(t) <= max) onChange(Number(t));
        }}
        onBlur={() => commit(text === "" ? value : Number(text))}
        className="w-12 border-x border-stone-200 text-center text-base text-stone-900 focus:outline-none sm:text-sm"
      />
      <button type="button" className={btn} aria-label={`${label}: mehr`} disabled={value >= max} onClick={() => commit(value + 1)}>
        +
      </button>
    </div>
  );
}

export const inputClass =
  "block w-full rounded-lg border-0 bg-white px-3 py-2 text-base text-stone-900 ring-1 ring-stone-300 focus:ring-2 focus:ring-teal-600 focus:outline-none sm:text-sm";

export function ErrorBox({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">{children}</p>;
}

export function Modal({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100" aria-label="Schließen">
            <XIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ColorDot({ color, className = "" }: { color: string; className?: string }) {
  return <span className={`inline-block h-3 w-3 shrink-0 rounded-full ${className}`} style={{ backgroundColor: color }} />;
}
