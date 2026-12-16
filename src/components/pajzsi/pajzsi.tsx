"use client";

import { usePathname } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, BarChart3, Bug, Calculator as CalculatorIcon, CircleAlert, ListChecks, LoaderCircle, Maximize2, MessageCircleHeart, Minimize2, RotateCcw, Search, X, type LucideIcon } from "lucide-react";
import type { ToolKey } from "@/lib/hr-tools";
import type { BriefingItem, PajzsiApi } from "@/components/pajzsi/api";
import { ChatTab, type TabKey, type Turn } from "@/components/pajzsi/chat";
import { Mascot, type Mood } from "@/components/pajzsi/mascot";
import { Loading, SearchTab, StatsTab, TodoTab, ToolsTab } from "@/components/pajzsi/tabs";
import { TicketForm } from "@/components/pajzsi/ticket";
import { INSIGHTS_EVENT, navBadges, type Insights } from "@/lib/pajzsi-types";

const STORAGE_KEY = "pg-hr-pajzsi-v2";
const BUBBLE_KEY = "pg-hr-pajzsi-bubble";
const WIDE_KEY = "pg-hr-pajzsi-wide";

/** Bármelyik oldal megnyithatja vele a bejelentést: `window.dispatchEvent(new CustomEvent(PAJZSI_TICKET_EVENT, { detail }))`. */
export const PAJZSI_TICKET_EVENT = "pajzsi:ticket";
export type PajzsiTicketDetail = { text?: string; diagnostics?: string[] };
/** Bármelyik oldal megnyithatja Pajzsit egy füllel vagy kész kérdéssel: `{ tab?: "todo" | …, ask?: "…" }`. */
export const PAJZSI_OPEN_EVENT = "pajzsi:open";
export type PajzsiOpenDetail = { tab?: Exclude<TabKey, "ticket">; ask?: string; tool?: ToolKey };

const clock = () => new Date().toLocaleTimeString("hu-HU", { timeZone: "Europe/Budapest", hour: "2-digit", minute: "2-digit", second: "2-digit" });
/** E-mail-címek és hosszú tokenek kitakarása a technikai naplóból. */
const scrub = (value: string) =>
  value
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[e-mail]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[azonosító]")
    .slice(0, 240);

const TABS: { key: Exclude<TabKey, "ticket">; label: string; icon: LucideIcon }[] = [
  { key: "chat", label: "Pajzsi", icon: MessageCircleHeart },
  { key: "todo", label: "Teendő", icon: ListChecks },
  { key: "stats", label: "Számok", icon: BarChart3 },
  { key: "search", label: "Kereső", icon: Search },
  { key: "tools", label: "Eszközök", icon: CalculatorIcon },
];

const SUBTITLE: Record<Mood, string> = {
  idle: "A HR védőangyala",
  think: "Gondolkodom…",
  talk: "Válaszolok…",
  happy: "Örülök, hogy segíthettem! 💗",
};

/** AI nélkül is válaszol az adatkérdésekre: kulcsszó alapján a megfelelő élő kártyát mutatja. */
function localAnswer(message: string): string {
  const text = message
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  const rules: [RegExp, string][] = [
    [/teendo|surgos|feladat|mivel kezd/, "Ezek várnak rád most:\n[[kartya:teendok]]"],
    [/lejar|orvosi|igazolvany|alkalmassag/, "A legközelebbi lejáratok:\n[[kartya:lejaratok]]"],
    [/tavol|szabadsagon|beteg|ki van/, "Így áll ma a csapat:\n[[kartya:tavol]]"],
    [/letszam|hanyan|fluktuacio|belepo|kilepo/, "A létszám alakulása:\n[[kartya:letszam]]"],
    [/toborz|jelolt|interju|allashely/, "A toborzás állása:\n[[kartya:toborzas]]"],
    [/kepzes|oktatas|tanusitvany/, "Képzések és tanúsítványok:\n[[kartya:kepzesek]]"],
    [/belepes|kilepes|onboarding|folyamat/, "A nyitott be- és kilépési folyamatok:\n[[kartya:folyamatok]]"],
    [/evfordulo|jubileum/, "Közelgő munkaévfordulók:\n[[kartya:evfordulok]]"],
    [/felmond|vegkielegit/, "Számoljuk ki együtt:\n[[kalkulator:felmondas]]"],
    [/szabadsag|potszabadsag/, "Add meg az adatokat, és kiszámolom:\n[[kalkulator:szabadsag]]"],
    [/hatarido|munkanap|probaido/, "Itt a határidő-számoló:\n[[kalkulator:hatarido]]"],
    [/ber|netto|brutto|koltseg/, "Itt a bérköltség-becslő:\n[[kalkulator:ber]]"],
  ];
  const hit = rules.find(([pattern]) => pattern.test(text));
  if (hit) return hit[1];
  const words = message.trim().split(/\s+/);
  if (words.length <= 3 && message.trim().length >= 3) return `Megkerestem a rendszerben:\n[[kereses:${message.trim().slice(0, 60)}]]`;
  return "Az AI-csevegés most nincs bekapcsolva, de az élő adatokat így is megmutatom: kérdezz a teendőkről, lejáratokról, távollétekről, létszámról, vagy írd be valakinek a nevét. A **Kereső** és az **Eszközök** fül is működik.";
}

/** Oldalváltáskor szól (a usePathname Suspense-határt kíván, ezért külön komponens). */
function RouteWatcher({ onChange }: { onChange: (path: string) => void }) {
  const pathname = usePathname();
  const first = useRef(true);
  const handler = useRef(onChange);
  useEffect(() => {
    handler.current = onChange;
  });
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    handler.current(pathname);
  }, [pathname]);
  return null;
}

export function Pajzsi({ api, aiOn, defaultOpen = false }: { api: PajzsiApi; aiOn: boolean; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [wide, setWide] = useState(false);
  const [tab, setTab] = useState<TabKey>("chat");
  const [tool, setTool] = useState<ToolKey | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [briefing, setBriefing] = useState<BriefingItem[] | null>(null);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [insightsFailed, setInsightsFailed] = useState(false);
  // Sima állapot (nem átmenet): a függő válasz így nem tartja vissza az oldalak közti navigációt.
  const [pending, setPending] = useState(false);
  const [override, setOverride] = useState<Mood | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [ticketVersion, setTicketVersion] = useState(0);
  const [ticketOpened, setTicketOpened] = useState(false);
  const [ticketSeed, setTicketSeed] = useState("");
  const [ticketPage, setTicketPage] = useState("/");
  const [ticketDiagnostics, setTicketDiagnostics] = useState<string[]>([]);
  const [bubble, setBubble] = useState<string | null>(null);
  const conversation = useRef(0);
  const lastInput = useRef(0);
  const lastRefresh = useRef(0);
  const clientIssues = useRef<string[]>([]);
  const panelRef = useRef<HTMLElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const typing = turns.some((turn) => turn.role === "assistant" && turn.typed === false && !turn.error);
  const mood: Mood = override ?? (pending ? "think" : typing ? "talk" : "idle");

  const celebrate = () => {
    setOverride("happy");
    setTimeout(() => setOverride(null), 2600);
  };

  const refreshInsights = useCallback(() => {
    lastRefresh.current = Date.now();
    api
      .insights()
      .then((data) => {
        setInsights(data);
        setInsightsFailed(false);
        window.dispatchEvent(new CustomEvent(INSIGHTS_EVENT, { detail: navBadges(data) }));
      })
      .catch(() => setInsightsFailed(true));
  }, [api]);

  // Az összesítők a háttérben töltődnek be (a jelvényekhez), majd 5 percenként frissülnek – de csak akkor, ha a lap
  // látszik, és az elmúlt 10 percben volt felhasználói tevékenység. A magára hagyott lap így nem tartja életben a
  // munkamenetet: a 60 perces tétlenségi kiléptetés valóban működik.
  useEffect(() => {
    const active = () => {
      lastInput.current = Date.now();
    };
    active();
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    for (const name of events) window.addEventListener(name, active, { passive: true });
    const first = setTimeout(refreshInsights, 1200);
    const interval = setInterval(() => {
      if (!document.hidden && Date.now() - lastInput.current < 10 * 60_000) refreshInsights();
    }, 5 * 60_000);
    return () => {
      for (const name of events) window.removeEventListener(name, active);
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [refreshInsights]);

  const alerts = insights ? insights.todos.errors : 0;
  const tabBadge: Partial<Record<TabKey, number>> = insights ? { todo: insights.todos.errors } : {};

  // A böngészőben fellépő hibák rövid, kitakart naplója: a bejelentéshez automatikusan mellékeljük.
  useEffect(() => {
    const push = (line: string) => {
      clientIssues.current = [...clientIssues.current, `${clock()} ${window.location.pathname} · ${scrub(line)}`].slice(-8);
    };
    const onError = (event: ErrorEvent) => push(`Hiba: ${event.message || "ismeretlen"}`);
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason instanceof Error ? event.reason.message : String(event.reason ?? "ismeretlen");
      push(`Elutasított művelet: ${reason}`);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  // Köszöntő buborék: egyszer egy munkamenetben, az első összesítő megérkezése után.
  useEffect(() => {
    if (open || !insights) return;
    let seen = false;
    try {
      seen = sessionStorage.getItem(BUBBLE_KEY) === "1";
    } catch {}
    if (seen) return;
    const show = setTimeout(() => {
      setBubble(alerts > 0 ? `${alerts} sürgős teendő vár – megmutassam? 💗` : "Szia! Pajzsi vagyok, segíthetek? 💗");
      try {
        sessionStorage.setItem(BUBBLE_KEY, "1");
      } catch {}
    }, 1800);
    return () => clearTimeout(show);
  }, [open, insights, alerts]);

  // A buborék magától eltűnik.
  useEffect(() => {
    if (!bubble) return;
    const hide = setTimeout(() => setBubble(null), 9000);
    return () => clearTimeout(hide);
  }, [bubble]);

  // A mentett beszélgetés és ablakméret betöltése egyszer, a megjelenéskor.
  useEffect(() => {
    const restore = setTimeout(() => {
      try {
        const saved = sessionStorage.getItem(STORAGE_KEY);
        if (saved) setTurns((current) => (current.length ? current : (JSON.parse(saved) as Turn[]).map((turn) => ({ ...turn, typed: true }))));
        setWide(localStorage.getItem(WIDE_KEY) === "1");
      } catch {}
      setLoaded(true);
    }, 0);
    return () => clearTimeout(restore);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(turns.slice(-24)));
    } catch {}
  }, [turns, loaded]);

  function toggleWide() {
    setWide((value) => {
      try {
        localStorage.setItem(WIDE_KEY, value ? "0" : "1");
      } catch {}
      return !value;
    });
  }

  function close() {
    setOpen(false);
    launcherRef.current?.focus();
  }

  function toggle() {
    setBubble(null);
    setOpen((value) => !value);
  }

  // A „Mai helyzet” és az összesítők minden megnyitáskor frissülnek (a régi addig is látszik).
  useEffect(() => {
    if (!open) return;
    api
      .briefing()
      .then(setBriefing)
      .catch(() => setBriefing((current) => current ?? []));
    refreshInsights();
  }, [open, api, refreshInsights]);

  useEffect(() => {
    if (!open) return;
    if (tab === "chat") inputRef.current?.focus();
    if (tab === "search") searchRef.current?.focus();
  }, [open, tab]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      // Escape csak akkor zár, ha a fókusz az ablakban (vagy sehol) van – az oldal saját mezőibe gépelve nem.
      if (event.key === "Escape" && open) {
        const target = event.target as Node | null;
        if (!target || target === document.body || panelRef.current?.contains(target) || launcherRef.current?.contains(target)) close();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (event.shiftKey) {
          // Ctrl/⌘+Shift+K: egyenesen a keresőbe.
          setBubble(null);
          setTab("search");
          setOpen(true);
        } else toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function openTool(next: ToolKey | null) {
    setTool(next);
    setTab("tools");
  }

  /** Az adatbázisból azonnal megválaszolt kérdés (AI nélkül). */
  function answerLocally(question: string, answer: string) {
    if (pending) return;
    setTab("chat");
    setDraft("");
    setTurns((current) => [...current, { role: "user", content: question }, { role: "assistant", content: answer, typed: true }]);
  }

  function send(content: string) {
    const message = content.trim();
    if (!message || pending) return;
    if (!aiOn) return answerLocally(message, localAnswer(message));
    const next: Turn[] = [...turns, { role: "user", content: message }];
    setTurns(next);
    setDraft("");
    setTab("chat");
    setPending(true);
    const mine = conversation.current;
    const history = next.filter((turn) => !turn.error).map(({ role, content: text }) => ({ role, content: text }));
    // Ha közben új beszélgetés indult, a régi kérdésre érkező válasz már nem kerül be.
    const append = (turn: Turn) => {
      if (conversation.current === mine) setTurns((current) => [...current, turn]);
    };
    api
      .ask(history, window.location.pathname)
      .then((result) => append(result.reply ? { role: "assistant", content: result.reply, typed: false } : { role: "assistant", content: result.error ?? "Hiba történt.", error: true }))
      .catch(() => append({ role: "assistant", content: "Nem sikerült elérni a szervert, próbáld újra.", error: true }))
      .finally(() => {
        if (conversation.current === mine) setPending(false);
      });
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    send(draft);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send(draft);
    }
  };

  function openTicket(detail?: PajzsiTicketDetail) {
    if (tab === "ticket" && !detail) return setTab("chat");
    // Az aktuális oldalt a kattintás pillanatában olvassuk ki.
    setTicketPage(window.location.pathname);
    // A félig megírt bejelentés megmarad: csak az első megnyitáskor (vagy ha egy oldal kész szöveggel hívja) töltjük elő.
    if (detail?.text !== undefined || !ticketOpened) {
      setTicketSeed(detail?.text ?? [...turns].reverse().find((turn) => turn.role === "user")?.content ?? "");
      setTicketDiagnostics([...(detail?.diagnostics ?? []).map(scrub), ...clientIssues.current].slice(-8));
      if (detail?.text !== undefined) setTicketVersion((value) => value + 1);
    }
    setTicketOpened(true);
    setBubble(null);
    setOpen(true);
    setTab("ticket");
  }

  // Más oldalakról érkező kérések: bejelentés (pl. a hibaoldalról), illetve megnyitás füllel vagy kérdéssel.
  useEffect(() => {
    const onTicket = (event: Event) => openTicket((event as CustomEvent<PajzsiTicketDetail>).detail ?? {});
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<PajzsiOpenDetail>).detail ?? {};
      setBubble(null);
      setOpen(true);
      if (detail.tool) openTool(detail.tool);
      else setTab(detail.tab ?? "chat");
      if (detail.ask) send(detail.ask);
    };
    window.addEventListener(PAJZSI_TICKET_EVENT, onTicket);
    window.addEventListener(PAJZSI_OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener(PAJZSI_TICKET_EVENT, onTicket);
      window.removeEventListener(PAJZSI_OPEN_EVENT, onOpen);
    };
  });

  const activeIndex = TABS.findIndex((item) => item.key === tab);
  const waiting = insightsFailed ? (
    <div className="grid place-items-center gap-3 px-6 py-12 text-center text-sm">
      <CircleAlert size={26} aria-hidden className="text-amber-300" />
      <p className="text-white/70">Az adatokat most nem sikerült betölteni.</p>
      <button type="button" onClick={refreshInsights} className="rounded-xl border border-rose/40 px-4 py-2 font-semibold text-rose transition hover:bg-rose/10">
        Újra
      </button>
    </div>
  ) : (
    <Loading />
  );

  return (
    <div className="fixed right-3 bottom-3 z-40 flex flex-col items-end gap-3 print:hidden sm:right-6 sm:bottom-6">
      <Suspense fallback={null}>
        {/* Oldalváltás után (pl. egy teendő elintézésekor) frissülnek a számok és a menü jelvényei. */}
        <RouteWatcher
          onChange={() => {
            if (Date.now() - lastRefresh.current > 8000) refreshInsights();
          }}
        />
      </Suspense>

      {/* Bezárva is a DOM-ban marad (rejtve), így a félig megírt bejelentés és a kalkulátor állása nem vész el. */}
      <section
        ref={panelRef}
        role="dialog"
        aria-label="Pajzsi, a HR védőangyala"
        hidden={!open}
        className={`pg-panel pg-pop pg-aurora relative flex h-[min(47rem,calc(100dvh-7.5rem))] flex-col overflow-hidden rounded-[1.75rem] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9),0_0_0_1px_rgba(232,167,150,0.16)] transition-[width] duration-300 ${
          wide ? "w-[min(46rem,calc(100vw-1.5rem))]" : "w-[min(27.5rem,calc(100vw-1.5rem))]"
        }`}
      >
        <span aria-hidden className="pg-grid pointer-events-none absolute inset-0 opacity-40" />

        <header className="relative flex items-center gap-2.5 border-b border-white/8 px-4 py-3">
          <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-white/12 to-white/3 ring-1 ring-white/10">
            <Mascot size={40} mood={mood} />
            <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-ink-900 bg-pink-bright" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="pg-accent-text font-display text-lg leading-tight font-semibold">Pajzsi</p>
            <p className="truncate text-xs text-white/55" aria-live="polite">
              {SUBTITLE[mood]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openTicket()}
            aria-label="Hiba vagy kérés bejelentése"
            title="Hiba vagy kérés bejelentése"
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${tab === "ticket" ? "bg-rose text-ink-950" : "border border-rose/40 text-rose hover:bg-rose/10"}`}
          >
            <Bug size={14} aria-hidden /> Bejelentés
          </button>
          {turns.length > 0 && tab === "chat" && (
            <button
              type="button"
              onClick={() => {
                conversation.current += 1;
                setPending(false);
                setTurns([]);
              }}
              aria-label="Új beszélgetés"
              title="Új beszélgetés"
              className="grid size-8 place-items-center rounded-lg text-white/50 transition hover:bg-white/8 hover:text-white"
            >
              <RotateCcw size={16} aria-hidden />
            </button>
          )}
          <button type="button" onClick={toggleWide} aria-label={wide ? "Kisebb ablak" : "Nagyobb ablak"} title={wide ? "Kisebb ablak" : "Nagyobb ablak"} className="hidden size-8 place-items-center rounded-lg text-white/50 transition hover:bg-white/8 hover:text-white sm:grid">
            {wide ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />}
          </button>
          <button type="button" onClick={close} aria-label="Bezárás" className="grid size-8 place-items-center rounded-lg text-white/50 transition hover:bg-white/8 hover:text-white">
            <X size={18} aria-hidden />
          </button>
        </header>

        <nav className="relative border-b border-white/8 px-2 pt-1" aria-label="Pajzsi fülek">
          <div className="relative grid grid-cols-5">
            {TABS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                aria-current={tab === key ? "page" : undefined}
                className={`relative flex flex-col items-center gap-0.5 rounded-lg px-1 pt-1.5 pb-2 text-[0.66rem] font-semibold transition ${tab === key ? "text-rose-bright" : "text-white/50 hover:text-white/85"}`}
              >
                <span className="relative">
                  <Icon size={18} aria-hidden />
                  {(tabBadge[key] ?? 0) > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 grid min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[0.58rem] leading-4 font-bold text-white">{tabBadge[key]}</span>
                  )}
                </span>
                {label}
              </button>
            ))}
            <span
              aria-hidden
              className="absolute bottom-0 h-0.5 rounded-full bg-rose shadow-[0_0_10px_2px_rgba(232,167,150,0.65)] transition-all duration-300"
              style={{ width: "20%", left: `${Math.max(0, activeIndex) * 20}%`, opacity: activeIndex < 0 ? 0 : 1 }}
            />
          </div>
        </nav>

        <div className="relative flex min-h-0 flex-1 flex-col">
          {tab === "chat" && (
            <ChatTab
              turns={turns}
              pending={pending}
              briefing={briefing}
              insights={insights}
              api={api}
              aiOn={aiOn}
              onSend={send}
              onLocal={answerLocally}
              onOpenTab={(next) => (next === "ticket" ? openTicket() : setTab(next))}
              onTool={openTool}
              onMood={setOverride}
              onTyped={(index) => setTurns((current) => current.map((turn, i) => (i === index ? { ...turn, typed: true } : turn)))}
            />
          )}
          {tab === "todo" && <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">{insights ? <TodoTab data={insights} /> : waiting}</div>}
          {tab === "stats" && <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">{insights ? <StatsTab data={insights} /> : waiting}</div>}
          {/* A kereső és a kalkulátorok rejtve is megmaradnak, hogy fülváltáskor ne vesszen el a beírt adat. */}
          <div hidden={tab !== "search"} className={tab === "search" ? "flex min-h-0 flex-1 flex-col" : ""}>
            <SearchTab api={api} inputRef={searchRef} />
          </div>
          <div hidden={tab !== "tools"} className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
            <ToolsTab tool={tool} onTool={setTool} />
          </div>
          {ticketOpened && (
            <div hidden={tab !== "ticket"} className={tab === "ticket" ? "flex min-h-0 flex-1 flex-col" : ""}>
              <TicketForm
                key={ticketVersion}
                api={api}
                page={ticketPage}
                initialText={ticketSeed}
                diagnostics={ticketDiagnostics}
                onBack={() => setTab("chat")}
                onDone={() => {
                  // Sikeres küldés után tiszta űrlap várja a következő bejelentést.
                  setTicketOpened(false);
                  setTicketVersion((value) => value + 1);
                  setTab("chat");
                }}
                onHappy={celebrate}
              />
            </div>
          )}
        </div>

        {tab === "chat" && (
          <form onSubmit={onSubmit} className="relative border-t border-white/8 bg-ink-950/40 p-3">
            <div className="flex items-end gap-2">
              <label className="sr-only" htmlFor="pajzsi-input">
                Kérdésed Pajzsinak
              </label>
              <textarea
                id="pajzsi-input"
                ref={inputRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onKeyDown}
                maxLength={6000}
                rows={1}
                placeholder={aiOn ? "Kérdezz, kérj levelet, vagy írj be egy nevet…" : "Írj be egy nevet vagy témát (pl. lejáratok)…"}
                className="pg-field max-h-32 min-h-11 flex-1 resize-none rounded-xl bg-transparent px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-white/35 [field-sizing:content]"
              />
              <button type="submit" disabled={pending || !draft.trim()} aria-label="Küldés" className="pg-button grid size-11 shrink-0 place-items-center rounded-xl disabled:opacity-40">
                {pending ? <LoaderCircle size={18} aria-hidden className="animate-spin" /> : <ArrowUp size={19} aria-hidden />}
              </button>
            </div>
            <p className="mt-1.5 flex justify-between px-1 text-[0.62rem] text-white/30">
              <span>{aiOn ? "Enter: küldés · Shift+Enter: új sor" : "Az AI-csevegés nincs bekapcsolva – az élő adatok és az eszközök működnek"}</span>
              <span className="hidden sm:inline">Ctrl/⌘+K · kereső: Ctrl/⌘+Shift+K</span>
            </p>
          </form>
        )}
      </section>

      <div className="relative">
        {bubble && !open && (
          <button
            type="button"
            onClick={() => {
              if (alerts > 0) setTab("todo");
              toggle();
            }}
            className="pg-pop absolute right-[calc(100%+0.75rem)] bottom-3 w-max max-w-60 rounded-2xl rounded-br-md border border-rose/40 bg-ink-900/95 px-3.5 py-2 text-left text-sm text-white shadow-xl backdrop-blur"
          >
            {bubble}
          </button>
        )}
        <button
          type="button"
          ref={launcherRef}
          onClick={toggle}
          aria-label={open ? "Pajzsi bezárása" : "Pajzsi megnyitása"}
          aria-expanded={open}
          title="Pajzsi (Ctrl/⌘+K)"
          className={`group relative grid size-[4.5rem] place-items-center rounded-full transition hover:scale-105 active:scale-95 ${open ? "" : "pg-glow"}`}
        >
          <span aria-hidden className="pg-aurora-ring absolute inset-0 rounded-full" />
          <span aria-hidden className="absolute inset-[3px] rounded-full bg-ink-900" />
          <span className="relative grid place-items-center">{open ? <X size={26} aria-hidden className="text-rose" /> : <Mascot size={54} mood={mood} float />}</span>
          {!open && alerts > 0 && (
            <span className="pg-pop absolute -top-1 -right-1 grid min-w-6 place-items-center rounded-full border-2 border-ink-950 bg-red-500 px-1.5 text-xs leading-5 font-bold text-white shadow-lg">{alerts}</span>
          )}
        </button>
      </div>
    </div>
  );
}
