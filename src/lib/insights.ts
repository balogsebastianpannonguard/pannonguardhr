import "server-only";
import { cache } from "react";
import { absencesBetween, yearOverview } from "@/lib/absences";
import { ABSENCE_TYPES, isWorkday } from "@/lib/absences-meta";
import { addDays, addMonths, dayKey, formatShortDate, formatShortDay } from "@/lib/dates";
import { EXPIRY_KINDS, employees, expiryText, type ExpiryKind } from "@/lib/employees";
import { allExpiries } from "@/lib/expiries";
import { hrDocuments } from "@/lib/hr-documents";
import type { Anniversary, AwayRow, Insights, InterviewRow, ProcessRow, Slice, TodoItem, TrainingPulse } from "@/lib/pajzsi-types";
import { listProcesses, overdueSteps, progressOf } from "@/lib/processes";
import { candidates, listPositions } from "@/lib/recruitment";
import { STAGES, type Stage } from "@/lib/recruitment-meta";
import { trainings } from "@/lib/trainings";
import { TRAINING_TYPES, trainingDay } from "@/lib/trainings-meta";

/** Ennyi nap után számít „régóta várakozónak” egy beérkezett jelölt, illetve egy kiadott ajánlat. */
const WAITING_DAYS = 5;
const OFFER_DAYS = 7;
/** Az elutasított jelöltek adatainak megőrzési ideje (a Toborzás oldallal azonos). */
const RETENTION_DAYS = 180;

async function safe<T>(job: () => Promise<T>, fallback: T) {
  try {
    return await job();
  } catch (error) {
    console.error("HR-összesítő hiba:", (error as Error).name);
    return fallback;
  }
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
const lastDay = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
const monthName = new Intl.DateTimeFormat("hu-HU", { timeZone: "UTC", month: "short" });
const inDays = (days: number) => (days === 0 ? "ma" : days === 1 ? "holnap" : `${days} nap múlva`);

const toSlices = (values: (string | undefined)[], fallback: string, max: number): Slice[] => {
  const map = new Map<string, number>();
  for (const value of values) map.set(value?.trim() || fallback, (map.get(value?.trim() || fallback) ?? 0) + 1);
  const sorted = [...map].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "hu"));
  const rest = sorted.slice(max).reduce((sum, item) => sum + item.value, 0);
  return rest ? [...sorted.slice(0, max), { label: "Egyéb", value: rest }] : sorted;
};

/** Fegyveres / őrzési munkakör, amelyhez vagyonőri igazolvány kell. */
const GUARD_ROLE = /vagyon[őo]r|biztons[áa]gi\s*[őo]r|j[áa]r[őo]r|objektum[őo]r|port[áa]s/i;

/**
 * A HR mai állása egy lekérésben: létszám, lejáratok, távollétek, folyamatok, toborzás, képzések, adatminőség és a
 * belőlük számolt teendők. Az Áttekintés, Pajzsi panelje és a menü jelvényei is ebből dolgoznak. A nevek csak a
 * belépett felhasználó felületére kerülnek; az AI elé kizárólag darabszámok jutnak (lásd `insightLines`).
 */
async function buildInsights(now: Date): Promise<Insights> {
  const today = dayKey(now);
  const month = today.slice(0, 7);
  const year = Number(today.slice(0, 4));

  const [people, expiries, absenceRows, processList, positionRows, candidateDocs, trainingDocs, leaveRows, documentCounts, staleRejected] = await Promise.all([
    safe(
      async () =>
        (await employees())
          .find(
            {},
            {
              projection: {
                name: 1,
                status: 1,
                position: 1,
                company: 1,
                startDate: 1,
                exitDate: 1,
                medicalExpiry: 1,
                guardLicenseExpiry: 1,
                "appsheet.issues": 1,
                "appsheet.plain.hianyzoDokumentumok": 1,
              },
            },
          )
          .limit(5000)
          .toArray(),
      [],
    ),
    safe(() => allExpiries(90), []),
    safe(() => absencesBetween(today, addDays(today, 21)), []),
    safe(() => listProcesses({ status: "nyitott" }), []),
    safe(() => listPositions(), []),
    safe(
      async () =>
        (await candidates())
          .find({ stage: { $nin: ["felveve", "elutasitva"] } }, { projection: { name: 1, positionId: 1, stage: 1, interviews: 1, stageChangedAt: 1 } })
          .limit(2000)
          .toArray(),
      [],
    ),
    safe(
      async () =>
        (await trainings())
          .find({ startDate: { $gte: `${year - 1}-01-01` } }, { projection: { name: 1, type: 1, startDate: 1, endDate: 1, "participants.attendance": 1 } })
          .limit(1000)
          .toArray(),
      [],
    ),
    safe(() => yearOverview(year), []),
    safe(
      async () => {
        const collection = await hrDocuments();
        const [total, thisMonth] = await Promise.all([collection.estimatedDocumentCount(), collection.countDocuments({ createdAt: { $gte: new Date(`${month}-01T00:00:00Z`) } })]);
        return { total, thisMonth };
      },
      { total: 0, thisMonth: 0 },
    ),
    safe(
      async () => {
        const before = new Date(now.getTime() - RETENTION_DAYS * 86_400_000);
        return (await candidates()).countDocuments({ stage: "elutasitva", $or: [{ rejectedAt: { $lt: before } }, { rejectedAt: { $exists: false }, updatedAt: { $lt: before } }] });
      },
      0,
    ),
  ]);

  const items: TodoItem[] = [];

  /* ---------- Létszám ---------- */
  const count = (status: string) => people.filter((doc) => doc.status === status).length;
  const current = people.filter((doc) => doc.status !== "kilepett");
  const tracked = people.filter((doc) => (doc.startDate || doc.status !== "belepes") && !(doc.status === "kilepett" && !doc.exitDate));
  const present = (day: string) => tracked.filter((doc) => (!doc.startDate || doc.startDate <= day) && (!doc.exitDate || doc.exitDate >= day)).length;
  const trend = Array.from({ length: 12 }, (_, index) => {
    const key = addMonths(month, index - 11);
    const first = `${key}-01`;
    const last = key === month ? today : lastDay(key);
    return {
      month: key,
      label: monthName.format(new Date(`${key}-15T12:00:00Z`)).replace(".", ""),
      headcount: present(last),
      joiners: people.filter((doc) => doc.startDate && doc.startDate >= first && doc.startDate <= last).length,
      leavers: people.filter((doc) => doc.exitDate && doc.exitDate >= first && doc.exitDate <= last).length,
    };
  });
  const average = trend.reduce((sum, row) => sum + row.headcount, 0) / trend.length;
  const leavers12 = trend.reduce((sum, row) => sum + row.leavers, 0);

  /* ---------- Lejáratok ---------- */
  const expired = expiries.filter((item) => item.daysLeft < 0);
  const soon = expiries.filter((item) => item.daysLeft >= 0 && item.daysLeft <= 30);
  for (const item of expired.slice(0, 14)) {
    items.push({
      level: "error",
      area: "Lejárat",
      title: item.employeeName,
      message: `${item.label}: ${expiryText(item.daysLeft)}. ${item.kind === "orvosi" ? "Érvényes alkalmasság nélkül nem foglalkoztatható." : item.kind === "vagyonor" ? "Érvényes igazolvány nélkül őrzési feladatot nem láthat el." : "Intézkedj a megújításról."}`,
      date: item.date,
      href: item.kind === "kepzes" ? `/kepzesek/dolgozo/${item.employeeId}` : `/munkavallalok/${item.employeeId}`,
    });
  }
  if (expired.length > 14) {
    items.push({ level: "error", area: "Lejárat", title: `További ${expired.length - 14} lejárt tétel`, message: "A teljes lista a Lejáratok oldalon, típus szerint szűrhető.", href: "/lejaratok" });
  }
  for (const item of soon.filter((entry) => entry.daysLeft <= 14).slice(0, 10)) {
    items.push({
      level: "warning",
      area: item.kind === "probaido" ? "Próbaidő" : item.kind === "szerzodes" ? "Szerződés" : "Lejárat",
      title: item.employeeName,
      message:
        item.kind === "probaido"
          ? `A próbaidő ${inDays(item.daysLeft)} jár le – döntsd el időben, marad-e a munkatárs.`
          : item.kind === "szerzodes"
            ? `A határozott idejű szerződés ${inDays(item.daysLeft)} jár le – hosszabbítás vagy kilépési folyamat kell.`
            : `${item.label}: ${inDays(item.daysLeft)} lejár.`,
      date: item.date,
      href: `/munkavallalok/${item.employeeId}`,
    });
  }

  /* ---------- Távollétek ---------- */
  const typeLabel = (type: string) => ABSENCE_TYPES[type as keyof typeof ABSENCE_TYPES] ?? type;
  const toAway = (row: (typeof absenceRows)[number]): AwayRow => ({ employeeId: row.employeeId, name: row.employeeName, type: row.type, typeLabel: typeLabel(row.type), from: row.from, to: row.to });
  const awayToday = absenceRows.filter((row) => row.from <= today && row.to >= today).map(toAway);
  const upcomingAway = absenceRows.filter((row) => row.from > today && row.from <= addDays(today, 14)).map(toAway);
  const days: Insights["absences"]["days"] = [];
  for (let day = today; days.length < 10 && day <= addDays(today, 21); day = addDays(day, 1)) {
    if (!isWorkday(day)) continue;
    days.push({ day, label: day === today ? "ma" : formatShortDay(day), count: absenceRows.filter((row) => row.from <= day && row.to >= day).length });
  }
  const unexcused = absenceRows.filter((row) => row.type === "igazolatlan" && row.from <= today && row.to >= today);
  for (const row of unexcused.slice(0, 4)) {
    items.push({ level: "warning", area: "Távollét", title: row.employeeName, message: "Ma igazolatlan távolléten van – egyeztess a vezetőjével, és rögzítsd az intézkedést.", date: row.from, href: `/tavollet/dolgozo/${row.employeeId}` });
  }

  /* ---------- Belépés és kilépés ---------- */
  const processRows: ProcessRow[] = processList.map((process) => ({
    id: process.id,
    kind: process.kind,
    name: process.employeeName,
    position: process.position,
    percent: progressOf(process).percent,
    overdue: overdueSteps(process, today).length,
    referenceDate: process.referenceDate,
  }));
  for (const process of processList) {
    const late = overdueSteps(process, today);
    if (late.length) {
      items.push({
        level: "error",
        area: process.kind === "belepes" ? "Belépés" : "Kilépés",
        title: process.employeeName,
        message: `${late.length} lépés határideje lejárt: ${late
          .slice(0, 2)
          .map((step) => step.title)
          .join(", ")}${late.length > 2 ? " …" : ""}.`,
        date: late.map((step) => step.dueDate ?? "").sort()[0] || undefined,
        href: `/be-kilepes/${process.id}`,
      });
    }
  }
  const withOnboarding = new Set(processList.filter((process) => process.kind === "belepes").map((process) => process.employeeId));
  const noProcess = people.filter((doc) => doc.status === "belepes" && !withOnboarding.has(String(doc._id)));
  for (const doc of noProcess.slice(0, 5)) {
    items.push({
      level: "warning",
      area: "Belépés",
      title: doc.name,
      message: `Belépés alatt áll${doc.startDate ? ` (munkába lépés: ${formatShortDate(doc.startDate)})` : ""}, de még nincs elindított belépési teendőlista.`,
      date: doc.startDate,
      href: "/be-kilepes",
    });
  }

  /* ---------- Toborzás ---------- */
  const openPositions = positionRows.filter((row) => row.status === "nyitott");
  const positionTitle = new Map(positionRows.map((row) => [row.id, row.title]));
  const stageCount = (stage: Stage) => positionRows.reduce((sum, row) => sum + (row.counts[stage] ?? 0), 0);
  const interviews: InterviewRow[] = candidateDocs
    .flatMap((doc) =>
      (doc.interviews ?? [])
        .filter((interview) => interview.date >= today)
        .map((interview) => ({
          candidateId: String(doc._id),
          positionId: String(doc.positionId),
          name: doc.name,
          position: positionTitle.get(String(doc.positionId)) ?? "Álláshely",
          date: interview.date,
          time: interview.time,
          place: interview.place,
        })),
    )
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  for (const interview of interviews.filter((item) => item.date <= addDays(today, 1)).slice(0, 5)) {
    items.push({
      level: "warning",
      area: "Interjú",
      title: interview.name,
      message: `${interview.date === today ? "Ma" : "Holnap"} ${interview.time}-kor interjú (${interview.position})${interview.place ? `, helyszín: ${interview.place}` : ""}.`,
      date: interview.date,
      href: `/toborzas/${interview.positionId}/jelolt/${interview.candidateId}`,
    });
  }
  const waitingCutoff = new Date(now.getTime() - WAITING_DAYS * 86_400_000);
  const waiting = candidateDocs.filter((doc) => doc.stage === "beerkezett" && doc.stageChangedAt && doc.stageChangedAt < waitingCutoff);
  if (waiting.length) {
    items.push({
      level: "warning",
      area: "Toborzás",
      title: `${waiting.length} jelölt vár visszajelzésre`,
      message: `Több mint ${WAITING_DAYS} napja beérkezett, de még nem került szűrésre. A gyors válasz megtartja a jó jelölteket.`,
      href: waiting.length === 1 ? `/toborzas/${waiting[0].positionId}/jelolt/${waiting[0]._id}` : "/toborzas",
    });
  }
  const offerCutoff = new Date(now.getTime() - OFFER_DAYS * 86_400_000);
  for (const doc of candidateDocs.filter((item) => item.stage === "ajanlat" && item.stageChangedAt && item.stageChangedAt < offerCutoff).slice(0, 4)) {
    items.push({
      level: "warning",
      area: "Toborzás",
      title: doc.name,
      message: `Az ajánlat több mint ${OFFER_DAYS} napja kiment, válasz még nincs rögzítve – érdemes rákérdezni.`,
      href: `/toborzas/${doc.positionId}/jelolt/${doc._id}`,
    });
  }
  if (staleRejected) {
    items.push({
      level: "warning",
      area: "Adatvédelem",
      title: `${staleRejected} elutasított jelölt adata törlendő`,
      message: `${RETENTION_DAYS} napnál régebben elutasított jelöltek adatai vannak a rendszerben (GDPR: korlátozott tárolhatóság).`,
      href: "/toborzas",
    });
  }

  /* ---------- Képzések ---------- */
  const upcomingTrainings: TrainingPulse[] = trainingDocs
    .filter((doc) => doc.startDate >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 6)
    .map((doc) => ({ id: String(doc._id), name: doc.name, date: doc.startDate, participants: doc.participants?.length ?? 0, typeLabel: TRAINING_TYPES[doc.type] ?? doc.type }));
  const recentCutoff = addDays(today, -120);
  const unrecorded = trainingDocs.filter((doc) => trainingDay(doc) < today && trainingDay(doc) >= recentCutoff && (doc.participants ?? []).some((participant) => !participant.attendance));
  for (const doc of unrecorded.slice(0, 5)) {
    items.push({
      level: "warning",
      area: "Képzés",
      title: doc.name,
      message: `Lezajlott (${formatShortDate(trainingDay(doc))}), de ${(doc.participants ?? []).filter((participant) => !participant.attendance).length} résztvevőnél nincs rögzítve a részvétel és az eredmény.`,
      date: trainingDay(doc),
      href: `/kepzesek/${doc._id}`,
    });
  }
  const emptyUpcoming = trainingDocs.filter((doc) => doc.startDate >= today && doc.startDate <= addDays(today, 7) && !(doc.participants ?? []).length);
  for (const doc of emptyUpcoming.slice(0, 3)) {
    items.push({ level: "warning", area: "Képzés", title: doc.name, message: `${inDays(daysBetween(today, doc.startDate)).replace(/^./, (first) => first.toUpperCase())} kezdődik, de még nincs résztvevő felvéve.`, date: doc.startDate, href: `/kepzesek/${doc._id}` });
  }

  /* ---------- Szabadságkeretek ---------- */
  const activeLeave = leaveRows.filter((row) => row.status !== "kilepett");
  const withoutAllowance = activeLeave.filter((row) => row.allowance === undefined).length;
  const negative = activeLeave.filter((row) => (row.remaining ?? 0) < 0);
  if (activeLeave.length && withoutAllowance) {
    items.push({
      level: "warning",
      area: "Szabadság",
      title: `${withoutAllowance} munkatársnak nincs ${year}. évi kerete`,
      message: "Keret nélkül nem látszik a maradék szabadság. Az Éves keretek oldalon életkor és gyermekek alapján javaslatot is kapsz.",
      href: "/tavollet/keret",
    });
  }
  for (const row of negative.slice(0, 4)) {
    items.push({ level: "error", area: "Szabadság", title: row.name, message: `Több szabadságot vett ki, mint az éves kerete: ${Math.abs(row.remaining ?? 0)} nappal túllépte.`, href: `/tavollet/dolgozo/${row.employeeId}` });
  }

  /* ---------- Adatminőség ---------- */
  const active = current.filter((doc) => doc.status === "aktiv");
  const missingStart = current.filter((doc) => !doc.startDate).length;
  const missingMedical = active.filter((doc) => !doc.medicalExpiry).length;
  const missingGuard = active.filter((doc) => GUARD_ROLE.test(doc.position ?? "") && !doc.guardLicenseExpiry).length;
  const flagged = current.filter((doc) => doc.appsheet?.issues?.length).length;
  const missingDocs = current.filter((doc) => doc.appsheet?.plain?.hianyzoDokumentumok).length;
  const gaps: [number, string, string, string][] = [
    [missingMedical, "aktív munkatársnál nincs orvosi alkalmassági lejárat", "Lejárat nélkül a rendszer nem tud időben szólni a vizsgálat megújításáról.", "/munkavallalok?status=aktiv"],
    [missingGuard, "őrzési munkakörű munkatársnál nincs vagyonőri igazolvány-lejárat", "A hatósági igazolvány érvényessége nélkül a lejárat-figyelés vak.", "/munkavallalok?status=aktiv"],
    [missingStart, "munkatársnál hiányzik a belépés napja", "A létszám- és fluktuációs kimutatás, valamint a felmondási idő számítása ebből dolgozik.", "/munkavallalok"],
    [flagged, "adatlapon ellenőrizendő adat van", "A betöltéskor észlelt adathibák (pl. hibás formátumú azonosító) javításra várnak.", "/munkavallalok?ellenorizendo=1"],
    [missingDocs, "munkatársnál hiányzó dokumentum van megjelölve", "A személyi anyag hiányos – kérd be a hiányzó iratokat.", "/munkavallalok?hianyzo=1"],
  ];
  for (const [amount, what, why, href] of gaps) {
    if (amount) items.push({ level: "warning", area: "Adatminőség", title: `${amount} ${what}`, message: why, href });
  }
  const checks = current.length * 2 + active.length + active.filter((doc) => GUARD_ROLE.test(doc.position ?? "")).length;
  const problems = missingStart + flagged + missingMedical + missingGuard;
  const score = checks ? Math.max(0, Math.round(100 - (problems / checks) * 100)) : 100;

  /* ---------- Munkaévfordulók (30 napon belül) ---------- */
  const anniversaries: Anniversary[] = current
    .flatMap((doc) => {
      if (!doc.startDate || doc.status !== "aktiv") return [];
      const startYear = Number(doc.startDate.slice(0, 4));
      let date = `${year}${doc.startDate.slice(4)}`;
      if (date < today) date = `${year + 1}${doc.startDate.slice(4)}`;
      // Február 29.: nem szökőévben március 1.
      if (Number.isNaN(Date.parse(`${date}T12:00:00Z`)) || new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date) date = `${date.slice(0, 4)}-03-01`;
      const years = Number(date.slice(0, 4)) - startYear;
      const daysLeft = daysBetween(today, date);
      return years >= 1 && daysLeft <= 30 ? [{ employeeId: String(doc._id), name: doc.name, years, date, daysLeft }] : [];
    })
    .sort((a, b) => a.daysLeft - b.daysLeft || b.years - a.years)
    .slice(0, 8);

  const kinds = Object.keys(EXPIRY_KINDS) as ExpiryKind[];
  const errorsFirst = [...items].sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));

  return {
    today,
    headcount: {
      aktiv: count("aktiv"),
      belepes: count("belepes"),
      szunetel: count("szunetel"),
      kilepett: count("kilepett"),
      current: current.length,
      joiners: trend[trend.length - 1].joiners,
      leavers: trend[trend.length - 1].leavers,
      trend,
      fluctuation: average > 0 ? Math.round((leavers12 / average) * 1000) / 10 : 0,
      byPosition: toSlices(current.map((doc) => doc.position), "Nincs megadva", 6),
      byCompany: toSlices(current.map((doc) => doc.company), "Nincs megadva", 4),
    },
    expiries: {
      expired: expired.length,
      soon: soon.length,
      later: expiries.length - expired.length - soon.length,
      byKind: kinds
        .map((key) => ({
          key,
          label: EXPIRY_KINDS[key],
          expired: expired.filter((item) => item.kind === key).length,
          soon: soon.filter((item) => item.kind === key).length,
        }))
        .filter((row) => row.expired + row.soon > 0),
      items: expiries.slice(0, 12).map((item) => ({ employeeId: item.employeeId, name: item.employeeName, kind: item.kind, label: item.label, date: item.date, daysLeft: item.daysLeft })),
    },
    absences: { today: awayToday.slice(0, 30), upcoming: upcomingAway.slice(0, 12), days },
    processes: {
      open: processList.length,
      onboarding: processList.filter((process) => process.kind === "belepes").length,
      offboarding: processList.filter((process) => process.kind === "kilepes").length,
      overdueSteps: processRows.reduce((sum, row) => sum + row.overdue, 0),
      items: processRows.sort((a, b) => b.overdue - a.overdue || a.referenceDate.localeCompare(b.referenceDate)).slice(0, 8),
    },
    recruitment: {
      openPositions: openPositions.length,
      openHeadcount: openPositions.reduce((sum, row) => sum + row.headcount, 0),
      active: candidateDocs.length,
      hired: stageCount("felveve"),
      stages: (["beerkezett", "szures", "interju", "ajanlat", "felveve"] as Stage[]).map((key) => ({ key, label: STAGES[key], count: stageCount(key) })),
      interviews: interviews.slice(0, 8),
      waiting: waiting.length,
    },
    trainings: {
      upcoming: upcomingTrainings,
      thisYear: trainingDocs.filter((doc) => doc.startDate.startsWith(String(year))).length,
      missingResults: unrecorded.length,
      certExpired: expired.filter((item) => item.kind === "kepzes").length,
      certSoon: soon.filter((item) => item.kind === "kepzes").length,
    },
    leave: { year, withoutAllowance, negative: negative.length, usedDays: Math.round(activeLeave.reduce((sum, row) => sum + row.used, 0) * 10) / 10 },
    quality: { missingStart, missingMedical, missingGuard, flagged, missingDocs, score },
    anniversaries,
    documents: documentCounts,
    todos: {
      errors: items.filter((item) => item.level === "error").length,
      warnings: items.filter((item) => item.level === "warning").length,
      items: errorsFirst.slice(0, 60),
    },
  };
}

/** Egy kérésen belül (elrendezés + oldal) csak egyszer számol. */
export const loadInsights = cache(() => buildInsights(new Date()));

/** Az AI elé kerülő összegzés: kizárólag darabszámok és kategórianevek, munkavállaló neve és személyes adat nélkül. */
export function insightLines(data: Insights) {
  const { headcount: h, expiries: e, absences: a, processes: p, recruitment: r, trainings: t, leave: l, quality: q, todos } = data;
  const areas = new Map<string, number>();
  for (const item of todos.items) areas.set(item.area, (areas.get(item.area) ?? 0) + 1);
  return [
    `Létszám: ${h.current} fő a jelenlegi állomány (${h.aktiv} aktív, ${h.belepes} belépés alatt, ${h.szunetel} szünetel); ${h.kilepett} kilépett a nyilvántartásban.`,
    `E havi belépő: ${h.joiners}, e havi kilépő: ${h.leavers}. Fluktuáció az elmúlt 12 hónapban: ${h.fluctuation}%.`,
    `Havi létszám (utolsó 12 hónap, hó/létszám/belépő/kilépő): ${h.trend.map((row) => `${row.month}: ${row.headcount}/${row.joiners}/${row.leavers}`).join("; ")}.`,
    `Állomány munkakör szerint: ${h.byPosition.map((slice) => `${slice.label} ${slice.value}`).join(", ") || "nincs adat"}.`,
    `Állomány cég szerint: ${h.byCompany.map((slice) => `${slice.label} ${slice.value}`).join(", ") || "nincs adat"}.`,
    `Lejáratok: ${e.expired} lejárt, ${e.soon} jár le 30 napon belül, további ${e.later} 31–90 nap között. Típus szerint (lejárt/30 napon belül): ${e.byKind.map((row) => `${row.label} ${row.expired}/${row.soon}`).join("; ") || "nincs"}.`,
    `Távollét: ma ${a.today.length} fő van távol; a következő két hétben ${a.upcoming.length} távollét kezdődik. A következő munkanapokon távol lévők száma: ${a.days.map((day) => `${day.label} ${day.count}`).join(", ")}.`,
    `Belépés/kilépés: ${p.open} folyamat nyitva (${p.onboarding} belépés, ${p.offboarding} kilépés), ${p.overdueSteps} lépés határideje lejárt.`,
    `Toborzás: ${r.openPositions} nyitott álláshely (${r.openHeadcount} fő keresett létszám), ${r.active} folyamatban lévő jelölt. Szakaszonként: ${r.stages.map((stage) => `${stage.label} ${stage.count}`).join(", ")}. Közelgő interjú: ${r.interviews.length}. Régóta visszajelzésre vár: ${r.waiting}.`,
    `Képzések: idén ${t.thisYear} képzés, ${t.upcoming.length} közelgő, ${t.missingResults} lezajlott képzésnél hiányzik az eredmény rögzítése; tanúsítvány: ${t.certExpired} lejárt, ${t.certSoon} jár le 30 napon belül.`,
    `Szabadság (${l.year}): ${l.usedDays} kivett szabadnap összesen; ${l.withoutAllowance} munkatársnak nincs éves kerete, ${l.negative} túllépte a keretét.`,
    `Adatminőség: ${q.score}% – hiányzó belépési dátum: ${q.missingStart}, hiányzó orvosi lejárat: ${q.missingMedical}, hiányzó vagyonőri lejárat: ${q.missingGuard}, ellenőrizendő adatlap: ${q.flagged}, hiányzó dokumentum jelölve: ${q.missingDocs}.`,
    `Teendők: ${todos.errors} sürgős, ${todos.warnings} figyelmeztetés${areas.size ? ` (terület szerint: ${[...areas].map(([area, amount]) => `${area} ${amount}`).join(", ")})` : ""}.`,
    `Elkészült HR-dokumentumok: ${data.documents.total} (ebben a hónapban ${data.documents.thisMonth}). Munkaévforduló a következő 30 napban: ${data.anniversaries.length}.`,
  ];
}
