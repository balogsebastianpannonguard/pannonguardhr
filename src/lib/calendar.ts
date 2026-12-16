import "server-only";
import { absencesBetween } from "@/lib/absences";
import { ABSENCE_TYPES, clip, eachDay, holidayName, isWorkday, weekday } from "@/lib/absences-meta";
import { addDays, addMonths } from "@/lib/dates";
import { employees } from "@/lib/employees";
import { listProcesses } from "@/lib/processes";
import { candidates, positions } from "@/lib/recruitment";
import { trainingExpiries, trainingsBetween } from "@/lib/trainings";

export const CALENDAR_KINDS = {
  lejarat: { label: "Lejárat", color: "#f87171" },
  tavollet: { label: "Távollét", color: "#8fa2ff" },
  kepzes: { label: "Képzés", color: "#e8a796" },
  interju: { label: "Interjú", color: "#e9679b" },
  hatarido: { label: "Folyamat-határidő", color: "#fbbf24" },
  mozgas: { label: "Belépés, kilépés", color: "#6ee7b7" },
  evfordulo: { label: "Évforduló", color: "#f8d4c6" },
} as const;
export type CalendarKind = keyof typeof CALENDAR_KINDS;
export const isCalendarKind = (value: string): value is CalendarKind => Object.hasOwn(CALENDAR_KINDS, value);

export type CalendarEvent = { day: string; kind: CalendarKind; title: string; sub?: string; href: string; time?: string };
export type CalendarDay = { day: string; inMonth: boolean; workday: boolean; holiday?: string; events: CalendarEvent[] };

async function safe<T>(job: () => Promise<T>, fallback: T) {
  try {
    return await job();
  } catch (error) {
    console.error("HR-naptár hiba:", (error as Error).name);
    return fallback;
  }
}

/** Egy hónap (ÉÉÉÉ-HH) minden HR-eseménye, és a hétfővel kezdődő rács napjai. */
export async function loadCalendar(month: string) {
  const from = `${month}-01`;
  const to = addDays(`${addMonths(month, 1)}-01`, -1);
  const inMonth = (day?: string): day is string => Boolean(day && day >= from && day <= to);
  const year = Number(month.slice(0, 4));
  const monthPart = month.slice(5, 7);

  const [people, away, trainingDocs, certs, candidateDocs, positionDocs, processList] = await Promise.all([
    safe(
      async () =>
        (await employees())
          .find(
            { $or: [{ status: { $ne: "kilepett" } }, { exitDate: { $gte: from, $lte: to } }] },
            { projection: { name: 1, status: 1, startDate: 1, exitDate: 1, medicalExpiry: 1, guardLicenseExpiry: 1, contractEnd: 1, probationEnd: 1, qualifications: 1 } },
          )
          .limit(5000)
          .toArray(),
      [],
    ),
    safe(() => absencesBetween(from, to), []),
    safe(() => trainingsBetween(from, to), []),
    safe(() => trainingExpiries(400), []),
    safe(
      async () =>
        (await candidates())
          .find({ "interviews.date": { $gte: from, $lte: to } }, { projection: { name: 1, positionId: 1, interviews: 1 } })
          .limit(1000)
          .toArray(),
      [],
    ),
    safe(async () => (await positions()).find({}, { projection: { title: 1 } }).toArray(), []),
    safe(() => listProcesses({ status: "nyitott" }), []),
  ]);

  const events: CalendarEvent[] = [];

  for (const person of people) {
    const href = `/munkavallalok/${person._id}`;
    const active = person.status !== "kilepett";
    if (active) {
      const expiry = (label: string, day?: string) => {
        if (inMonth(day)) events.push({ day, kind: "lejarat", title: person.name, sub: label, href });
      };
      expiry("Orvosi alkalmasság lejár", person.medicalExpiry);
      expiry("Vagyonőri igazolvány lejár", person.guardLicenseExpiry);
      expiry("Határozott idejű szerződés vége", person.contractEnd);
      expiry("Próbaidő vége", person.probationEnd);
      for (const qualification of person.qualifications ?? []) expiry(`${qualification.name} lejár`, qualification.expiresAt);
      // Munkaévforduló: a belépés hónapja és napja (február 29. → február 28. a nem szökőévekben).
      if (person.startDate && person.startDate.slice(5, 7) === monthPart && Number(person.startDate.slice(0, 4)) < year) {
        let day = `${year}-${person.startDate.slice(5)}`;
        if (!inMonth(day) || Number.isNaN(Date.parse(`${day}T12:00:00Z`)) || new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) !== day) day = to;
        events.push({ day, kind: "evfordulo", title: person.name, sub: `${year - Number(person.startDate.slice(0, 4))}. munkaévforduló`, href });
      }
    }
    if (inMonth(person.startDate)) events.push({ day: person.startDate, kind: "mozgas", title: person.name, sub: "Első munkanap", href });
    if (inMonth(person.exitDate)) events.push({ day: person.exitDate, kind: "mozgas", title: person.name, sub: "Utolsó munkanap", href });
  }

  for (const cert of certs) {
    if (inMonth(cert.date)) events.push({ day: cert.date, kind: "lejarat", title: cert.employeeName, sub: `${cert.label} lejár`, href: `/kepzesek/${cert.trainingId}` });
  }

  // Távollét: naponta egy összesített tétel (különben egy kéthetes szabadság tíz cellát töltene meg).
  const awayByDay = new Map<string, { name: string; type: string }[]>();
  for (const row of away) {
    const range = clip(row.from, row.to, from, to);
    if (!range) continue;
    for (const day of eachDay(range.from, range.to)) {
      if (!isWorkday(day)) continue;
      const list = awayByDay.get(day) ?? [];
      list.push({ name: row.employeeName, type: ABSENCE_TYPES[row.type] });
      awayByDay.set(day, list);
    }
  }
  for (const [day, list] of awayByDay) {
    events.push({
      day,
      kind: "tavollet",
      title: list.length === 1 ? list[0].name : `${list.length} fő távol`,
      sub: list.length === 1 ? list[0].type : list.map((item) => item.name).join(", "),
      href: `/tavollet?ho=${month}`,
    });
  }

  for (const training of trainingDocs) {
    events.push({ day: training.startDate, kind: "kepzes", title: training.name, sub: `${training.participants?.length ?? 0} résztvevő`, href: `/kepzesek/${training._id}` });
  }

  const positionTitle = new Map(positionDocs.map((doc) => [String(doc._id), doc.title]));
  for (const candidate of candidateDocs) {
    for (const interview of candidate.interviews ?? []) {
      if (!inMonth(interview.date)) continue;
      events.push({
        day: interview.date,
        kind: "interju",
        title: candidate.name,
        sub: `Interjú · ${positionTitle.get(String(candidate.positionId)) ?? "álláshely"}`,
        time: interview.time,
        href: `/toborzas/${candidate.positionId}/jelolt/${candidate._id}`,
      });
    }
  }

  for (const process of processList) {
    for (const step of process.steps) {
      if (step.done || !inMonth(step.dueDate)) continue;
      events.push({ day: step.dueDate, kind: "hatarido", title: step.title, sub: `${process.kind === "belepes" ? "Belépés" : "Kilépés"} · ${process.employeeName}`, href: `/be-kilepes/${process.id}` });
    }
  }

  const order = Object.keys(CALENDAR_KINDS);
  events.sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? "").localeCompare(b.time ?? "") || order.indexOf(a.kind) - order.indexOf(b.kind) || a.title.localeCompare(b.title, "hu"));

  return { month, from, to, events };
}

/** A hétfővel kezdődő, teljes hetekből álló rács. */
export function calendarGrid(month: string, events: CalendarEvent[]): CalendarDay[] {
  const from = `${month}-01`;
  const to = addDays(`${addMonths(month, 1)}-01`, -1);
  const start = addDays(from, 1 - weekday(from));
  const end = addDays(to, 7 - weekday(to));
  const byDay = new Map<string, CalendarEvent[]>();
  for (const event of events) byDay.set(event.day, [...(byDay.get(event.day) ?? []), event]);
  return eachDay(start, end).map((day) => ({ day, inMonth: day >= from && day <= to, workday: isWorkday(day), holiday: holidayName(day), events: byDay.get(day) ?? [] }));
}
