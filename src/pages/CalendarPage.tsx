import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { addDays, addMonths, startOfMonth, todayISO } from "../../shared/dates";
import type { Booking, HolidayData } from "../../shared/types";
import { BookingDialog, type BookingDraft } from "../components/BookingDialog";
import { ChevronLeft, ChevronRight, PlusIcon, XIcon } from "../components/Icons";
import { monthGridRange, MonthGrid } from "../components/MonthGrid";
import { Button, ColorDot, ErrorBox } from "../components/ui";
import { YearOverview } from "../components/YearOverview";
import { useFamily } from "../lib/family";
import { fmt, fmtShort } from "../lib/format";
import { DAY_TINT, emptyHolidays, indexHolidays } from "../lib/holidays";
import { useApi } from "../lib/useApi";

type View = "month" | "year";

export function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get("ansicht") === "jahr" ? "year" : "month";
  const month = /^\d{4}-\d{2}$/.test(params.get("monat") ?? "") ? `${params.get("monat")}-01` : startOfMonth(todayISO());
  const year = Number(month.slice(0, 4));

  const setMonth = (m: string, v: View = view) => {
    const next = new URLSearchParams();
    next.set("monat", m.slice(0, 7));
    if (v === "year") next.set("ansicht", "jahr");
    setParams(next, { replace: true });
  };

  // Einen Tag Puffer vorne, damit auch Abreisen am ersten sichtbaren Tag geladen werden
  const range =
    view === "month"
      ? (() => {
          const { first, last } = monthGridRange(month);
          return { from: addDays(first, -1), to: addDays(last, 1) };
        })()
      : { from: `${year - 1}-12-31`, to: `${year + 1}-01-01` };

  const bookingsQ = useApi<Booking[]>(`/api/bookings?from=${range.from}&to=${range.to}`);
  const holidaysQ = useApi<HolidayData>(`/api/holidays?from=${range.from}&to=${range.to}`);
  const holidays = useMemo(() => indexHolidays(holidaysQ.data ?? emptyHolidays), [holidaysQ.data]);
  const bookings = bookingsQ.data ?? [];

  const [selectionStart, setSelectionStart] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ booking?: Booking; draft?: BookingDraft } | null>(null);

  function onDayClick(day: string) {
    if (!selectionStart || day <= selectionStart) {
      setSelectionStart(day);
      return;
    }
    setDialog({ draft: { startDate: selectionStart, endDate: day } });
    setSelectionStart(null);
  }

  const { members } = useFamily();
  const visibleMembers = members.filter((m) => bookings.some((b) => b.memberId === m.id));
  const monthKey = month.slice(0, 7);
  const monthHolidays = (holidaysQ.data ?? emptyHolidays).public.filter((h) => h.date.startsWith(monthKey));
  const monthSchool = (holidaysQ.data ?? emptyHolidays).school.filter(
    (h) => h.startDate <= `${monthKey}-31` && h.endDate >= `${monthKey}-01`,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" aria-label="Zurück" onClick={() => setMonth(view === "month" ? addMonths(month, -1) : addMonths(month, -12))}>
            <ChevronLeft />
          </Button>
          <h1 className="min-w-[9.5rem] text-center text-lg font-semibold sm:min-w-[11rem] sm:text-xl">
            {view === "month" ? fmt(month, "LLLL yyyy") : year}
          </h1>
          <Button variant="ghost" aria-label="Weiter" onClick={() => setMonth(view === "month" ? addMonths(month, 1) : addMonths(month, 12))}>
            <ChevronRight />
          </Button>
        </div>
        <Button variant="secondary" onClick={() => setMonth(startOfMonth(todayISO()))}>
          Heute
        </Button>
        <div className="flex rounded-lg bg-stone-200/70 p-0.5 text-sm">
          {(
            [
              ["month", "Monat"],
              ["year", "Jahr"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => setMonth(month, v)}
              className={`rounded-md px-3 py-1.5 font-medium ${view === v ? "bg-white shadow-sm" : "text-stone-600"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <Button className="ml-auto" onClick={() => setDialog({ draft: { startDate: "", endDate: "" } })}>
          <PlusIcon /> <span className="hidden min-[400px]:inline">Eintragen</span>
        </Button>
      </div>

      <ErrorBox>{bookingsQ.error}</ErrorBox>

      {view === "month" ? (
        <>
          {selectionStart ? (
            <div className="flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm text-white">
              <span>
                Anreise <strong>{fmtShort(selectionStart)}</strong> – jetzt den <strong>Abreisetag</strong> antippen.
              </span>
              <button type="button" className="ml-auto rounded p-1 hover:bg-teal-800" onClick={() => setSelectionStart(null)} aria-label="Abbrechen">
                <XIcon />
              </button>
            </div>
          ) : (
            <p className="text-sm text-stone-500">Tipp: Anreisetag und dann Abreisetag antippen, um einen Aufenthalt einzutragen.</p>
          )}
          <MonthGrid
            month={month}
            bookings={bookings}
            holidays={holidays}
            selectionStart={selectionStart}
            onDayClick={onDayClick}
            onBookingClick={(b) => {
              setSelectionStart(null);
              setDialog({ booking: b });
            }}
          />
        </>
      ) : (
        <YearOverview year={year} bookings={bookings} holidays={holidays} onMonthClick={(m) => setMonth(m, "month")} />
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-stone-600">
        {visibleMembers.map((m) => (
          <span key={m.id} className="flex items-center gap-1.5">
            <ColorDot color={m.color} /> {m.name}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded-full bg-stone-500" /> fest
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded-full ring-1 ring-stone-500 ring-inset" style={{ backgroundImage: "repeating-linear-gradient(135deg, #78716c55 0 3px, transparent 3px 6px)" }} /> geplant
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded bg-sky-200" /> Schulferien NRW
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded" style={{ backgroundColor: DAY_TINT.dayOff }} /> Wochenende
        </span>
        <span className="flex items-center gap-1.5">
          <span className="rounded px-1 font-bold text-red-600" style={{ backgroundColor: DAY_TINT.dayOff }}>
            12
          </span>{" "}
          Feiertag NRW
        </span>
      </div>

      {view === "month" && (monthHolidays.length > 0 || monthSchool.length > 0) && (
        <div className="grid gap-2 text-sm sm:grid-cols-2">
          {monthSchool.length > 0 && (
            <div className="rounded-lg bg-sky-50 p-3 ring-1 ring-sky-200">
              <div className="mb-1 font-medium text-sky-900">Schulferien NRW</div>
              {monthSchool.map((h) => (
                <div key={h.startDate} className="text-sky-900">
                  {h.name}: {fmtShort(h.startDate)} – {fmt(h.endDate, "EEEEEE, dd.MM.yyyy")}
                </div>
              ))}
            </div>
          )}
          {monthHolidays.length > 0 && (
            <div className="rounded-lg bg-red-50 p-3 ring-1 ring-red-100">
              <div className="mb-1 font-medium text-red-900">Feiertage NRW</div>
              {monthHolidays.map((h) => (
                <div key={h.date} className="text-red-900">
                  {fmtShort(h.date)} {h.name}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {dialog && (
        <BookingDialog
          booking={dialog.booking}
          draft={dialog.draft}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            bookingsQ.reload();
          }}
        />
      )}
    </div>
  );
}
