"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlarmClockCheck,
  Bug,
  CalendarHeart,
  CalendarOff,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Copy,
  CornerDownRight,
  FileSignature,
  HeartHandshake,
  Mail,
  Scale,
  Sparkles,
  TimerReset,
  type LucideIcon,
} from "lucide-react";
import type { ToolKey } from "@/lib/hr-tools";
import type { BriefingItem, PajzsiApi } from "@/components/pajzsi/api";
import { CARD_KEYS, DataCard, SearchCard, ToolCard, type CardKey } from "@/components/pajzsi/cards";
import { Mascot, type Mood } from "@/components/pajzsi/mascot";
import type { Insights } from "@/lib/pajzsi-types";

export type Turn = { role: "user" | "assistant"; content: string; error?: boolean; typed?: boolean };
export type TabKey = "chat" | "todo" | "stats" | "search" | "tools" | "ticket";

/** A válaszokban kattinthatóvá tett belső útvonalak (a hosszabb előbb, hogy a „/munkavallalok/uj” egészben legyen link). */
const ROUTES = [
  "/munkavallalok/uj",
  "/dokumentumok/uj",
  "/tavollet/keret",
  "/munkavallalok",
  "/kalkulatorok",
  "/kommunikacio",
  "/dokumentumok",
  "/kimutatasok",
  "/be-kilepes",
  "/lejaratok",
  "/szervezet",
  "/biztonsag",
  "/tavollet",
  "/kepzesek",
  "/toborzas",
  "/teendok",
  "/naptar",
  "/jog",
];
const INLINE = new RegExp(`(\\*\\*[^*\\n]+\\*\\*|\`[^\`\\n]+\`|(?<![\\w/])(?:${ROUTES.map((route) => route.replaceAll("/", "\\/")).join("|")})(?![\\w-]))`, "g");
const BLOCK = /\[\[(kartya|kereses|kalkulator):([^\]\n]{1,80})\]\]/g;
const SUGGESTION = /\[\[javaslat:([^\]\n]{1,80})\]\]/g;
const TOOL_KEYS: ToolKey[] = ["szabadsag", "felmondas", "hatarido", "ber"];

/** A válasz szövege a folytatási javaslatok nélkül, és külön a javaslatok. */
export function splitReply(text: string) {
  const suggestions = [...text.matchAll(SUGGESTION)].map((match) => match[1].trim()).filter(Boolean);
  const body = text
    .replace(SUGGESTION, "")
    // Gépelés közben a félig megérkezett jel ne látsszon.
    .replace(/\[\[[^\]]*$/, "")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd();
  return { body, suggestions: [...new Set(suggestions)].slice(0, 3) };
}

/** A vágólapra kerülő, jelek nélküli szöveg. */
export const plainReply = (text: string) =>
  splitReply(text)
    .body.replace(BLOCK, "")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const TONE: Record<BriefingItem["tone"], string> = {
  ok: "border-emerald-400/25 bg-emerald-400/8 text-emerald-100",
  info: "border-white/10 bg-white/4 text-white/75",
  warn: "border-amber-300/30 bg-amber-300/10 text-amber-100",
  bad: "border-red-400/35 bg-red-500/12 text-red-100",
};
const DOT: Record<BriefingItem["tone"], string> = { ok: "bg-emerald-400", info: "bg-white/40", warn: "bg-amber-300", bad: "bg-red-400" };

type Extras = { insights: Insights | null; api: PajzsiApi; onTool: (tool: ToolKey) => void };

function inline(line: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of line.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) parts.push(line.slice(last, index));
    const token = match[0];
    parts.push(
      token.startsWith("**") ? (
        <strong key={index} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      ) : token.startsWith("`") ? (
        <code key={index} className="rounded bg-white/10 px-1 py-px font-mono text-[0.85em] text-rose-bright">
          {token.slice(1, -1)}
        </code>
      ) : (
        <Link key={index} href={token} className="font-medium text-rose underline decoration-rose/40 underline-offset-2 hover:decoration-rose">
          {token}
        </Link>
      ),
    );
    last = index + token.length;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts;
}

function block(kind: string, value: string, key: number, extras?: Extras) {
  if (!extras) return null;
  const arg = value.trim();
  if (kind === "kartya" && CARD_KEYS.includes(arg as CardKey)) return <DataCard key={key} kind={arg as CardKey} data={extras.insights} />;
  if (kind === "kereses" && arg.length >= 2) return <SearchCard key={key} query={arg} api={extras.api} />;
  if (kind === "kalkulator" && TOOL_KEYS.includes(arg as ToolKey)) return <ToolCard key={key} tool={arg as ToolKey} onOpen={extras.onTool} />;
  return null;
}

/** Egy sor: a benne lévő kártyajelek külön blokként, a szöveg sorközi formázással. */
function renderLine(line: string, key: number, extras?: Extras, wrap: (children: ReactNode[]) => ReactNode = (children) => <span className="block">{children}</span>) {
  const pieces: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const match of line.matchAll(BLOCK)) {
    const index = match.index ?? 0;
    const before = line.slice(last, index).trim();
    if (before) pieces.push(<Fragment key={`t${n}`}>{wrap(inline(before))}</Fragment>);
    pieces.push(block(match[1], match[2], n, extras));
    last = index + match[0].length;
    n += 1;
  }
  const rest = line.slice(last).trim();
  if (rest || !pieces.length) pieces.push(<Fragment key="rest">{wrap(inline(last ? rest : line))}</Fragment>);
  return <Fragment key={key}>{pieces}</Fragment>;
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());

/**
 * Kis, biztonságos „markdown”: **félkövér**, `kód`, felsorolás, számozott lista, címsor, táblázat, kattintható belső
 * útvonalak és élő adatkártyák. React-elemeket épít, HTML-t soha.
 */
export function RichText({ text, extras }: { text: string; extras?: Extras }) {
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trimEnd();
    if (!line.trim()) {
      out.push(<span key={index} className="block h-2" />);
      continue;
    }
    // Táblázat: egymást követő, „|”-rel kezdődő sorok.
    if (line.trimStart().startsWith("|") && lines[index + 1]?.trimStart().startsWith("|")) {
      const rows: string[] = [];
      let end = index;
      while (end < lines.length && lines[end].trimStart().startsWith("|")) {
        rows.push(lines[end]);
        end += 1;
      }
      const body = rows.filter((row) => !/^\s*\|?[\s:|-]+\|?\s*$/.test(row)).map(cells);
      out.push(
        <span key={index} className="my-1 block overflow-x-auto rounded-xl border border-white/10 [scrollbar-width:thin]">
          <table className="w-full border-collapse text-left text-[0.74rem]">
            <thead>
              <tr className="bg-white/8">
                {body[0]?.map((cell, c) => (
                  <th key={c} className="px-2.5 py-1.5 font-semibold text-rose-bright">
                    {inline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.slice(1).map((row, r) => (
                <tr key={r} className="border-t border-white/8">
                  {row.map((cell, c) => (
                    <td key={c} className="px-2.5 py-1.5 align-top text-white/80">
                      {inline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </span>,
      );
      index = end - 1;
      continue;
    }
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    if (heading) {
      out.push(
        <span key={index} className="mt-1 block font-display text-[0.9rem] font-semibold text-rose-bright">
          {inline(heading[1].replace(/\*\*/g, ""))}
        </span>,
      );
      continue;
    }
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (bullet) {
      out.push(
        renderLine(bullet[1], index, extras, (children) => (
          <span className="flex gap-2 pl-1">
            <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-rose" />
            <span className="min-w-0">{children}</span>
          </span>
        )),
      );
      continue;
    }
    const numbered = /^\s*(\d{1,2})[.)]\s+(.*)$/.exec(line);
    if (numbered) {
      out.push(
        renderLine(numbered[2], index, extras, (children) => (
          <span className="flex gap-2">
            <span aria-hidden className="mt-0.5 grid size-[1.15rem] shrink-0 place-items-center rounded-full bg-rose/20 text-[0.62rem] font-bold text-rose-bright tabular-nums">
              {numbered[1]}
            </span>
            <span className="min-w-0">{children}</span>
          </span>
        )),
      );
      continue;
    }
    out.push(renderLine(line, index, extras));
  }
  return <>{out}</>;
}

/** Betűnként „begépelődő” válasz (csökkentett mozgásnál azonnal megjelenik). */
function Typed({ text, extras, onDone, onTick }: { text: string; extras: Extras; onDone: () => void; onTick: () => void }) {
  const [length, setLength] = useState(0);
  const done = useRef(onDone);
  const tick = useRef(onTick);
  useEffect(() => {
    done.current = onDone;
    tick.current = onTick;
  });
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const instant = setTimeout(() => {
        setLength(text.length);
        done.current();
      }, 0);
      return () => clearTimeout(instant);
    }
    // Hosszabb válasz gyorsabban gépelődik, hogy legfeljebb ~3 másodpercig tartson.
    const step = Math.max(2, Math.ceil(text.length / 170));
    const timer = setInterval(() => {
      setLength((current) => {
        const next = Math.min(text.length, current + step);
        if (next >= text.length) {
          clearInterval(timer);
          queueMicrotask(() => done.current());
        }
        return next;
      });
      tick.current();
    }, 16);
    return () => clearInterval(timer);
  }, [text]);
  return (
    <span className={length < text.length ? "pg-caret" : undefined}>
      <RichText text={splitReply(text.slice(0, length)).body} extras={extras} />
    </span>
  );
}

/**
 * Amit Pajzsi tud: a kártya egy kattintással elküldi a kérdést. A `local` kártyák az adatbázisból azonnal válaszolnak
 * (AI nélkül is), a többi az AI-hoz megy.
 */
const CAPABILITIES: { title: string; line: string; icon: LucideIcon; ask?: string; local?: string }[] = [
  { title: "Mi a legsürgősebb ma?", line: "Lejárt tételek, elmaradt teendők", icon: AlarmClockCheck, ask: "Mi a legsürgősebb teendőm ma?", local: "Ezek várnak rád most, a sürgősekkel az elején:\n[[kartya:teendok]]" },
  { title: "Ki van ma távol?", line: "Szabadság, betegség, hamarosan", icon: CalendarOff, ask: "Ki van ma távol?", local: "Így áll ma a csapat:\n[[kartya:tavol]]" },
  { title: "Közelgő lejáratok", line: "Orvosi, igazolvány, képesítés", icon: TimerReset, ask: "Mutasd a közelgő lejáratokat!", local: "A legközelebbi lejáratok, sürgősség szerint:\n[[kartya:lejaratok]]" },
  { title: "Munkajogi kérdés", line: "Szabadság, felmondás, munkaidő", icon: Scale, ask: "Mennyi a felmondási idő és jár-e végkielégítés 12 év munkaviszony után, ha a munkáltató mond fel?" },
  { title: "Levél percek alatt", line: "Ajánlat, elutasítás, körlevél", icon: Mail, ask: "Írj egy kedves, rövid állásajánlat-levelet vagyonőr munkakörre." },
  { title: "Interjúkérdések", line: "Munkakörre szabva", icon: HeartHandshake, ask: "Adj 8 jó interjúkérdést vagyonőr jelöltnek, rövid magyarázattal, hogy mire figyeljek a válaszban." },
  { title: "Belépési lista", line: "Mi kell az első napig?", icon: ClipboardCheck, ask: "Készíts ellenőrzőlistát egy új vagyonőr belépéséhez az első munkanapig, határidőkkel." },
  { title: "Munkaköri leírás", line: "Vázlat percek alatt", icon: FileSignature, ask: "Írj munkaköri leírás vázlatot objektumvezető munkakörre." },
  { title: "Szabadság-számítás", line: "Életkor, gyermekek, évközi belépés", icon: CalendarHeart, ask: "Mennyi szabadság jár?", local: "Add meg az adatokat, és azonnal kiszámolom – évközi belépésnél az arányos részt is:\n[[kalkulator:szabadsag]]" },
  { title: "Hiba bejelentése", line: "A fejlesztő azonnal látja", icon: Bug },
];

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(plainReply(text));
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {}
      }}
      className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.66rem] font-medium text-white/40 transition hover:bg-white/8 hover:text-white"
    >
      {copied ? <Check size={11} aria-hidden className="text-emerald-300" /> : <Copy size={11} aria-hidden />}
      {copied ? "Másolva" : "Másolás"}
    </button>
  );
}

export function ChatTab({
  turns,
  pending,
  briefing,
  insights,
  api,
  aiOn,
  firstName,
  onSend,
  onLocal,
  onOpenTab,
  onTool,
  onTyped,
  onMood,
}: {
  turns: Turn[];
  pending: boolean;
  briefing: BriefingItem[] | null;
  insights: Insights | null;
  api: PajzsiApi;
  aiOn: boolean;
  firstName?: string;
  onSend: (text: string) => void;
  onLocal: (question: string, answer: string) => void;
  onOpenTab: (tab: TabKey) => void;
  onTool: (tool: ToolKey) => void;
  onTyped: (index: number) => void;
  onMood: (mood: Mood | null) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const scroll = () => listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  const extras: Extras = { insights, api, onTool };

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [turns.length, pending, briefing]);

  const fresh = turns.length === 0;
  const lastIndex = turns.length - 1;
  const last = turns[lastIndex];
  const suggestions = last && last.role === "assistant" && !last.error && last.typed !== false && !pending ? splitReply(last.content).suggestions : [];

  return (
    <div ref={listRef} aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm leading-relaxed [scrollbar-width:thin]">
      {fresh && (
        <div className="pg-pop flex flex-col items-center pt-1 text-center">
          <Mascot size={92} mood="happy" float />
          <h2 className="mt-1 font-display text-2xl font-semibold">
            Szia{firstName ? `, ${firstName}` : ""}! <span className="pg-accent-text">Pajzsi</span> vagyok
          </h2>
          <p className="mt-1 max-w-[20rem] text-[0.82rem] text-white/60">
            A HR védőangyala. Látom a mai helyzetet, megkeresek bárkit, számolok, levelet írok, és válaszolok a munkajogi kérdésekre. 💗
          </p>
        </div>
      )}

      {fresh && briefing === null && (
        <div className="space-y-2" aria-hidden>
          <div className="pg-skeleton h-10 rounded-xl" />
          <div className="pg-skeleton h-10 rounded-xl" />
        </div>
      )}
      {fresh && briefing && briefing.length > 0 && (
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 px-1 text-[0.68rem] font-bold tracking-[0.16em] text-white/40 uppercase">
            <Clock size={11} aria-hidden /> Mai helyzet
          </p>
          {briefing.map((item, index) => {
            const body = (
              <>
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${DOT[item.tone]} ${item.tone === "bad" ? "animate-pulse" : ""}`} aria-hidden />
                <span className="min-w-0 flex-1 text-[0.8125rem] leading-snug">{item.text}</span>
                {item.href && <ChevronRight size={15} aria-hidden className="mt-0.5 shrink-0 opacity-50" />}
              </>
            );
            const cls = `pg-pop flex items-start gap-2.5 rounded-xl border px-3 py-2 ${TONE[item.tone]}`;
            const style = { animationDelay: `${index * 60}ms` };
            return item.href ? (
              <Link key={index} href={item.href} style={style} className={`${cls} transition hover:brightness-125`}>
                {body}
              </Link>
            ) : (
              <div key={index} style={style} className={cls}>
                {body}
              </div>
            );
          })}
        </div>
      )}

      {fresh && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 px-1 text-[0.68rem] font-bold tracking-[0.16em] text-white/40 uppercase">
            <Sparkles size={11} aria-hidden /> Próbáld ki
          </p>
          <div className="grid grid-cols-2 gap-2">
            {CAPABILITIES.map(({ title, line, icon: Icon, ask, local }, index) => {
              const disabled = Boolean(ask) && !local && !aiOn;
              return (
                <button
                  key={title}
                  type="button"
                  onClick={() => (!ask ? onOpenTab("ticket") : local ? onLocal(ask, local) : onSend(ask))}
                  disabled={disabled}
                  title={disabled ? "Az AI-csevegés nincs bekapcsolva" : undefined}
                  style={{ animationDelay: `${index * 45}ms` }}
                  className="pg-pop group relative overflow-hidden rounded-2xl border border-white/10 bg-linear-to-br from-white/7 to-white/2 p-3 text-left transition enabled:hover:-translate-y-0.5 enabled:hover:border-rose/50 enabled:hover:shadow-[0_12px_30px_-14px_rgba(232,167,150,0.6)] disabled:opacity-45"
                >
                  <span aria-hidden className="absolute -top-6 -right-6 size-16 rounded-full bg-rose/10 blur-xl transition group-hover:bg-rose/25" />
                  <span className="flex items-center justify-between">
                    <span className="grid size-8 place-items-center rounded-lg bg-pink/25 text-rose transition group-enabled:group-hover:bg-rose group-enabled:group-hover:text-ink-950">
                      <Icon size={16} aria-hidden />
                    </span>
                    {local && <span className="rounded-full bg-emerald-400/12 px-1.5 py-px text-[0.56rem] font-bold tracking-wide text-emerald-200 uppercase">élő adat</span>}
                  </span>
                  <b className="mt-2 block text-[0.78rem] leading-tight">{title}</b>
                  <span className="mt-0.5 block text-[0.66rem] leading-snug text-white/45">{line}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {turns.map((turn, index) =>
        turn.role === "user" ? (
          <div key={index} className="pg-pop flex justify-end">
            <div className="max-w-[85%] rounded-2xl rounded-br-md bg-linear-to-br from-pink to-[#b8476f] px-3.5 py-2.5 whitespace-pre-wrap text-white shadow-lg shadow-pink/30">{turn.content}</div>
          </div>
        ) : (
          <div key={index} className="pg-pop group/turn flex gap-2.5">
            <span className="mt-0.5 shrink-0">
              <Mascot size={28} mood={turn.typed === false ? "talk" : "idle"} />
            </span>
            <div className="min-w-0 max-w-[90%] flex-1">
              <div className={`space-y-0.5 rounded-2xl rounded-tl-md px-3.5 py-2.5 ${turn.error ? "border border-red-400/30 bg-red-500/10 text-red-100" : "border border-white/8 bg-white/7 text-white/90"}`}>
                {turn.typed === false && !turn.error ? (
                  <Typed
                    text={turn.content}
                    extras={extras}
                    onTick={scroll}
                    onDone={() => {
                      onTyped(index);
                      onMood(null);
                    }}
                  />
                ) : (
                  <RichText text={turn.error ? turn.content : splitReply(turn.content).body} extras={extras} />
                )}
              </div>
              {!turn.error && turn.typed !== false && (
                <div className={`mt-0.5 flex transition ${index === lastIndex ? "opacity-100" : "opacity-0 group-hover/turn:opacity-100 focus-within:opacity-100"}`}>
                  <CopyButton text={turn.content} />
                </div>
              )}
            </div>
          </div>
        ),
      )}

      {suggestions.length > 0 && aiOn && (
        <div className="flex flex-wrap gap-1.5 pl-9">
          {suggestions.map((suggestion, index) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onSend(suggestion)}
              style={{ animationDelay: `${index * 70}ms` }}
              className="pg-pop flex items-center gap-1 rounded-full border border-rose/35 bg-rose/8 px-2.5 py-1 text-[0.72rem] font-medium text-rose-bright transition hover:border-rose/70 hover:bg-rose/15"
            >
              <CornerDownRight size={11} aria-hidden /> {suggestion}
            </button>
          ))}
        </div>
      )}

      {pending && (
        <div className="pg-pop flex items-center gap-2.5" role="status" aria-label="Pajzsi gondolkodik">
          <Mascot size={28} mood="think" />
          <div className="flex gap-1 rounded-2xl rounded-tl-md border border-white/8 bg-white/7 px-4 py-3">
            {[0, 1, 2].map((n) => (
              <span key={n} className="pg-dot size-1.5 rounded-full bg-rose" style={{ animationDelay: `${n * 0.18}s` }} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
