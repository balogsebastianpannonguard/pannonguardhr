import { CalendarHeart, Coins, Hourglass, Scale, type LucideIcon } from "lucide-react";

/** A HR-kalkulátorok listája (szerver- és kliensoldalon is használható). */
export type ToolKey = "szabadsag" | "felmondas" | "hatarido" | "ber";

export const TOOLS: { key: ToolKey; title: string; line: string; icon: LucideIcon }[] = [
  { key: "szabadsag", title: "Szabadság", line: "Éves keret életkor, gyermekek és belépés szerint", icon: CalendarHeart },
  { key: "felmondas", title: "Felmondási idő", line: "Utolsó nap, felmentés, végkielégítés", icon: Scale },
  { key: "hatarido", title: "Határidő", line: "Nap, munkanap vagy hónap múlva", icon: Hourglass },
  { key: "ber", title: "Bérköltség", line: "Bruttó → nettó és teljes munkáltatói költség", icon: Coins },
];
