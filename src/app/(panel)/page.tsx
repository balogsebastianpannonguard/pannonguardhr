import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  Calculator,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  CircleAlert,
  FileText,
  GraduationCap,
  ListChecks,
  LogIn,
  MailOpen,
  MonitorSmartphone,
  Network,
  PartyPopper,
  Scale,
  ShieldCheck,
  Sparkles,
  TimerReset,
  TrendingUp,
  UserRoundCheck,
  UserRoundPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { AskPajzsi } from "@/components/ask-pajzsi";
import { BarChart, LineChart } from "@/components/charts";
import { Mascot } from "@/components/pajzsi/mascot";
import { Panel } from "@/components/ui";
import { formatShortDate, formatStamp, greeting } from "@/lib/dates";
import { loadInsights } from "@/lib/insights";
import { loadActivity } from "@/lib/overview";
import type { Insights } from "@/lib/pajzsi-types";
import { countActiveSessions, requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Áttekintés" };

const today = new Intl.DateTimeFormat("hu-HU", { timeZone: "Europe/Budapest", year: "numeric", month: "long", day: "numeric", weekday: "long" });
const dueText = (daysLeft: number) => (daysLeft < 0 ? `${-daysLeft} napja lejárt` : daysLeft === 0 ? "ma" : daysLeft === 1 ? "holnap" : `${daysLeft} nap`);
const dueTone = (daysLeft: number) => (daysLeft < 0 ? "bg-red-500/15 text-red-200 ring-red-400/30" : daysLeft <= 14 ? "bg-amber-300/12 text-amber-200 ring-amber-300/30" : "bg-white/6 text-white/60 ring-white/10");

const TONES = { rose: "248 212 198", pink: "247 168 200", red: "248 113 113", amber: "252 211 77", green: "110 231 183", blue: "143 162 255" } as const;

export default function OverviewPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

function Kpi({ href, label, value, hint, icon: Icon, tone, delay }: { href: string; label: string; value: ReactNode; hint?: string; icon: LucideIcon; tone: keyof typeof TONES; delay: number }) {
  return (
    <Link href={href} className="pg-kpi pg-rise block p-4 sm:p-5" style={{ "--tone": TONES[tone], animationDelay: `${delay}s` } as CSSProperties}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-[0.66rem] leading-snug font-semibold tracking-[0.14em] text-white/55 uppercase">{label}</p>
        <span className="pg-kpi-chip grid size-9 shrink-0 place-items-center rounded-xl">
          <Icon size={17} aria-hidden />
        </span>
      </div>
      <p className="pg-kpi-value mt-1 font-display text-4xl leading-none font-semibold tabular-nums sm:text-[2.6rem]">{value}</p>
      <p className="mt-2 truncate text-xs text-white/50">{hint ?? "\u00a0"}</p>
    </Link>
  );
}

const More = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="group inline-flex items-center gap-1 text-sm font-medium text-rose hover:text-rose-bright">
    {children} <ArrowRight size={14} aria-hidden className="transition group-hover:translate-x-0.5" />
  </Link>
);

const Calm = ({ children }: { children: ReactNode }) => (
  <p className="flex items-center gap-2.5 rounded-2xl border border-emerald-400/20 bg-emerald-400/6 px-4 py-3.5 text-sm text-white/70">
    <CheckCircle2 size={18} aria-hidden className="shrink-0 text-emerald-300" /> {children}
  </p>
);

function statusLine(data: Insights) {
  const { errors, warnings } = data.todos;
  if (errors) return { text: `${errors} sürgős teendő vár rád${warnings ? `, és ${warnings} dologra érdemes figyelni` : ""}.`, tone: "bad" as const };
  if (warnings) return { text: `Sürgős teendő nincs, ${warnings} dologra érdemes figyelni.`, tone: "warn" as const };
  return { text: "Minden rendben: nincs lejárt tétel és nincs elmaradt teendő.", tone: "ok" as const };
}

async function Overview({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const now = new Date();
  const [activity, sessions, data] = await Promise.all([loadActivity(user.session.userId, now), countActiveSessions(user.session.userId), loadInsights()]);
  const { headcount: h, expiries: e, absences: a, recruitment: r, trainings: t, processes: p, todos } = data;
  const status = statusLine(data);
  const maxStage = Math.max(1, ...r.stages.map((stage) => stage.count));
  const maxAway = Math.max(1, ...a.days.map((day) => day.count));

  const modules: { href: string; title: string; text: string; icon: LucideIcon; count?: string }[] = [
    { href: "/munkavallalok", title: "Munkatársak", text: "Törzsadatok, munkaviszony, képesítések", icon: Users, count: `${h.current} fő` },
    { href: "/szervezet", title: "Szervezet", text: "Cégek, egységek, munkakörök", icon: Network, count: `${h.byPosition.length} munkakör` },
    { href: "/lejaratok", title: "Lejáratok", text: "Orvosi, igazolvány, szerződés, próbaidő", icon: TimerReset, count: e.expired ? `${e.expired} lejárt` : `${e.soon} közelgő` },
    { href: "/tavollet", title: "Távollétek", text: "Szabadság, betegség, keretek", icon: CalendarOff, count: `ma ${a.today.length} fő` },
    { href: "/be-kilepes", title: "Belépés és kilépés", text: "Teendőlisták, iratok, határidők", icon: UserRoundCheck, count: `${p.open} nyitott` },
    { href: "/dokumentumok", title: "HR-dokumentumok", text: "Szerződések és nyilatkozatok", icon: FileText, count: `${data.documents.total} irat` },
    { href: "/toborzas", title: "Toborzás", text: "Hirdetések és jelöltek", icon: BriefcaseBusiness, count: `${r.active} jelölt` },
    { href: "/kepzesek", title: "Képzések", text: "Oktatások, részvétel, érvényesség", icon: GraduationCap, count: `idén ${t.thisYear}` },
    { href: "/kimutatasok", title: "Kimutatások", text: "Létszám, fluktuáció, riportok", icon: BarChart3 },
    { href: "/jog", title: "Jog és szabályzat", text: "Munkajog és belső szabályok", icon: Scale },
    { href: "/kommunikacio", title: "Kommunikáció", text: "Körlevelek és értesítések", icon: MailOpen },
    { href: "/kalkulatorok", title: "Kalkulátorok", text: "Szabadság, felmondás, határidő, bér", icon: Calculator },
  ];

  const account: { label: string; value: string; note: string; icon: LucideIcon; tone: string; href?: string }[] = [
    {
      label: "Kétlépcsős azonosítás",
      value: user.totpEnabledAt ? "Aktív" : "Hiányzik",
      note: user.totpEnabledAt ? `${formatStamp(user.totpEnabledAt)} óta védett a fiókod` : "Állítsd be a hitelesítőt",
      icon: ShieldCheck,
      tone: user.totpEnabledAt ? "text-rose-bright" : "text-amber-300",
    },
    { label: "Aktív munkamenet", value: String(sessions), note: sessions === 1 ? "csak ez az eszköz" : "eszközön vagy belépve", icon: MonitorSmartphone, tone: "text-pink-bright", href: "/biztonsag" },
    {
      label: "Belépések (30 nap)",
      value: String(activity.logins30),
      note: activity.previousLogin ? `Előző: ${formatStamp(activity.previousLogin)}` : "Ez az első belépésed – üdv a csapatban!",
      icon: activity.failures ? CircleAlert : LogIn,
      tone: activity.failures ? "text-amber-300" : "text-white",
      href: "/biztonsag",
    },
  ];

  return (
    <div className="space-y-6">
      {params.udv === "1" && (
        <div className="pg-rise flex items-center gap-4 rounded-2xl border border-rose/25 bg-linear-to-r from-rose/15 to-transparent p-5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-rose/20 text-rose">
            <PartyPopper size={22} aria-hidden />
          </span>
          <div>
            <p className="font-semibold">A fiókod elkészült, a hitelesítő aktív.</p>
            <p className="text-sm text-white/60">Innentől a belépéshez a jelszavad és a telefonod kódja is kell.</p>
          </div>
        </div>
      )}

      {/* ---------- Fejléc ---------- */}
      <section className="pg-hero pg-rise overflow-hidden p-6 sm:p-9">
        <div aria-hidden className="pg-hero-aurora -top-24 -right-10 size-80 bg-pink/30" />
        <div aria-hidden className="pg-hero-aurora -bottom-32 left-1/4 size-72 bg-rose/25" style={{ animationDelay: "-6s" }} />
        <div aria-hidden className="pg-dots pointer-events-none absolute inset-0" />
        {Array.from({ length: 9 }, (_, index) => (
          <span key={index} aria-hidden className="pg-spark" style={{ left: `${52 + ((index * 41) % 46)}%`, top: `${8 + ((index * 29) % 80)}%`, animationDelay: `${(index % 5) * 0.6}s` }} />
        ))}

        <div className="relative grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.22em] text-rose uppercase">
              <Sparkles size={15} aria-hidden /> HR · {today.format(now)}
            </p>
            <h1 className="mt-3 font-display text-4xl leading-[1.05] font-semibold tracking-tight sm:text-5xl">
              {greeting(now)}, <span className="pg-headline">{user.firstName}!</span>{" "}
              <span aria-hidden className="pg-wave text-3xl sm:text-4xl">
                👋
              </span>
            </h1>
            <p className="mt-4 flex max-w-2xl items-start gap-2.5 text-base text-white/75">
              <span aria-hidden className={`mt-2 size-2.5 shrink-0 rounded-full ${status.tone === "bad" ? "animate-pulse bg-red-400" : status.tone === "warn" ? "bg-amber-300" : "bg-emerald-400"}`} />
              {status.text}
            </p>

            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link href="/teendok" className="pg-button group inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold">
                <ListChecks size={17} aria-hidden /> Mai teendők
                <ArrowRight size={16} aria-hidden className="transition group-hover:translate-x-0.5" />
              </Link>
              <AskPajzsi tab="chat" className="inline-flex h-11 items-center gap-2 rounded-xl border border-rose/40 bg-rose/8 px-4 text-sm font-semibold text-rose-bright transition hover:bg-rose/15">
                <Sparkles size={16} aria-hidden /> Kérdezd Pajzsit
              </AskPajzsi>
              <Link href="/munkavallalok/uj" className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/12 px-4 text-sm font-medium text-white/75 transition hover:border-white/30 hover:text-white">
                <UserRoundPlus size={16} aria-hidden /> Új munkatárs
              </Link>
              <Link href="/naptar" className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/12 px-4 text-sm font-medium text-white/75 transition hover:border-white/30 hover:text-white">
                <CalendarDays size={16} aria-hidden /> Naptár
              </Link>
            </div>
          </div>

          <AskPajzsi tab="chat" className="group relative hidden shrink-0 place-items-center lg:grid" aria-label="Pajzsi megnyitása">
            <span aria-hidden className="absolute size-44 rounded-full bg-rose/20 blur-3xl transition group-hover:bg-rose/35" />
            <span className="relative transition group-hover:scale-105">
              <Mascot size={168} mood="happy" float />
            </span>
          </AskPajzsi>
        </div>
      </section>

      {/* ---------- Fő mutatók ---------- */}
      <section aria-label="Fő mutatók" className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        <Kpi href="/munkavallalok?status=aktiv" label="Aktív munkatárs" value={h.aktiv} hint={h.szunetel ? `+ ${h.szunetel} szünetel` : `${h.joiners} belépő e hónapban`} icon={Users} tone="rose" delay={0.05} />
        <Kpi href="/munkavallalok?status=belepes" label="Belépés alatt" value={h.belepes} hint={`${p.onboarding} folyamat nyitva`} icon={UserRoundPlus} tone="pink" delay={0.1} />
        <Kpi href="/lejaratok" label="Lejárt tétel" value={e.expired} hint={`${e.soon} lejár 30 napon belül`} icon={TimerReset} tone={e.expired ? "red" : e.soon ? "amber" : "green"} delay={0.15} />
        <Kpi href="/tavollet" label="Ma távol" value={a.today.length} hint={a.upcoming.length ? `${a.upcoming.length} közelgő távollét` : "nincs közelgő távollét"} icon={CalendarOff} tone="blue" delay={0.2} />
        <Kpi href="/toborzas" label="Nyitott álláshely" value={r.openPositions} hint={`${r.active} jelölt folyamatban`} icon={BriefcaseBusiness} tone="pink" delay={0.25} />
        <Kpi href="/teendok" label="Teendő" value={todos.errors + todos.warnings} hint={todos.errors ? `${todos.errors} sürgős` : "nincs sürgős"} icon={ListChecks} tone={todos.errors ? "red" : todos.warnings ? "amber" : "green"} delay={0.3} />
      </section>

      {/* ---------- Teendők és lejáratok ---------- */}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Mai teendők" icon={ListChecks} action={<More href="/teendok">Mind ({todos.items.length})</More>}>
          {todos.items.length === 0 ? (
            <Calm>Nincs elmaradt vagy sürgős teendő. Szép munka! 💗</Calm>
          ) : (
            <ul className="-mx-2 space-y-0.5">
              {todos.items.slice(0, 6).map((item, index) => (
                <li key={index}>
                  <Link href={item.href} className="pg-row group flex items-start gap-3 rounded-xl px-2 py-2.5">
                    <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${item.level === "error" ? "bg-red-500/15 text-red-300" : "bg-amber-300/12 text-amber-300"}`}>
                      {item.level === "error" ? <AlertOctagon size={16} aria-hidden /> : <AlertTriangle size={16} aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="shrink-0 rounded bg-white/8 px-1.5 py-0.5 text-[0.6rem] font-bold tracking-wide text-white/55 uppercase">{item.area}</span>
                        <span className="truncate text-sm font-semibold">{item.title}</span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-[0.8rem] leading-snug text-white/55">{item.message}</span>
                    </span>
                    <ArrowRight size={15} aria-hidden className="mt-2 shrink-0 text-white/25 transition group-hover:translate-x-0.5 group-hover:text-rose" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Legsürgősebb lejáratok" icon={TimerReset} action={<More href="/lejaratok">{e.expired ? `${e.expired} lejárt · ` : ""}Összes</More>}>
          {e.items.length === 0 ? (
            <Calm>A következő 90 napban nem jár le semmi.</Calm>
          ) : (
            <ul className="-mx-2 space-y-0.5">
              {e.items.slice(0, 6).map((item, index) => (
                <li key={index}>
                  <Link href={`/munkavallalok/${item.employeeId}`} className="pg-row flex items-center gap-3 rounded-xl px-2 py-2.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br from-rose/30 to-pink/20 text-xs font-bold text-rose-bright">
                      {item.name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join("")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{item.name}</span>
                      <span className="block truncate text-xs text-white/50">
                        {item.label} · {formatShortDate(item.date)}
                      </span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[0.7rem] font-semibold ring-1 ${dueTone(item.daysLeft)}`}>{dueText(item.daysLeft)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* ---------- Létszám és távollét ---------- */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel title="Létszám – elmúlt 12 hónap" icon={TrendingUp} action={<More href="/kimutatasok">Kimutatások</More>}>
          <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <span className="text-white/55">
              Állomány: <b className="font-display text-lg text-white">{h.current} fő</b>
            </span>
            <span className="text-white/55">
              E havi belépő: <b className="font-display text-lg text-rose-bright">{h.joiners}</b>
            </span>
            <span className="text-white/55">
              E havi kilépő: <b className={`font-display text-lg ${h.leavers ? "text-amber-300" : "text-white"}`}>{h.leavers}</b>
            </span>
            <span className="text-white/55">
              Fluktuáció (12 hó): <b className="font-display text-lg text-white">{h.fluctuation.toLocaleString("hu-HU")}%</b>
            </span>
          </div>
          <LineChart label="Hó végi létszám az elmúlt 12 hónapban" labels={h.trend.map((row) => row.label)} series={[{ name: "Létszám", values: h.trend.map((row) => row.headcount) }]} height={190} />
          <div className="mt-4 border-t border-white/8 pt-4">
            <BarChart
              label="Belépők és kilépők havonta"
              labels={h.trend.map((row) => row.label)}
              series={[
                { name: "Belépő", values: h.trend.map((row) => row.joiners) },
                { name: "Kilépő", values: h.trend.map((row) => row.leavers) },
              ]}
              height={150}
            />
          </div>
        </Panel>

        <Panel title="Ki van távol?" icon={CalendarOff} action={<More href="/tavollet">Távollétek</More>}>
          {a.today.length === 0 ? (
            <Calm>Ma mindenki dolgozik.</Calm>
          ) : (
            <ul className="-mx-2 space-y-0.5">
              {a.today.slice(0, 5).map((row, index) => (
                <li key={index}>
                  <Link href={`/tavollet/dolgozo/${row.employeeId}`} className="pg-row flex items-center gap-3 rounded-xl px-2 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{row.name}</span>
                      <span className="block truncate text-xs text-white/50">{row.typeLabel}</span>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-white/55">{row.to === data.today ? "csak ma" : `${formatShortDate(row.to)}-ig`}</span>
                  </Link>
                </li>
              ))}
              {a.today.length > 5 && <li className="px-2 pt-1 text-xs text-white/45">+ még {a.today.length - 5} fő</li>}
            </ul>
          )}

          <p className="mt-5 mb-2 text-[0.68rem] font-semibold tracking-[0.16em] text-white/45 uppercase">Következő 10 munkanap</p>
          <div className="flex h-24 items-end gap-1.5" role="img" aria-label={`Távol lévők száma: ${a.days.map((day) => `${day.label} ${day.count}`).join(", ")}`}>
            {a.days.map((day, index) => (
              <div key={day.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${formatShortDate(day.day)}: ${day.count} fő`}>
                <span className="text-[0.65rem] font-semibold text-white/70 tabular-nums">{day.count || ""}</span>
                {day.count ? (
                  <span className="pg-bar block w-full rounded-t-md bg-linear-to-t from-pink/60 to-rose-bright" style={{ height: `${Math.max(10, (day.count / maxAway) * 68)}%`, animationDelay: `${index * 0.04}s` }} />
                ) : (
                  <span className="block h-0.5 w-full rounded-full bg-white/8" />
                )}
                <span className={`text-[0.62rem] ${index === 0 ? "font-bold text-rose" : "text-white/40"}`}>{day.label}</span>
              </div>
            ))}
          </div>

          {a.upcoming.length > 0 && (
            <>
              <p className="mt-5 mb-1 text-[0.68rem] font-semibold tracking-[0.16em] text-white/45 uppercase">Hamarosan</p>
              <ul className="-mx-2">
                {a.upcoming.slice(0, 3).map((row, index) => (
                  <li key={index}>
                    <Link href={`/tavollet/dolgozo/${row.employeeId}`} className="pg-row flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-sm">
                      <span className="min-w-0 truncate">
                        {row.name} <span className="text-white/45">· {row.typeLabel}</span>
                      </span>
                      <span className="shrink-0 text-xs text-white/55">
                        {formatShortDate(row.from)}–{formatShortDate(row.to)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      </div>

      {/* ---------- Toborzás, folyamatok, képzések ---------- */}
      <div className="grid items-start gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        <Panel title="Toborzás" icon={BriefcaseBusiness} action={<More href="/toborzas">Megnyitás</More>}>
          <div className="space-y-2.5">
            {r.stages.map((stage) => (
              <div key={stage.key} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3 text-sm">
                <span className="truncate text-white/65">{stage.label}</span>
                <span className="h-2 overflow-hidden rounded-full bg-white/8">
                  <span
                    className="pg-grow block h-full rounded-full"
                    style={{ width: `${stage.count ? Math.max(5, (stage.count / maxStage) * 100) : 0}%`, background: stage.key === "felveve" ? "linear-gradient(90deg,#34d399,#6ee7b7)" : "linear-gradient(90deg,#e9679b,#f8d4c6)" }}
                  />
                </span>
                <b className="text-right tabular-nums">{stage.count}</b>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-white/50">
            {r.openPositions} nyitott álláshely · {r.openHeadcount} főt keresünk{r.waiting ? ` · ${r.waiting} jelölt válaszra vár` : ""}
          </p>
          {r.interviews.length > 0 && (
            <>
              <p className="mt-4 mb-1 text-[0.68rem] font-semibold tracking-[0.16em] text-white/45 uppercase">Közelgő interjúk</p>
              <ul className="-mx-2">
                {r.interviews.slice(0, 3).map((item, index) => (
                  <li key={index}>
                    <Link href={`/toborzas/${item.positionId}/jelolt/${item.candidateId}`} className="pg-row flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-sm">
                      <span className="min-w-0 truncate">
                        {item.name} <span className="text-white/45">· {item.position}</span>
                      </span>
                      <span className={`shrink-0 text-xs font-semibold ${item.date === data.today ? "text-amber-300" : "text-white/55"}`}>
                        {item.date === data.today ? "ma" : formatShortDate(item.date)} {item.time}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <Panel title="Belépés és kilépés" icon={UserRoundCheck} action={<More href="/be-kilepes">{p.open} nyitott</More>}>
          {p.items.length === 0 ? (
            <Calm>Nincs folyamatban lévő belépés vagy kilépés.</Calm>
          ) : (
            <ul className="space-y-3.5">
              {p.items.slice(0, 5).map((item) => (
                <li key={item.id}>
                  <Link href={`/be-kilepes/${item.id}`} className="group block">
                    <span className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate font-semibold group-hover:text-rose-bright">
                        <span className={`mr-2 rounded px-1.5 py-0.5 text-[0.6rem] font-bold tracking-wide uppercase ${item.kind === "belepes" ? "bg-emerald-400/15 text-emerald-200" : "bg-white/10 text-white/60"}`}>
                          {item.kind === "belepes" ? "Belépés" : "Kilépés"}
                        </span>
                        {item.name}
                      </span>
                      <span className={`shrink-0 text-xs font-semibold ${item.overdue ? "text-red-300" : "text-white/55"}`}>{item.overdue ? `${item.overdue} lejárt lépés` : `${item.percent}%`}</span>
                    </span>
                    <span className="block h-1.5 overflow-hidden rounded-full bg-white/8">
                      <span className="pg-grow block h-full rounded-full" style={{ width: `${item.percent}%`, background: item.overdue ? "linear-gradient(90deg,#f87171,#fbbf24)" : "linear-gradient(90deg,#e9679b,#f8d4c6)" }} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Képzések és évfordulók" icon={GraduationCap} action={<More href="/kepzesek">Képzések</More>} className="lg:col-span-2 2xl:col-span-1">
          {t.upcoming.length === 0 ? (
            <p className="text-sm text-white/55">Nincs beütemezett képzés.</p>
          ) : (
            <ul className="-mx-2">
              {t.upcoming.slice(0, 3).map((item) => (
                <li key={item.id}>
                  <Link href={`/kepzesek/${item.id}`} className="pg-row flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-sm">
                    <span className="min-w-0 truncate">
                      {item.name} <span className="text-white/45">· {item.participants} fő</span>
                    </span>
                    <span className="shrink-0 text-xs text-white/55">{formatShortDate(item.date)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {(t.certExpired > 0 || t.certSoon > 0 || t.missingResults > 0) && (
            <p className="mt-3 flex flex-wrap gap-2 text-xs">
              {t.certExpired > 0 && <span className="rounded-full bg-red-500/15 px-2.5 py-1 font-semibold text-red-200">{t.certExpired} lejárt tanúsítvány</span>}
              {t.certSoon > 0 && <span className="rounded-full bg-amber-300/12 px-2.5 py-1 font-semibold text-amber-200">{t.certSoon} lejár 30 napon belül</span>}
              {t.missingResults > 0 && <span className="rounded-full bg-white/8 px-2.5 py-1 font-semibold text-white/70">{t.missingResults} képzésnél hiányzik az eredmény</span>}
            </p>
          )}

          <p className="mt-5 mb-1 flex items-center gap-1.5 text-[0.68rem] font-semibold tracking-[0.16em] text-white/45 uppercase">
            <PartyPopper size={12} aria-hidden className="text-rose" /> Munkaévfordulók (30 nap)
          </p>
          {data.anniversaries.length === 0 ? (
            <p className="text-sm text-white/55">A következő 30 napban nincs évforduló.</p>
          ) : (
            <ul className="-mx-2">
              {data.anniversaries.slice(0, 4).map((item) => (
                <li key={item.employeeId}>
                  <Link href={`/munkavallalok/${item.employeeId}`} className="pg-row flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-sm">
                    <span className="min-w-0 truncate">
                      {item.name} <span className={item.years % 5 === 0 ? "font-semibold text-rose-bright" : "text-white/45"}>· {item.years}. év</span>
                    </span>
                    <span className="shrink-0 text-xs text-white/55">{item.daysLeft === 0 ? "ma 🎉" : formatShortDate(item.date)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* ---------- Modulok ---------- */}
      <section>
        <h2 className="mb-4 font-display text-lg font-semibold">Minden HR-terület</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {modules.map(({ href, title, text, icon: Icon, count }, index) => (
            <Link key={href} href={href} className="pg-work pg-rise group flex items-center gap-3.5 p-4" style={{ animationDelay: `${0.1 + index * 0.03}s` }}>
              <span className="pg-chip-icon grid size-11 shrink-0 place-items-center rounded-xl transition group-hover:scale-110">
                <Icon size={20} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{title}</span>
                <span className="block truncate text-xs text-white/50">{text}</span>
              </span>
              {count ? (
                <span className="shrink-0 rounded-full bg-white/7 px-2.5 py-1 text-[0.7rem] font-semibold text-white/70">{count}</span>
              ) : (
                <ArrowRight size={16} aria-hidden className="shrink-0 text-white/30 transition group-hover:translate-x-0.5 group-hover:text-rose" />
              )}
            </Link>
          ))}
        </div>
      </section>

      {/* ---------- Fiók ---------- */}
      <section aria-label="Fiókbiztonság" className="grid gap-3 sm:grid-cols-3">
        {account.map(({ label, value, note, icon: Icon, tone, href }) => {
          const body = (
            <>
              <Icon size={17} aria-hidden className={`shrink-0 ${tone}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs text-white/50">{label}</span>
                <span className="block truncate text-xs text-white/35">{note}</span>
              </span>
              <span className={`shrink-0 text-sm font-semibold ${tone}`}>{value}</span>
            </>
          );
          const className = "flex items-center gap-3 rounded-2xl border border-white/8 bg-white/3 px-4 py-3";
          return href ? (
            <Link key={label} href={href} className={`${className} transition hover:bg-white/6`}>
              {body}
            </Link>
          ) : (
            <div key={label} className={className}>
              {body}
            </div>
          );
        })}
      </section>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="pg-skeleton h-64 rounded-[2rem]" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="pg-skeleton h-32 rounded-3xl" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="pg-skeleton h-80 rounded-3xl" />
        <div className="pg-skeleton h-80 rounded-3xl" />
      </div>
    </div>
  );
}
