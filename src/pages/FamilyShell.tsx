import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router";
import { memberTextColor } from "../../shared/colors";
import { CalendarIcon, ListIcon, PollIcon, SettingsIcon, UserIcon } from "../components/Icons";
import { MemberPicker } from "../components/MemberPicker";
import { api } from "../lib/api";
import { SITE_NAME, SITE_TAGLINE } from "../lib/config";
import { FamilyProvider, useFamily } from "../lib/family";
import { LoginPage } from "./LoginPage";

export function FamilyShell() {
  const [state, setState] = useState<"loading" | "login" | "ok" | "offline">("loading");

  useEffect(() => {
    api
      .get<{ family: boolean }>("/api/auth/me")
      .then((r) => setState(r.family ? "ok" : "login"))
      .catch(() => setState("offline"));
  }, []);

  if (state === "loading") return <div className="p-8 text-center text-stone-500">Lade …</div>;
  if (state === "offline")
    return <div className="p-8 text-center text-stone-600">Die Seite ist gerade nicht erreichbar. Bitte später neu laden.</div>;
  if (state === "login")
    return (
      <LoginPage
        onLogin={async (password) => {
          await api.post("/api/auth/family", { password });
          setState("ok");
        }}
      />
    );
  return (
    <FamilyProvider>
      <Layout />
    </FamilyProvider>
  );
}

const NAV = [
  { to: "/", label: "Kalender", icon: CalendarIcon, end: true },
  { to: "/liste", label: "Liste", icon: ListIcon, end: false },
  { to: "/umfragen", label: "Umfragen", icon: PollIcon, end: false },
  { to: "/einstellungen", label: "Einstellungen", icon: SettingsIcon, end: false },
];

function Layout() {
  const { me } = useFamily();
  const [picking, setPicking] = useState(false);

  return (
    <div className="min-h-dvh pb-20 [--bottom-nav:4.25rem] sm:pb-6 sm:[--bottom-nav:0px]">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2.5">
          <NavLink to="/" className="flex items-center gap-2">
            <img src="/icon.svg" alt="" className="h-8 w-8" />
            <span className="leading-tight">
              <span className="block font-semibold">{SITE_NAME}</span>
              <span className="hidden text-xs text-stone-500 sm:block">{SITE_TAGLINE}</span>
            </span>
          </NavLink>
          <nav className="ml-4 hidden gap-1 sm:flex">
            {NAV.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? "bg-teal-50 text-teal-800" : "text-stone-600 hover:bg-stone-100"}`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setPicking(true)}
            className="ml-auto flex items-center gap-1.5 rounded-full bg-stone-100 py-1 pr-3 pl-1.5 text-sm hover:bg-stone-200"
            title="Person wechseln"
          >
            <span
              className="flex h-6 w-6 items-center justify-center rounded-full"
              style={me ? { backgroundColor: me.color, color: memberTextColor(me.color, me.textColor) } : { backgroundColor: "#78716c", color: "#fff" }}
            >
              <UserIcon className="h-3.5 w-3.5" />
            </span>
            <span className="max-w-[8rem] truncate">{me?.name ?? "Wer bist du?"}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-3 py-4 sm:px-4 sm:py-6">
        <Outlet />
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-stone-200 bg-white/95 pt-1.5 backdrop-blur sm:hidden">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 text-[11px] font-medium ${isActive ? "text-teal-700" : "text-stone-500"}`
            }
          >
            <Icon className="h-5 w-5" />
            {label}
          </NavLink>
        ))}
      </nav>

      {(!me || picking) && <MemberPicker onClose={me ? () => setPicking(false) : undefined} />}
    </div>
  );
}
