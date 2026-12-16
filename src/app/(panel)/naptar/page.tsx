import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { PageTitle } from "@/components/page-title";
import { Skeleton } from "@/components/ui";
import { CALENDAR_KINDS, calendarGrid, isCalendarKind, loadCalendar, type CalendarKind } from "@/lib/calendar";
import { addMonths, dayKey, formatDay, formatMonth, monthKey } from "@/lib/dates";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "HR-naptár" };

export default function CalendarPage({ searchParams }: PageProps<"/naptar">) {
  return (
    <div className="space-y-8">
      <PageTitle eyebrow="Munka" title="Havi" accent="HR-naptár.">
        Minden, ami dátumhoz kötött, egy havi nézetben: lejáratok, távollétek, képzések, interjúk, folyamat-határidők, belépések, kilépések és
        munkaévfordulók.
      </PageTitle>
      <Suspense fallback={<Skeleton className="h-[44rem]" />}>
        <Calendar searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const WEEKDAYS = ["Hétfő", "Kedd", "Szerda", "Csütörtök", "Péntek", "Szombat", "Vasárnap"];
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function Calendar({ searchParams }: Pick<PageProps<"/naptar">, "searchParams">) {
  const [, params] = await Promise.all([requireUser(), searchParams]);
  const now = new Date();
  const today = dayKey(now);
  const requested = one(params.ho);
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(requested) ? requested : monthKey(now);
  const rawKind = one(params.tipus);
  const kind: CalendarKind | undefined = isCalendarKind(rawKind) ? rawKind : undefined;

  const { events: all } = await loadCalendar(month);
  const events = kind ? all.filter((event) => event.kind === kind) : all;
  const grid = calendarGrid(month, events);
  const href = (next: { ho?: string; tipus?: string }) => {
    const merged = { ho: month, tipus: kind ?? "", ...next };
    const query = new URLSearchParams();
    if (merged.ho !== monthKey(now)) query.set("ho", merged.ho);
    if (merged.tipus) query.set("tipus", merged.tipus);
    const text = query.toString();
    return text ? `/naptar?${text}` : "/naptar";
  };
  const agenda = grid.filter((cell) => cell.inMonth && (cell.events.length > 0 || cell.holiday));
  const nav = "grid size-10 place-items-center rounded-xl border border-white/12 text-white/70 transition hover:border-rose/50 hover:text-white";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={href({ ho: addMonths(month, -1) })} aria-label="Előző hónap" className={nav}>
          <ChevronLeft size={18} aria-hidden />
        </Link>
        <h2 className="min-w-44 text-center font-display text-2xl font-semibold capitalize">{formatMonth(month)}</h2>
        <Link href={href({ ho: addMonths(month, 1) })} aria-label="Következő hónap" className={nav}>
          <ChevronRight size={18} aria-hidden />
        </Link>
        {month !== monthKey(now) && (
          <Link href={href({ ho: monthKey(now) })} className="inline-flex h-10 items-center gap-2 rounded-xl border border-rose/40 px-4 text-sm font-semibold text-rose transition hover:bg-rose/10">
            <CalendarDays size={15} aria-hidden /> Ma
          </Link>
        )}
        <span className="ml-auto text-sm text-white/50">{events.length} esemény</span>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={href({ tipus: "" })} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${!kind ? "border-rose/70 bg-rose/15 text-rose-bright" : "border-white/12 text-white/60 hover:border-rose/40 hover:text-white"}`}>
          Mind <span className="opacity-60">{all.length}</span>
        </Link>
        {(Object.keys(CALENDAR_KINDS) as CalendarKind[]).map((key) => (
          <Link
            key={key}
            href={href({ tipus: kind === key ? "" : key })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${kind === key ? "border-rose/70 bg-rose/15 text-rose-bright" : "border-white/12 text-white/60 hover:border-rose/40 hover:text-white"}`}
          >
            <span aria-hidden className="size-2 rounded-full" style={{ background: CALENDAR_KINDS[key].color }} />
            {CALENDAR_KINDS[key].label} <span className="opacity-60">{all.filter((event) => event.kind === key).length}</span>
          </Link>
        ))}
      </div>

      {/* Havi rács (nagyobb képernyőn) */}
      <section className="pg-glass hidden p-3 md:block" aria-label={`${formatMonth(month)} – havi nézet`}>
        <div className="grid grid-cols-7 gap-1.5 px-1 pb-2 text-center text-[0.68rem] font-semibold tracking-[0.14em] text-white/45 uppercase">
          {WEEKDAYS.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {grid.map((cell) => (
            <div key={cell.day} className="pg-cal-day flex min-w-0 flex-col rounded-xl p-1.5" data-today={cell.day === today} data-off={!cell.workday} data-out={!cell.inMonth}>
              <div className="mb-1 flex items-center justify-between gap-1 px-0.5">
                <span className={`grid size-6 place-items-center rounded-full text-xs font-semibold tabular-nums ${cell.day === today ? "bg-rose text-ink-950" : cell.workday ? "text-white/80" : "text-white/40"}`}>
                  {Number(cell.day.slice(8))}
                </span>
                {cell.holiday && <span className="truncate text-[0.58rem] font-semibold text-rose/80">{cell.holiday}</span>}
              </div>
              <div className="space-y-0.5">
                {cell.events.slice(0, 3).map((event, index) => (
                  <Link
                    key={index}
                    href={event.href}
                    title={`${CALENDAR_KINDS[event.kind].label}: ${event.title}${event.sub ? ` – ${event.sub}` : ""}`}
                    className="flex items-center gap-1 truncate rounded-md px-1 py-0.5 text-[0.66rem] leading-tight font-medium text-white/85 transition hover:brightness-125"
                    style={{ background: `${CALENDAR_KINDS[event.kind].color}26`, boxShadow: `inset 2px 0 0 ${CALENDAR_KINDS[event.kind].color}` }}
                  >
                    <span className="truncate pl-0.5">
                      {event.time ? `${event.time} ` : ""}
                      {event.title}
                    </span>
                  </Link>
                ))}
                {cell.events.length > 3 && (
                  <a href={`#nap-${cell.day}`} className="block px-1 text-[0.62rem] font-semibold text-rose hover:text-rose-bright">
                    + még {cell.events.length - 3}
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Napirend */}
      <section className="pg-glass p-5 sm:p-6">
        <h2 className="mb-4 font-display text-lg font-semibold">A hónap napirendje</h2>
        {agenda.length === 0 ? (
          <p className="py-6 text-center text-sm text-white/55">Ebben a hónapban {kind ? "ilyen esemény nincs" : "nincs rögzített esemény"}.</p>
        ) : (
          <ol className="space-y-4">
            {agenda.map((cell) => (
              <li key={cell.day} id={`nap-${cell.day}`} className="scroll-mt-24 grid gap-2 sm:grid-cols-[11rem_1fr]">
                <div className="flex items-baseline gap-2 sm:block">
                  <p className={`text-sm font-semibold first-letter:uppercase ${cell.day === today ? "text-rose-bright" : cell.day < today ? "text-white/45" : "text-white/85"}`}>{formatDay(cell.day)}</p>
                  {cell.day === today && <span className="rounded-full bg-rose px-2 py-0.5 text-[0.6rem] font-bold text-ink-950 uppercase">ma</span>}
                  {cell.holiday && <p className="text-xs text-rose/80">{cell.holiday}</p>}
                </div>
                <ul className="space-y-1">
                  {cell.events.length === 0 && <li className="px-3 py-1.5 text-sm text-white/45">Munkaszüneti nap</li>}
                  {cell.events.map((event, index) => (
                    <li key={index}>
                      <Link href={event.href} className="pg-row flex items-center gap-3 rounded-xl px-3 py-2">
                        <span aria-hidden className="h-8 w-1 shrink-0 rounded-full" style={{ background: CALENDAR_KINDS[event.kind].color }} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{event.title}</span>
                          {event.sub && <span className="block truncate text-xs text-white/50">{event.sub}</span>}
                        </span>
                        {event.time && <span className="shrink-0 text-xs font-semibold text-white/70 tabular-nums">{event.time}</span>}
                        <span className="hidden shrink-0 rounded-full bg-white/7 px-2.5 py-0.5 text-[0.66rem] font-semibold text-white/60 sm:inline">{CALENDAR_KINDS[event.kind].label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
