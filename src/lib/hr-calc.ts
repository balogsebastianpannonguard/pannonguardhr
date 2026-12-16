/**
 * HR-kalkulátorok: tiszta, determinisztikus számítások az Mt. (2012. évi I. tv.) szabályai szerint. Kliens- és
 * szerveroldalon is használható; AI nem vesz részt bennük. Az eredmény tájékoztató jellegű – kollektív szerződés,
 * a felek megállapodása vagy egyedi körülmény eltérést adhat.
 */
import { ageExtraDays, childExtraDays, isWorkday } from "@/lib/absences-meta";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (value: string) => DAY.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`));

export function shiftDay(day: string, days: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Hónapok hozzáadása; ha a nap a cél hónapban hiányzik, a hónap utolsó napja (Mt. 25. §). */
export function shiftMonths(day: string, months: number) {
  const [y, m, d] = day.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

export const diffDays = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/** Betöltött teljes évek két nap között. */
export function fullYears(from: string, to: string) {
  if (!isDay(from) || !isDay(to) || to < from) return 0;
  let years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
  if (to.slice(5) < from.slice(5)) years -= 1;
  return Math.max(0, years);
}

const longDate = new Intl.DateTimeFormat("hu-HU", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric", weekday: "long" });
export const formatLong = (day: string) => (isDay(day) ? longDate.format(new Date(`${day}T12:00:00Z`)) : "–");

/* ---------- Szabadság (Mt. 116–121. §) ---------- */

export type LeaveInput = {
  year: number;
  birthYear?: number;
  /** 16 évesnél fiatalabb gyermekek száma. */
  children?: number;
  disabledChildren?: number;
  /** Egyéb pótszabadság munkanapban (pl. fiatal munkavállaló, megváltozott munkaképesség: 5 nap). */
  extra?: number;
  /** Év közben kezdődő / megszűnő munkaviszonynál az arányosításhoz. */
  startDate?: string;
  endDate?: string;
};

export function leaveEntitlement({ year, birthYear, children = 0, disabledChildren = 0, extra = 0, startDate, endDate }: LeaveInput) {
  const base = 20;
  const age = birthYear && birthYear > 1900 ? ageExtraDays(birthYear, year) : 0;
  const child = childExtraDays(children, disabledChildren);
  const full = base + age + child + Math.max(0, extra);
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const from = startDate && isDay(startDate) && startDate > first ? startDate : first;
  const to = endDate && isDay(endDate) && endDate < last ? endDate : last;
  const yearDays = diffDays(first, last) + 1;
  const employedDays = from > to ? 0 : diffDays(from, to) + 1;
  const exact = (full * employedDays) / yearDays;
  // Mt. 121. § (2): a fél napot elérő töredéknap egész munkanapnak számít.
  const days = employedDays === yearDays ? full : Math.floor(exact + 0.5);
  return { base, age, child, extra: Math.max(0, extra), full, days, exact, prorated: employedDays !== yearDays, employedDays, yearDays, ageYears: birthYear ? year - birthYear : undefined };
}

/* ---------- Felmondási idő és végkielégítés (Mt. 69–70., 77. §) ---------- */

export type NoticeParty = "munkaltato" | "munkavallalo";

/** A munkáltatói felmondás esetén a 30 napos felmondási idő hosszabbítása a munkáltatónál töltött évek szerint. */
const NOTICE_STEPS: [years: number, extra: number][] = [
  [20, 60],
  [18, 40],
  [15, 30],
  [10, 25],
  [8, 20],
  [5, 15],
  [3, 5],
];

/** A végkielégítés mértéke (havi távolléti díj) a munkaviszony hossza szerint; a harmadik érték a nyugdíj előtti többlet. */
const SEVERANCE_STEPS: [years: number, months: number, pensionBonus: number][] = [
  [25, 6, 3],
  [20, 5, 3],
  [15, 4, 2],
  [10, 3, 2],
  [5, 2, 1],
  [3, 1, 1],
];

export type NoticeInput = {
  startDate: string;
  /** A felmondás közlésének napja. */
  noticeDate: string;
  party: NoticeParty;
  /** A munkavállalóra irányadó öregségi nyugdíjkorhatár betöltését megelőző öt éven belül. */
  nearPension?: boolean;
  /** Már nyugdíjasnak minősül, vagy a felmondás oka a magatartása / nem egészségi okkal összefüggő képessége. */
  severanceExcluded?: boolean;
};

export function noticePeriod({ startDate, noticeDate, party, nearPension = false, severanceExcluded = false }: NoticeInput) {
  if (!isDay(startDate) || !isDay(noticeDate) || noticeDate < startDate) return null;
  const years = fullYears(startDate, noticeDate);
  const extension = party === "munkaltato" ? (NOTICE_STEPS.find(([limit]) => years >= limit)?.[1] ?? 0) : 0;
  const days = 30 + extension;
  // A felmondási idő legkorábban a közlést követő napon kezdődik (Mt. 68. § (1)).
  const firstDay = shiftDay(noticeDate, 1);
  const lastDay = shiftDay(noticeDate, days);
  // Munkáltatói felmondásnál legalább a felmondási idő felére fel kell menteni; a töredéknap egész nap (Mt. 70. § (1)).
  const release = party === "munkaltato" ? Math.ceil(days / 2) : 0;
  const releaseFrom = release ? shiftDay(lastDay, -release + 1) : undefined;
  const step = party === "munkaltato" && !severanceExcluded ? SEVERANCE_STEPS.find(([limit]) => years >= limit) : undefined;
  const severanceMonths = step ? step[1] + (nearPension ? step[2] : 0) : 0;
  const nextNotice = party === "munkaltato" ? [...NOTICE_STEPS].reverse().find(([limit]) => limit > years) : undefined;
  return {
    years,
    days,
    extension,
    firstDay,
    lastDay,
    release,
    releaseFrom,
    severanceMonths,
    severanceBase: step?.[1] ?? 0,
    severanceBonus: step && nearPension ? step[2] : 0,
    /** A következő lépcső: hány év után nő a felmondási idő, és mennyivel. */
    nextStep: nextNotice ? { years: nextNotice[0], extension: nextNotice[1] } : undefined,
  };
}

/* ---------- Határidő-számoló ---------- */

export type DeadlineUnit = "nap" | "munkanap" | "honap";

/**
 * Határidő a kezdő naptól (Mt. 25. §): a napokban megállapított határidőbe a kezdő nap nem számít bele; a hónapokban
 * megállapított azon a napon jár le, amely számánál fogva a kezdő napnak megfelel.
 */
export function deadline(start: string, amount: number, unit: DeadlineUnit) {
  if (!isDay(start) || !Number.isFinite(amount) || amount < 0 || amount > 3660) return null;
  const count = Math.floor(amount);
  if (unit === "honap") return shiftMonths(start, count);
  if (unit === "nap") return shiftDay(start, count);
  let day = start;
  for (let left = count, guard = 0; left > 0 && guard < 6000; guard += 1) {
    day = shiftDay(day, 1);
    if (isWorkday(day)) left -= 1;
  }
  return day;
}

export const DEADLINE_PRESETS: { label: string; hint: string; amount: number; unit: DeadlineUnit }[] = [
  { label: "Munkáltatói tájékoztató", hint: "Mt. 46. § – a munkába lépéstől 7 nap", amount: 7, unit: "nap" },
  { label: "Kilépő igazolások", hint: "Mt. 80. § – a megszűnést követő 5. munkanap", amount: 5, unit: "munkanap" },
  { label: "NAV-kijelentés (T1041)", hint: "a megszűnést követő 8 nap", amount: 8, unit: "nap" },
  { label: "Próbaidő vége", hint: "Mt. 45. § – legfeljebb 3 hónap", amount: 3, unit: "honap" },
  { label: "Keresetindítás", hint: "Mt. 287. § – a közléstől 30 nap", amount: 30, unit: "nap" },
];

/* ---------- Bérköltség-becslő (kedvezmények nélkül) ---------- */

/** Általános kulcsok: szja 15%, társadalombiztosítási járulék 18,5%, szociális hozzájárulási adó 13%. */
export const WAGE_RATES = { szja: 0.15, tb: 0.185, szocho: 0.13 } as const;

export function wageCost(gross: number) {
  if (!Number.isFinite(gross) || gross <= 0) return null;
  const szja = Math.round(gross * WAGE_RATES.szja);
  const tb = Math.round(gross * WAGE_RATES.tb);
  const szocho = Math.round(gross * WAGE_RATES.szocho);
  return { gross, szja, tb, net: gross - szja - tb, szocho, total: gross + szocho, yearly: (gross + szocho) * 12 };
}

/** Órabér ↔ havibér átváltás általános teljes napi munkaidőnél (havi átlag 174 óra). */
export const MONTHLY_HOURS = 174;

export const formatFt = (value: number) => `${new Intl.NumberFormat("hu-HU", { maximumFractionDigits: 0 }).format(Math.round(value))} Ft`;
