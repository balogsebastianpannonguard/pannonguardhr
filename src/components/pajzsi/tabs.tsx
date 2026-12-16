"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
import { AlertOctagon, AlertTriangle, ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, LoaderCircle, Search, SearchX, X } from "lucide-react";
import { Calculator } from "@/components/calculators";
import { TOOLS, type ToolKey } from "@/lib/hr-tools";
import type { PajzsiApi } from "@/components/pajzsi/api";
import { HitList, dueText, dueTone, short } from "@/components/pajzsi/cards";
import { AreaChart, Bar, PairBars, Ring, Tile } from "@/components/pajzsi/charts";
import type { Insights, SearchHit } from "@/lib/pajzsi-types";

const SectionTitle = ({ n, children, hint }: { n?: string; children: string; hint?: string }) => (
  <div className="mb-2.5 flex items-baseline gap-2">
    {n && <span className="font-mono text-[0.65rem] font-bold text-rose/80">{n}</span>}
    <h3 className="text-[0.7rem] font-bold tracking-[0.16em] text-white/55 uppercase">{children}</h3>
    {hint && <span className="ml-auto text-[0.65rem] text-white/35">{hint}</span>}
  </div>
);

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-4" aria-hidden>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="pg-skeleton h-20 rounded-2xl" style={{ animationDelay: `${index * 120}ms` }} />
      ))}
    </div>
  );
}

const box = "rounded-2xl border border-white/8 bg-white/4 p-3.5";

/* ---------- Teendők ---------- */

export function TodoTab({ data }: { data: Insights }) {
  const { errors, warnings, items } = data.todos;
  const [area, setArea] = useState("");
  const areas = [...new Set(items.map((item) => item.area))];
  const shown = area ? items.filter((item) => item.area === area) : items;
  const clean = errors + warnings === 0;

  return (
    <div className="space-y-4 p-4">
      <SectionTitle hint="élő ellenőrzés">Teendők és figyelmeztetések</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Tile label="Sürgős" value={errors} tone={errors ? "text-red-300" : "text-white"} hint="lejárt vagy elmaradt" />
        <Tile label="Figyelendő" value={warnings} tone={warnings ? "text-amber-300" : "text-white"} hint="közelgő, hiányzó adat" />
      </div>

      {clean ? (
        <div className="pg-pop grid place-items-center gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-400/8 px-4 py-10 text-center">
          <CheckCircle2 size={38} className="text-emerald-300" aria-hidden />
          <p className="font-display text-lg font-semibold">Minden rendben 💗</p>
          <p className="text-xs text-white/55">Nincs lejárt alkalmasság, elmaradt belépési teendő, várakozó jelölt vagy hiányzó adat.</p>
        </div>
      ) : (
        <>
          {areas.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {["", ...areas].map((key) => (
                <button
                  key={key || "all"}
                  type="button"
                  onClick={() => setArea(key)}
                  aria-pressed={area === key}
                  className={`rounded-full border px-2.5 py-1 text-[0.68rem] font-semibold transition ${area === key ? "border-rose/70 bg-rose/15 text-rose-bright" : "border-white/12 text-white/55 hover:border-rose/40 hover:text-white"}`}
                >
                  {key || "Mind"} <span className="opacity-60">{key ? items.filter((item) => item.area === key).length : items.length}</span>
                </button>
              ))}
            </div>
          )}
          <ul className="space-y-2">
            {shown.map((item, index) => {
              const tone =
                item.level === "warning"
                  ? { box: "border-amber-300/25 bg-amber-300/8", icon: <AlertTriangle size={16} className="text-amber-300" aria-hidden /> }
                  : { box: "border-red-400/30 bg-red-500/10", icon: <AlertOctagon size={16} className="text-red-300" aria-hidden /> };
              return (
                <li key={`${item.href}-${index}`} className="pg-pop" style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}>
                  <Link href={item.href} className={`flex items-start gap-2.5 rounded-xl border p-3 transition hover:brightness-125 ${tone.box}`}>
                    <span className="mt-0.5 shrink-0">{tone.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="mb-0.5 flex items-center gap-2 text-[0.65rem] font-semibold tracking-wide text-white/50">
                        <span className="shrink-0 rounded bg-white/8 px-1.5 py-0.5 uppercase">{item.area}</span>
                        <span className="truncate text-[0.74rem] font-semibold text-white/90 normal-case">{item.title}</span>
                        {item.date && <span className="ml-auto shrink-0 font-mono">{short(item.date)}</span>}
                      </span>
                      <span className="block text-[0.76rem] leading-snug text-white/75">{item.message}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Link href="/teendok" className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 py-2 text-xs font-semibold text-rose transition hover:border-rose/40 hover:bg-rose/8">
        Teljes teendőlista <ArrowRight size={13} aria-hidden />
      </Link>
      <p className="text-[0.68rem] leading-snug text-white/40">
        Pajzsi folyamatosan összeveti a munkatársak adatait, a lejáratokat, a távolléteket, a be- és kilépési folyamatokat, a toborzást és a képzéseket.
      </p>
    </div>
  );
}

/* ---------- Számok ---------- */

export function StatsTab({ data }: { data: Insights }) {
  const { headcount: h, expiries: e, absences: a, recruitment: r, trainings: t, leave: l, quality: q, processes: p } = data;
  const maxStage = Math.max(1, ...r.stages.map((stage) => stage.count));
  const maxKind = Math.max(1, ...e.byKind.map((row) => row.expired + row.soon));
  const maxAway = Math.max(1, ...a.days.map((day) => day.count));
  const maxPosition = Math.max(1, ...h.byPosition.map((slice) => slice.value));
  const qualityTone = q.score >= 90 ? "#6ee7b7" : q.score >= 70 ? "#fbbf24" : "#f87171";

  return (
    <div className="space-y-6 p-4">
      <section>
        <SectionTitle n="01" hint={`${h.current} fő`}>
          Létszám
        </SectionTitle>
        <div className="grid grid-cols-4 gap-2">
          <Tile label="Aktív" value={h.aktiv} tone="text-rose-bright" />
          <Tile label="Belépés" value={h.belepes} tone="text-pink-bright" />
          <Tile label="Szünetel" value={h.szunetel} />
          <Tile label="Fluktuáció" value={`${h.fluctuation.toLocaleString("hu-HU")}%`} hint="12 hó" />
        </div>
        <div className={`mt-3 ${box}`}>
          <p className="mb-2 text-xs font-semibold text-white/70">Hó végi létszám – elmúlt 12 hónap</p>
          <AreaChart data={h.trend.map((row) => ({ label: row.label, value: row.headcount }))} label="Hó végi létszám az elmúlt 12 hónapban" every={3} />
        </div>
        <div className={`mt-3 ${box}`}>
          <p className="mb-2 text-xs font-semibold text-white/70">Belépők és kilépők havonta</p>
          <PairBars data={h.trend.map((row) => ({ label: row.label, a: row.joiners, b: row.leavers }))} label="Belépők és kilépők havonta" names={["belépő", "kilépő"]} />
        </div>
        {h.byPosition.length > 0 && (
          <div className={`mt-3 space-y-2 ${box}`}>
            <p className="text-xs font-semibold text-white/70">Állomány munkakör szerint</p>
            {h.byPosition.map((slice) => (
              <div key={slice.label}>
                <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate text-white/85">{slice.label}</span>
                  <b className="tabular-nums">{slice.value}</b>
                </div>
                <Bar value={(slice.value / maxPosition) * 100} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionTitle n="02" hint="90 napra előre">
          Lejáratok
        </SectionTitle>
        <Link href="/lejaratok" className="grid grid-cols-3 gap-2">
          <Tile label="Lejárt" value={e.expired} tone={e.expired ? "text-red-300" : "text-emerald-300"} />
          <Tile label="30 napon belül" value={e.soon} tone={e.soon ? "text-amber-300" : "text-white"} />
          <Tile label="31–90 nap" value={e.later} />
        </Link>
        {e.byKind.length > 0 && (
          <div className={`mt-3 space-y-2 ${box}`}>
            <p className="text-xs font-semibold text-white/70">Lejárt és 30 napon belül lejáró tételek típus szerint</p>
            {e.byKind.map((row) => (
              <div key={row.key}>
                <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate text-white/85">{row.label}</span>
                  <span className="shrink-0 tabular-nums">
                    {row.expired > 0 && <b className="text-red-300">{row.expired} lejárt</b>}
                    {row.expired > 0 && row.soon > 0 && <span className="text-white/30"> · </span>}
                    {row.soon > 0 && <b className="text-amber-300">{row.soon} közelgő</b>}
                  </span>
                </div>
                <Bar value={((row.expired + row.soon) / maxKind) * 100} tone={row.expired ? "linear-gradient(90deg,#f87171,#fbbf24)" : "linear-gradient(90deg,#fbbf24,#f8d4c6)"} />
              </div>
            ))}
          </div>
        )}
        {e.items.length > 0 && (
          <ul className={`mt-3 space-y-0.5 ${box} !p-2`}>
            {e.items.slice(0, 5).map((item, index) => (
              <li key={index}>
                <Link href={`/munkavallalok/${item.employeeId}`} className="pg-row flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-white/90">{item.name}</span>
                    <span className="block truncate text-[0.66rem] text-white/45">{item.label}</span>
                  </span>
                  <span className={`shrink-0 text-[0.68rem] font-semibold ${dueTone(item.daysLeft)}`}>{dueText(item.daysLeft)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <SectionTitle n="03" hint={`ma ${a.today.length} fő távol`}>
          Távollét
        </SectionTitle>
        <div className={box}>
          <p className="mb-2 text-xs font-semibold text-white/70">Távol lévők a következő 10 munkanapon</p>
          <div className="flex h-20 items-end gap-1.5" role="img" aria-label={`Távol lévők száma: ${a.days.map((day) => `${day.label} ${day.count}`).join(", ")}`}>
            {a.days.map((day, index) => (
              <div key={day.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${short(day.day)}: ${day.count} fő`}>
                <span className="text-[0.6rem] font-semibold text-white/70 tabular-nums">{day.count || ""}</span>
                {day.count ? (
                  <span className="pg-bar block w-full rounded-t-sm bg-linear-to-t from-pink/60 to-rose-bright" style={{ height: `${Math.max(10, (day.count / maxAway) * 70)}%`, animationDelay: `${index * 0.04}s` }} />
                ) : (
                  <span className="block h-0.5 w-full rounded-full bg-white/8" />
                )}
                <span className={`text-[0.58rem] ${index === 0 ? "font-bold text-rose" : "text-white/40"}`}>{day.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Tile label="Kivett nap" value={l.usedDays.toLocaleString("hu-HU")} hint={`${l.year}. évben`} />
          <Tile label="Keret nélkül" value={l.withoutAllowance} tone={l.withoutAllowance ? "text-amber-300" : "text-white"} />
          <Tile label="Túllépte" value={l.negative} tone={l.negative ? "text-red-300" : "text-white"} />
        </div>
      </section>

      <section>
        <SectionTitle n="04" hint={`${r.openPositions} nyitott álláshely`}>
          Toborzás
        </SectionTitle>
        <div className={`space-y-2 ${box}`}>
          {r.stages.map((stage) => (
            <div key={stage.key} className="grid grid-cols-[5rem_1fr_1.5rem] items-center gap-2 text-xs">
              <span className="truncate text-white/70">{stage.label}</span>
              <Bar value={stage.count ? Math.max(6, (stage.count / maxStage) * 100) : 0} tone={stage.key === "felveve" ? "linear-gradient(90deg,#34d399,#6ee7b7)" : undefined} />
              <b className="text-right tabular-nums">{stage.count}</b>
            </div>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Tile label="Keresett fő" value={r.openHeadcount} />
          <Tile label="Interjú" value={r.interviews.length} hint="beütemezve" tone="text-pink-bright" />
          <Tile label="Válaszra vár" value={r.waiting} tone={r.waiting ? "text-amber-300" : "text-white"} />
        </div>
      </section>

      <section>
        <SectionTitle n="05">Képzés és folyamatok</SectionTitle>
        <div className="grid grid-cols-3 gap-2">
          <Tile label="Képzés idén" value={t.thisYear} />
          <Tile label="Közelgő" value={t.upcoming.length} tone="text-rose-bright" />
          <Tile label="Eredmény hiányzik" value={t.missingResults} tone={t.missingResults ? "text-amber-300" : "text-white"} />
          <Tile label="Belépés" value={p.onboarding} hint="folyamatban" />
          <Tile label="Kilépés" value={p.offboarding} hint="folyamatban" />
          <Tile label="Lejárt lépés" value={p.overdueSteps} tone={p.overdueSteps ? "text-red-300" : "text-white"} />
        </div>
      </section>

      <section>
        <SectionTitle n="06">Adatminőség</SectionTitle>
        <div className={`flex items-center gap-4 ${box}`}>
          <Ring value={q.score} tone={qualityTone}>
            <span>
              <span className="block font-display text-2xl leading-none font-semibold">{q.score}%</span>
              <span className="mt-1 block text-[0.56rem] tracking-wider text-white/50 uppercase">teljes</span>
            </span>
          </Ring>
          <ul className="min-w-0 flex-1 space-y-1 text-xs text-white/70">
            {[
              [q.missingMedical, "hiányzó orvosi lejárat"],
              [q.missingGuard, "hiányzó igazolvány-lejárat"],
              [q.missingStart, "hiányzó belépési nap"],
              [q.flagged, "ellenőrizendő adatlap"],
              [q.missingDocs, "hiányzó dokumentum"],
            ].map(([amount, label]) => (
              <li key={label} className="flex items-center justify-between gap-2">
                <span className="truncate">{label}</span>
                <b className={`tabular-nums ${amount ? "text-amber-300" : "text-emerald-300"}`}>{amount}</b>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Link href="/kimutatasok" className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 py-2 text-xs font-semibold text-rose transition hover:border-rose/40 hover:bg-rose/8">
        Részletes kimutatások és vezetői riport <ArrowRight size={13} aria-hidden />
      </Link>
    </div>
  );
}

/* ---------- Kereső ---------- */

const SHORTCUTS: { href: string; label: string }[] = [
  { href: "/munkavallalok/uj", label: "Új munkatárs" },
  { href: "/dokumentumok/uj", label: "Új dokumentum" },
  { href: "/tavollet", label: "Távollét rögzítése" },
  { href: "/toborzas/uj", label: "Új álláshely" },
  { href: "/naptar", label: "HR-naptár" },
  { href: "/kimutatasok/riport", label: "Vezetői riport" },
];

export function SearchTab({ api, inputRef }: { api: PajzsiApi; inputRef: RefObject<HTMLInputElement | null> }) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<{ query: string; hits: SearchHit[]; error?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);

  useEffect(() => {
    const value = query.trim();
    if (value.length < 2) return;
    const mine = ++latest.current;
    const timer = setTimeout(() => {
      setBusy(true);
      api
        .search(value)
        .then((result) => mine === latest.current && setState({ query: value, ...result }))
        .catch(() => mine === latest.current && setState({ query: value, hits: [], error: "A keresés most nem sikerült." }))
        .finally(() => mine === latest.current && setBusy(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [query, api]);

  const active = query.trim().length >= 2;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-white/8 p-3">
        <label className="pg-field flex h-11 items-center gap-2.5 rounded-xl px-3.5">
          {busy ? <LoaderCircle size={16} aria-hidden className="shrink-0 animate-spin text-rose" /> : <Search size={16} aria-hidden className="shrink-0 text-white/40" />}
          <span className="sr-only">Keresés a HR-rendszerben</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={80}
            placeholder="Név, munkakör, objektum, képzés, iratszám…"
            className="pg-input min-w-0 flex-1 text-sm text-white placeholder:text-white/30"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Keresés törlése" className="text-white/40 hover:text-white">
              <X size={15} aria-hidden />
            </button>
          )}
        </label>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 [scrollbar-width:thin]">
        {!active ? (
          <div className="space-y-4">
            <div>
              <SectionTitle>Gyors műveletek</SectionTitle>
              <div className="grid grid-cols-2 gap-2">
                {SHORTCUTS.map((item, index) => (
                  <Link key={item.href} href={item.href} style={{ animationDelay: `${index * 40}ms` }} className="pg-pop group flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/4 px-3 py-2.5 text-xs font-semibold transition hover:border-rose/50 hover:bg-rose/8">
                    {item.label}
                    <ArrowRight size={13} aria-hidden className="text-white/30 transition group-hover:translate-x-0.5 group-hover:text-rose" />
                  </Link>
                ))}
              </div>
            </div>
            <p className="flex items-start gap-2 rounded-xl bg-white/4 px-3 py-2.5 text-[0.72rem] leading-snug text-white/50">
              <CalendarDays size={14} aria-hidden className="mt-0.5 shrink-0 text-rose" />
              Egy helyről keresel mindenben: munkatársak (kilépettek is), jelöltek, álláshelyek, képzések, elkészült HR-dokumentumok és a rendszer oldalai. A keresés
              közvetlenül az adatbázisban fut, az AI-hoz semmi nem kerül belőle.
            </p>
          </div>
        ) : !state || state.query !== query.trim() ? (
          <Loading rows={2} />
        ) : state.hits.length ? (
          <HitList hits={state.hits} grouped />
        ) : (
          <div className="grid place-items-center gap-2 px-6 py-12 text-center text-sm">
            <SearchX size={28} aria-hidden className="text-white/35" />
            <p className="text-white/65">{state.error ?? `Nincs találat erre: „${state.query}”.`}</p>
            <p className="text-xs text-white/40">Próbáld a név egy részével, ékezettel vagy anélkül.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Eszközök (kalkulátorok) ---------- */

export function ToolsTab({ tool, onTool }: { tool: ToolKey | null; onTool: (tool: ToolKey | null) => void }) {
  if (tool) {
    const item = TOOLS.find((entry) => entry.key === tool)!;
    const Icon = item.icon;
    return (
      <div className="space-y-4 p-4">
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => onTool(null)} aria-label="Vissza az eszközökhöz" className="grid size-8 place-items-center rounded-lg border border-white/12 text-white/60 transition hover:border-rose/40 hover:text-white">
            <ArrowLeft size={15} aria-hidden />
          </button>
          <span className="pg-chip-icon grid size-8 place-items-center rounded-lg">
            <Icon size={16} aria-hidden />
          </span>
          <h3 className="font-display text-base font-semibold">{item.title}-kalkulátor</h3>
        </div>
        <Calculator tool={tool} />
      </div>
    );
  }
  return (
    <div className="space-y-4 p-4">
      <SectionTitle hint="AI nélkül, pontos szabályok szerint">HR-kalkulátorok</SectionTitle>
      <div className="grid grid-cols-1 gap-2">
        {TOOLS.map(({ key, title, line, icon: Icon }, index) => (
          <button
            key={key}
            type="button"
            onClick={() => onTool(key)}
            style={{ animationDelay: `${index * 55}ms` }}
            className="pg-pop group flex items-center gap-3 rounded-2xl border border-white/10 bg-linear-to-br from-white/7 to-white/2 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-rose/50 hover:shadow-[0_12px_30px_-14px_rgba(232,167,150,0.6)]"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pink/25 text-rose transition group-hover:bg-rose group-hover:text-ink-950">
              <Icon size={20} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-sm">{title}</b>
              <span className="block text-[0.72rem] leading-snug text-white/50">{line}</span>
            </span>
            <ArrowRight size={16} aria-hidden className="shrink-0 text-white/30 transition group-hover:translate-x-0.5 group-hover:text-rose" />
          </button>
        ))}
      </div>
      <Link href="/kalkulatorok" className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 py-2 text-xs font-semibold text-rose transition hover:border-rose/40 hover:bg-rose/8">
        Mind egy oldalon, nagyban <ArrowRight size={13} aria-hidden />
      </Link>
      <p className="text-[0.68rem] leading-snug text-white/40">
        A számítások az Mt. általános szabályait követik; kollektív szerződés, megállapodás vagy egyedi körülmény eltérést adhat. Tájékoztató jellegűek.
      </p>
    </div>
  );
}
