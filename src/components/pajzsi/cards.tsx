"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  BriefcaseBusiness,
  CalendarOff,
  CheckCircle2,
  FileText,
  GraduationCap,
  LayoutGrid,
  PartyPopper,
  SearchX,
  TimerReset,
  UserRound,
  UserRoundCheck,
  UserRoundSearch,
  Users,
  type LucideIcon,
} from "lucide-react";
import { TOOLS, type ToolKey } from "@/lib/hr-tools";
import type { PajzsiApi } from "@/components/pajzsi/api";
import { AreaChart, Bar, Tile } from "@/components/pajzsi/charts";
import type { Insights, SearchHit } from "@/lib/pajzsi-types";

const shortDate = new Intl.DateTimeFormat("hu-HU", { timeZone: "UTC", month: "short", day: "numeric" });
export const short = (day: string) => shortDate.format(new Date(`${day}T12:00:00Z`));
export const dueText = (daysLeft: number) => (daysLeft < 0 ? `${-daysLeft} napja lejárt` : daysLeft === 0 ? "ma" : daysLeft === 1 ? "holnap" : `${daysLeft} nap`);
export const dueTone = (daysLeft: number) => (daysLeft < 0 ? "text-red-300" : daysLeft <= 14 ? "text-amber-300" : "text-white/55");

export type CardKey = "teendok" | "lejaratok" | "tavol" | "letszam" | "toborzas" | "kepzesek" | "folyamatok" | "evfordulok";
export const CARD_KEYS: CardKey[] = ["teendok", "lejaratok", "tavol", "letszam", "toborzas", "kepzesek", "folyamatok", "evfordulok"];

function Shell({ icon: Icon, title, href, more, children }: { icon: LucideIcon; title: string; href: string; more?: string; children: ReactNode }) {
  return (
    <div className="pg-pop my-1.5 overflow-hidden rounded-2xl border border-rose/25 bg-linear-to-b from-rose/8 to-white/2">
      <div className="flex items-center gap-2 border-b border-white/8 px-3 py-2">
        <span className="pg-chip-icon grid size-6 place-items-center rounded-md">
          <Icon size={13} aria-hidden />
        </span>
        <b className="flex-1 text-[0.76rem]">{title}</b>
        <Link href={href} className="flex items-center gap-1 text-[0.68rem] font-semibold text-rose hover:text-rose-bright">
          {more ?? "Megnyitás"} <ArrowRight size={11} aria-hidden />
        </Link>
      </div>
      <div className="px-3 py-2.5 text-[0.76rem]">{children}</div>
    </div>
  );
}

const Row = ({ href, left, sub, right, tone = "text-white/55" }: { href: string; left: string; sub?: string; right?: string; tone?: string }) => (
  <li>
    <Link href={href} className="pg-row -mx-1.5 flex items-center gap-2 rounded-lg px-1.5 py-1.5">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-white/90">{left}</span>
        {sub && <span className="block truncate text-[0.68rem] text-white/45">{sub}</span>}
      </span>
      {right && <span className={`shrink-0 text-[0.68rem] font-semibold tabular-nums ${tone}`}>{right}</span>}
    </Link>
  </li>
);

const Calm = ({ children }: { children: ReactNode }) => (
  <p className="flex items-center gap-2 py-1 text-white/60">
    <CheckCircle2 size={15} aria-hidden className="shrink-0 text-emerald-300" /> {children}
  </p>
);

/** Élő adatkártya a csevegésben: az adat közvetlenül az adatbázisból jön, nem az AI-tól. */
export function DataCard({ kind, data }: { kind: CardKey; data: Insights | null }) {
  if (!data) return <div className="pg-skeleton my-1.5 h-24 rounded-2xl" aria-hidden />;

  if (kind === "teendok") {
    const { items, errors, warnings } = data.todos;
    return (
      <Shell icon={AlertTriangle} title={`Teendők · ${errors} sürgős, ${warnings} figyelendő`} href="/teendok" more="Mind">
        {items.length === 0 ? (
          <Calm>Nincs elmaradt teendő.</Calm>
        ) : (
          <ul className="space-y-0.5">
            {items.slice(0, 5).map((item, index) => (
              <li key={index}>
                <Link href={item.href} className="pg-row -mx-1.5 flex items-start gap-2 rounded-lg px-1.5 py-1.5">
                  {item.level === "error" ? <AlertOctagon size={14} aria-hidden className="mt-0.5 shrink-0 text-red-300" /> : <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0 text-amber-300" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-white/90">
                      <span className="mr-1.5 rounded bg-white/8 px-1 py-px text-[0.58rem] font-bold tracking-wide text-white/55 uppercase">{item.area}</span>
                      {item.title}
                    </span>
                    <span className="line-clamp-2 block text-[0.68rem] text-white/50">{item.message}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Shell>
    );
  }

  if (kind === "lejaratok") {
    const { items, expired, soon } = data.expiries;
    return (
      <Shell icon={TimerReset} title={`Lejáratok · ${expired} lejárt, ${soon} 30 napon belül`} href="/lejaratok" more="Mind">
        {items.length === 0 ? (
          <Calm>A következő 90 napban nem jár le semmi.</Calm>
        ) : (
          <ul className="space-y-0.5">
            {items.slice(0, 6).map((item, index) => (
              <Row key={index} href={`/munkavallalok/${item.employeeId}`} left={item.name} sub={`${item.label} · ${short(item.date)}`} right={dueText(item.daysLeft)} tone={dueTone(item.daysLeft)} />
            ))}
          </ul>
        )}
      </Shell>
    );
  }

  if (kind === "tavol") {
    const { today, upcoming } = data.absences;
    return (
      <Shell icon={CalendarOff} title={`Távollét · ma ${today.length} fő`} href="/tavollet" more="Naptár">
        {today.length === 0 && upcoming.length === 0 ? (
          <Calm>Ma mindenki dolgozik, és a következő két hétre sincs rögzített távollét.</Calm>
        ) : (
          <>
            {today.length > 0 && (
              <ul className="space-y-0.5">
                {today.slice(0, 6).map((row, index) => (
                  <Row key={index} href={`/tavollet/dolgozo/${row.employeeId}`} left={row.name} sub={row.typeLabel} right={row.to === data.today ? "ma" : `${short(row.to)}-ig`} />
                ))}
              </ul>
            )}
            {upcoming.length > 0 && (
              <>
                <p className="mt-2 mb-0.5 text-[0.62rem] font-bold tracking-[0.14em] text-white/40 uppercase">Hamarosan</p>
                <ul className="space-y-0.5">
                  {upcoming.slice(0, 4).map((row, index) => (
                    <Row key={index} href={`/tavollet/dolgozo/${row.employeeId}`} left={row.name} sub={row.typeLabel} right={`${short(row.from)}–${short(row.to)}`} />
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </Shell>
    );
  }

  if (kind === "letszam") {
    const h = data.headcount;
    return (
      <Shell icon={Users} title="Létszám" href="/kimutatasok" more="Kimutatások">
        <div className="grid grid-cols-4 gap-1.5">
          <Tile label="Aktív" value={h.aktiv} tone="text-rose-bright" />
          <Tile label="Belépés" value={h.belepes} tone="text-pink-bright" />
          <Tile label="E havi be" value={h.joiners} />
          <Tile label="E havi ki" value={h.leavers} tone={h.leavers ? "text-amber-300" : "text-white"} />
        </div>
        <div className="mt-2.5">
          <AreaChart data={h.trend.map((row) => ({ label: row.label, value: row.headcount }))} label="Havi létszám az elmúlt 12 hónapban" every={3} height={72} />
        </div>
        <p className="mt-1 text-[0.68rem] text-white/45">Fluktuáció (12 hó): {h.fluctuation.toLocaleString("hu-HU")}%</p>
      </Shell>
    );
  }

  if (kind === "toborzas") {
    const r = data.recruitment;
    const max = Math.max(1, ...r.stages.map((stage) => stage.count));
    return (
      <Shell icon={BriefcaseBusiness} title={`Toborzás · ${r.openPositions} nyitott álláshely`} href="/toborzas">
        <div className="space-y-1.5">
          {r.stages.map((stage) => (
            <div key={stage.key} className="grid grid-cols-[4.6rem_1fr_1.4rem] items-center gap-2">
              <span className="truncate text-white/60">{stage.label}</span>
              <Bar value={stage.count ? Math.max(6, (stage.count / max) * 100) : 0} />
              <b className="text-right tabular-nums">{stage.count}</b>
            </div>
          ))}
        </div>
        {r.interviews.length > 0 && (
          <>
            <p className="mt-2.5 mb-0.5 text-[0.62rem] font-bold tracking-[0.14em] text-white/40 uppercase">Közelgő interjúk</p>
            <ul className="space-y-0.5">
              {r.interviews.slice(0, 4).map((item, index) => (
                <Row key={index} href={`/toborzas/${item.positionId}/jelolt/${item.candidateId}`} left={item.name} sub={item.position} right={`${item.date === data.today ? "ma" : short(item.date)} ${item.time}`} tone={item.date === data.today ? "text-amber-300" : "text-white/55"} />
              ))}
            </ul>
          </>
        )}
      </Shell>
    );
  }

  if (kind === "kepzesek") {
    const t = data.trainings;
    return (
      <Shell icon={GraduationCap} title={`Képzések · idén ${t.thisYear}`} href="/kepzesek">
        <div className="grid grid-cols-3 gap-1.5">
          <Tile label="Közelgő" value={t.upcoming.length} tone="text-rose-bright" />
          <Tile label="Lejárt tan." value={t.certExpired} tone={t.certExpired ? "text-red-300" : "text-white"} />
          <Tile label="30 napon belül" value={t.certSoon} tone={t.certSoon ? "text-amber-300" : "text-white"} />
        </div>
        {t.upcoming.length > 0 ? (
          <ul className="mt-2 space-y-0.5">
            {t.upcoming.slice(0, 4).map((item) => (
              <Row key={item.id} href={`/kepzesek/${item.id}`} left={item.name} sub={`${item.typeLabel} · ${item.participants} résztvevő`} right={short(item.date)} />
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-white/50">Nincs beütemezett képzés.</p>
        )}
      </Shell>
    );
  }

  if (kind === "folyamatok") {
    const p = data.processes;
    return (
      <Shell icon={UserRoundCheck} title={`Be- és kilépés · ${p.open} nyitott`} href="/be-kilepes">
        {p.items.length === 0 ? (
          <Calm>Nincs folyamatban lévő belépés vagy kilépés.</Calm>
        ) : (
          <ul className="space-y-2">
            {p.items.slice(0, 5).map((item) => (
              <li key={item.id}>
                <Link href={`/be-kilepes/${item.id}`} className="block">
                  <span className="mb-1 flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium text-white/90">
                      <span className={`mr-1.5 rounded px-1 py-px text-[0.58rem] font-bold tracking-wide uppercase ${item.kind === "belepes" ? "bg-emerald-400/15 text-emerald-200" : "bg-white/10 text-white/60"}`}>{item.kind === "belepes" ? "Be" : "Ki"}</span>
                      {item.name}
                    </span>
                    <span className={`shrink-0 text-[0.68rem] font-semibold ${item.overdue ? "text-red-300" : "text-white/55"}`}>{item.overdue ? `${item.overdue} lejárt lépés` : `${item.percent}%`}</span>
                  </span>
                  <Bar value={item.percent} tone={item.overdue ? "linear-gradient(90deg,#f87171,#fbbf24)" : undefined} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Shell>
    );
  }

  return (
    <Shell icon={PartyPopper} title="Munkaévfordulók a következő 30 napban" href="/naptar" more="Naptár">
      {data.anniversaries.length === 0 ? (
        <p className="text-white/50">A következő 30 napban nincs munkaévforduló.</p>
      ) : (
        <ul className="space-y-0.5">
          {data.anniversaries.slice(0, 6).map((item) => (
            <Row key={item.employeeId} href={`/munkavallalok/${item.employeeId}`} left={item.name} sub={`${item.years}. évforduló · ${short(item.date)}`} right={dueText(item.daysLeft)} tone={item.years % 5 === 0 ? "text-rose-bright" : "text-white/55"} />
          ))}
        </ul>
      )}
    </Shell>
  );
}

const HIT_ICON: Record<SearchHit["kind"], LucideIcon> = { munkatars: UserRound, jelolt: UserRoundSearch, kepzes: GraduationCap, allashely: BriefcaseBusiness, oldal: LayoutGrid, dokumentum: FileText };
const HIT_LABEL: Record<SearchHit["kind"], string> = { munkatars: "Munkatársak", jelolt: "Jelöltek", kepzes: "Képzések", allashely: "Álláshelyek", oldal: "Oldalak", dokumentum: "HR-dokumentumok" };

export function HitList({ hits, grouped = false }: { hits: SearchHit[]; grouped?: boolean }) {
  if (!grouped) {
    return (
      <ul className="space-y-0.5">
        {hits.map((hit, index) => (
          <Hit key={index} hit={hit} />
        ))}
      </ul>
    );
  }
  const kinds = [...new Set(hits.map((hit) => hit.kind))];
  return (
    <div className="space-y-3">
      {kinds.map((kind) => (
        <section key={kind}>
          <p className="mb-1 px-1 text-[0.62rem] font-bold tracking-[0.16em] text-white/40 uppercase">{HIT_LABEL[kind]}</p>
          <ul className="space-y-0.5">
            {hits
              .filter((hit) => hit.kind === kind)
              .map((hit, index) => (
                <Hit key={index} hit={hit} />
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Hit({ hit }: { hit: SearchHit }) {
  const Icon = HIT_ICON[hit.kind];
  return (
    <li>
      <Link href={hit.href} className="pg-row group flex items-center gap-2.5 rounded-xl px-2 py-1.5">
        <span className="pg-chip-icon grid size-8 shrink-0 place-items-center rounded-lg transition group-hover:scale-105">
          <Icon size={15} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.8rem] font-medium text-white/90">{hit.title}</span>
          {hit.sub && <span className="block truncate text-[0.68rem] text-white/45">{hit.sub}</span>}
        </span>
        {hit.badge && <span className="shrink-0 rounded-full bg-white/8 px-2 py-0.5 text-[0.62rem] font-semibold text-white/60">{hit.badge}</span>}
        <ArrowRight size={13} aria-hidden className="shrink-0 text-white/25 transition group-hover:translate-x-0.5 group-hover:text-rose" />
      </Link>
    </li>
  );
}

/** Keresési találatok kártyája a csevegésben. */
export function SearchCard({ query, api }: { query: string; api: PajzsiApi }) {
  const [state, setState] = useState<{ hits: SearchHit[]; error?: string } | null>(null);
  useEffect(() => {
    let alive = true;
    api
      .search(query)
      .then((result) => alive && setState(result))
      .catch(() => alive && setState({ hits: [], error: "A keresés most nem sikerült." }));
    return () => {
      alive = false;
    };
  }, [query, api]);

  return (
    <div className="pg-pop my-1.5 overflow-hidden rounded-2xl border border-rose/25 bg-linear-to-b from-rose/8 to-white/2">
      <div className="flex items-center gap-2 border-b border-white/8 px-3 py-2">
        <span className="pg-chip-icon grid size-6 place-items-center rounded-md">
          <UserRoundSearch size={13} aria-hidden />
        </span>
        <b className="min-w-0 flex-1 truncate text-[0.76rem]">Keresés: „{query}”</b>
      </div>
      <div className="px-1.5 py-1.5">
        {!state ? (
          <div className="pg-skeleton m-1.5 h-12 rounded-xl" aria-hidden />
        ) : state.hits.length ? (
          <HitList hits={state.hits.slice(0, 6)} />
        ) : (
          <p className="flex items-center gap-2 px-2 py-2 text-[0.76rem] text-white/55">
            <SearchX size={15} aria-hidden className="shrink-0 text-white/40" /> {state.error ?? "Nincs találat – próbáld a név egy részével."}
          </p>
        )}
      </div>
    </div>
  );
}

/** Gomb, amely a megfelelő kalkulátort nyitja meg az Eszközök fülön. */
export function ToolCard({ tool, onOpen }: { tool: ToolKey; onOpen: (tool: ToolKey) => void }) {
  const item = TOOLS.find((entry) => entry.key === tool);
  if (!item) return null;
  const Icon = item.icon;
  return (
    <button type="button" onClick={() => onOpen(tool)} className="pg-pop group my-1.5 flex w-full items-center gap-3 rounded-2xl border border-rose/30 bg-linear-to-r from-rose/12 to-pink/6 px-3 py-2.5 text-left transition hover:border-rose/60">
      <span className="pg-chip-icon grid size-9 shrink-0 place-items-center rounded-xl">
        <Icon size={17} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-[0.8rem]">{item.title}-kalkulátor</b>
        <span className="block truncate text-[0.68rem] text-white/50">{item.line}</span>
      </span>
      <ArrowRight size={15} aria-hidden className="shrink-0 text-rose transition group-hover:translate-x-0.5" />
    </button>
  );
}
