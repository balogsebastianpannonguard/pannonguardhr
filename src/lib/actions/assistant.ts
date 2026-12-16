"use server";

import { AiError, aiAvailable, aiChat, type ChatTurn } from "@/lib/ai";
import { ASSISTANT_PAGES, briefingFrom, buildSystemPrompt, takeQuota } from "@/lib/assistant";
import { EMPLOYEE_STATUS_SHORT, employees } from "@/lib/employees";
import { hrDocuments } from "@/lib/hr-documents";
import { insightLines, loadInsights } from "@/lib/insights";
import { loadActivity } from "@/lib/overview";
import type { BriefingItem, Insights, SearchHit } from "@/lib/pajzsi-types";
import { candidates, positions } from "@/lib/recruitment";
import { POSITION_STATUS, STAGES } from "@/lib/recruitment-meta";
import { countActiveSessions, requireUser } from "@/lib/session";
import { trainings } from "@/lib/trainings";
import { TRAINING_TYPES } from "@/lib/trainings-meta";

export type AssistantState = { reply?: string; error?: string };

const MAX_TURNS = 14;
const MAX_CHARS = 6000;
/** Pajzsi saját válaszaiból több marad meg, hogy a „folytasd” / „írd át rövidebbre” kérés is működjön. */
const MAX_REPLY_CHARS = 9000;

function cleanTurns(input: unknown): ChatTurn[] {
  if (!Array.isArray(input)) return [];
  const turns = input
    .filter(
      (turn): turn is ChatTurn =>
        typeof turn === "object" &&
        turn !== null &&
        (turn.role === "user" || turn.role === "assistant") &&
        typeof turn.content === "string" &&
        turn.content.trim().length > 0,
    )
    .map((turn) => ({ role: turn.role, content: turn.content.trim().slice(0, turn.role === "assistant" ? MAX_REPLY_CHARS : MAX_CHARS) }))
    .slice(-MAX_TURNS);
  // A beszélgetésnek felhasználói üzenettel kell kezdődnie, és azzal is kell végződnie.
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns.at(-1)?.role === "user" ? turns : [];
}

async function context() {
  const user = await requireUser();
  const now = new Date();
  const [insights, activity, sessions] = await Promise.all([loadInsights(), loadActivity(user.session.userId, now), countActiveSessions(user.session.userId)]);
  return { user, now, insights, briefing: briefingFrom(insights, { totp: Boolean(user.totpEnabledAt), failures: activity.failures, sessions }) };
}

/** A mai helyzet a lebegő ablak nyitólapjához; AI nélkül is működik. */
export async function assistantBriefing(): Promise<BriefingItem[]> {
  return (await context()).briefing;
}

/** Számok, teendők, lejáratok, távollétek egy lekérésben (a panel füleihez és a menü jelvényeihez). */
export async function assistantInsights(): Promise<Insights> {
  await requireUser();
  return loadInsights();
}

export async function askAssistant(history: ChatTurn[], page?: string): Promise<AssistantState> {
  const { user, now, insights, briefing } = await context();
  if (!aiAvailable()) return { error: "A csevegés még nincs bekapcsolva (a szerveren nincs AI-kulcs beállítva). A többi fül AI nélkül is működik." };

  const turns = cleanTurns(history);
  if (!turns.length) return { error: "Írj be egy kérdést." };
  if (!(await takeQuota(user.id, "chat", 60))) return { error: "Elfogyott az óránkénti keret (60 kérdés). Próbáld újra később." };

  // Csak belső útvonal kerülhet a promptba (azonosítók nélkül).
  const where = typeof page === "string" && /^\/[a-z\-/]{0,60}/.test(page) ? page.replace(/\/[0-9a-f]{24}/gi, "/…").slice(0, 60) : undefined;
  try {
    const { reply } = await aiChat({
      system: buildSystemPrompt({ briefing, now, firstName: user.firstName, details: insightLines(insights), page: where }),
      turns,
      maxTokens: 2400,
      smart: true,
    });
    return { reply };
  } catch (error) {
    if (error instanceof AiError) return { error: error.message };
    console.error("Asszisztens hiba:", (error as Error).name);
    return { error: "Váratlan hiba történt, próbáld újra." };
  }
}

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/**
 * Gyorskereső a teljes HR-rendszerben: munkatársak, jelöltek, képzések, álláshelyek, HR-dokumentumok és oldalak.
 * Az adatbázisból közvetlenül a belépett felhasználónak válaszol – az AI-hoz semmi nem kerül belőle.
 */
export async function assistantSearch(raw: string): Promise<{ hits: SearchHit[]; error?: string }> {
  const user = await requireUser();
  const query = String(raw ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (query.length < 2) return { hits: [] };
  if (!(await takeQuota(user.id, "search", 400))) return { hits: [], error: "Túl sok keresés rövid idő alatt, próbáld újra később." };

  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const [people, applicants, courses, jobs, documents] = await Promise.all([
    (await employees())
      .find(
        { $or: [{ name: pattern }, { position: pattern }, { department: pattern }, { email: pattern }, { phone: pattern }, { guardLicenseNumber: pattern }, { company: pattern }] },
        { projection: { name: 1, position: 1, department: 1, status: 1, company: 1 } },
      )
      .sort({ status: 1, name: 1 })
      .limit(8)
      .toArray()
      .catch(() => []),
    (await candidates())
      .find({ name: pattern }, { projection: { name: 1, positionId: 1, stage: 1 } })
      .sort({ updatedAt: -1 })
      .limit(5)
      .toArray()
      .catch(() => []),
    (await trainings())
      .find({ $or: [{ name: pattern }, { trainer: pattern }, { location: pattern }] }, { projection: { name: 1, type: 1, startDate: 1 } })
      .sort({ startDate: -1 })
      .limit(4)
      .toArray()
      .catch(() => []),
    (await positions())
      .find({ $or: [{ title: pattern }, { department: pattern }, { location: pattern }] }, { projection: { title: 1, status: 1, department: 1 } })
      .sort({ updatedAt: -1 })
      .limit(4)
      .toArray()
      .catch(() => []),
    (await hrDocuments())
      .find({ $or: [{ number: pattern }, { title: pattern }, { employeeName: pattern }] }, { projection: { number: 1, title: 1, employeeName: 1 } })
      .sort({ createdAt: -1 })
      .limit(4)
      .toArray()
      .catch(() => []),
  ]);

  const needle = fold(query);
  const pages: SearchHit[] = ASSISTANT_PAGES.filter((page) => fold(page.label).includes(needle))
    .slice(0, 4)
    .map((page) => ({ kind: "oldal", title: page.label.split(" (")[0], sub: page.href, href: page.href }));

  const hits: SearchHit[] = [
    ...people.map((doc): SearchHit => ({
      kind: "munkatars",
      title: doc.name,
      sub: [doc.position, doc.department, doc.company].filter(Boolean).join(" · "),
      href: `/munkavallalok/${doc._id}`,
      badge: EMPLOYEE_STATUS_SHORT[doc.status] ?? doc.status,
    })),
    ...applicants.map((doc): SearchHit => ({ kind: "jelolt", title: doc.name, sub: "Jelölt", href: `/toborzas/${doc.positionId}/jelolt/${doc._id}`, badge: STAGES[doc.stage] ?? doc.stage })),
    ...jobs.map((doc): SearchHit => ({ kind: "allashely", title: doc.title, sub: doc.department ?? "Álláshely", href: `/toborzas/${doc._id}`, badge: POSITION_STATUS[doc.status] ?? doc.status })),
    ...courses.map((doc): SearchHit => ({ kind: "kepzes", title: doc.name, sub: `${TRAINING_TYPES[doc.type] ?? doc.type} · ${doc.startDate}`, href: `/kepzesek/${doc._id}` })),
    ...documents.map((doc): SearchHit => ({ kind: "dokumentum", title: `${doc.number} · ${doc.title}`, sub: doc.employeeName, href: `/dokumentumok/${doc._id}` })),
    ...pages,
  ];
  return { hits };
}
