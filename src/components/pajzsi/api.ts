import type { BriefingItem, Insights, SearchHit } from "@/lib/pajzsi-types";

export type { BriefingItem } from "@/lib/pajzsi-types";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type TicketInput = { kind: string; priority: string; title: string; description: string; page: string; diagnostics?: string[] };
export type TicketResult = { ok?: boolean; number?: string; emailed?: boolean; error?: string };

/** A szerveroldali műveletek csomagja, amit a lebegő ablak használ. */
export type PajzsiApi = {
  ask: (history: ChatMessage[], page?: string) => Promise<{ reply?: string; error?: string }>;
  briefing: () => Promise<BriefingItem[]>;
  insights: () => Promise<Insights>;
  search: (query: string) => Promise<{ hits: SearchHit[]; error?: string }>;
  ticket: (input: TicketInput) => Promise<TicketResult>;
};
