/** Pajzsi és az Áttekintés közös, kliens- és szerveroldalon is használható típusai; szerveroldali kódot nem importál. */

export type BriefingItem = { tone: "ok" | "warn" | "bad" | "info"; text: string; href?: string };

export type TodoItem = {
  level: "error" | "warning";
  /** A terület rövid neve (pl. „Lejárat”, „Belépés”, „Toborzás”). */
  area: string;
  title: string;
  message: string;
  /** ÉÉÉÉ-HH-NN */
  date?: string;
  href: string;
};

export type Slice = { label: string; value: number };

export type ExpiryRow = { employeeId: string; name: string; kind: string; label: string; date: string; daysLeft: number };

export type AwayRow = { employeeId: string; name: string; type: string; typeLabel: string; from: string; to: string };

export type ProcessRow = { id: string; kind: "belepes" | "kilepes"; name: string; position?: string; percent: number; overdue: number; referenceDate: string };

export type InterviewRow = { candidateId: string; positionId: string; name: string; position: string; date: string; time: string; place: string };

export type TrainingPulse = { id: string; name: string; date: string; participants: number; typeLabel: string };

export type Anniversary = { employeeId: string; name: string; years: number; date: string; daysLeft: number };

export type Insights = {
  /** ÉÉÉÉ-HH-NN (budapesti nap) */
  today: string;
  headcount: {
    aktiv: number;
    belepes: number;
    szunetel: number;
    kilepett: number;
    /** A jelenlegi állomány: aktív + belépés alatt + szünetel. */
    current: number;
    joiners: number;
    leavers: number;
    /** Az elmúlt 12 hónap: hó végi létszám, belépők, kilépők. */
    trend: { month: string; label: string; headcount: number; joiners: number; leavers: number }[];
    /** Kilépők az elmúlt 12 hónapban ÷ átlagos létszám × 100. */
    fluctuation: number;
    byPosition: Slice[];
    byCompany: Slice[];
  };
  expiries: {
    expired: number;
    soon: number;
    later: number;
    byKind: { key: string; label: string; expired: number; soon: number }[];
    items: ExpiryRow[];
  };
  absences: {
    today: AwayRow[];
    upcoming: AwayRow[];
    /** A következő 10 munkanap: hányan lesznek távol. */
    days: { day: string; label: string; count: number }[];
  };
  processes: { open: number; onboarding: number; offboarding: number; overdueSteps: number; items: ProcessRow[] };
  recruitment: {
    openPositions: number;
    openHeadcount: number;
    active: number;
    hired: number;
    stages: { key: string; label: string; count: number }[];
    interviews: InterviewRow[];
    waiting: number;
  };
  trainings: { upcoming: TrainingPulse[]; thisYear: number; missingResults: number; certExpired: number; certSoon: number };
  leave: { year: number; withoutAllowance: number; negative: number; usedDays: number };
  quality: { missingStart: number; missingMedical: number; missingGuard: number; flagged: number; missingDocs: number; score: number };
  anniversaries: Anniversary[];
  documents: { total: number; thisMonth: number };
  todos: { errors: number; warnings: number; items: TodoItem[] };
};

export type SearchHit = {
  kind: "munkatars" | "jelolt" | "kepzes" | "allashely" | "oldal" | "dokumentum";
  title: string;
  sub?: string;
  href: string;
  badge?: string;
};

/** A menü jelvényei (útvonal → darabszám) az összesítőből. */
export function navBadges(data: Insights): Record<string, number> {
  return {
    "/teendok": data.todos.errors + data.todos.warnings,
    "/lejaratok": data.expiries.expired,
    "/be-kilepes": data.processes.overdueSteps,
    "/tavollet": data.absences.today.length,
    "/toborzas": data.recruitment.waiting,
  };
}

/** A menü ezt az eseményt figyeli: Pajzsi minden frissítéskor elküldi a friss jelvényeket. */
export const INSIGHTS_EVENT = "pajzsi:insights";
