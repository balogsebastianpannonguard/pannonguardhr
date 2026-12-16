"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BriefcaseBusiness,
  Calculator,
  CalendarDays,
  CalendarOff,
  FileText,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  MailOpen,
  Network,
  Scale,
  ShieldCheck,
  TimerReset,
  UserRoundCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { INSIGHTS_EVENT } from "@/lib/pajzsi-types";

type NavLink = { href: string; label: string; icon: LucideIcon; /** A jelvény színe: piros (sürgős) vagy semleges (tájékoztató). */ badge?: "alert" | "info" };
type NavGroup = { title: string; links: NavLink[] };

const GROUPS: NavGroup[] = [
  {
    title: "Munka",
    links: [
      { href: "/", label: "Áttekintés", icon: LayoutDashboard },
      { href: "/teendok", label: "Teendők", icon: ListChecks, badge: "alert" },
      { href: "/naptar", label: "HR-naptár", icon: CalendarDays },
    ],
  },
  {
    title: "Állomány",
    links: [
      { href: "/munkavallalok", label: "Munkatársak", icon: Users },
      { href: "/szervezet", label: "Szervezet", icon: Network },
      { href: "/lejaratok", label: "Lejáratok", icon: TimerReset, badge: "alert" },
      { href: "/tavollet", label: "Távollétek", icon: CalendarOff, badge: "info" },
    ],
  },
  {
    title: "Munkaügy",
    links: [
      { href: "/be-kilepes", label: "Belépés és kilépés", icon: UserRoundCheck, badge: "alert" },
      { href: "/dokumentumok", label: "HR-dokumentumok", icon: FileText },
      { href: "/toborzas", label: "Toborzás", icon: BriefcaseBusiness, badge: "info" },
      { href: "/kepzesek", label: "Képzések", icon: GraduationCap },
    ],
  },
  {
    title: "Tudás és riport",
    links: [
      { href: "/kimutatasok", label: "Kimutatások", icon: BarChart3 },
      { href: "/jog", label: "Jog és szabályzat", icon: Scale },
      { href: "/kommunikacio", label: "Kommunikáció", icon: MailOpen },
      { href: "/kalkulatorok", label: "Kalkulátorok", icon: Calculator },
    ],
  },
  { title: "Fiók", links: [{ href: "/biztonsag", label: "Biztonság", icon: ShieldCheck }] },
];

export function SidebarNav({ compact = false }: { compact?: boolean }) {
  return (
    <Suspense fallback={<NavList compact={compact} pathname={null} />}>
      <LiveNav compact={compact} />
    </Suspense>
  );
}

function LiveNav({ compact }: { compact: boolean }) {
  return <NavList compact={compact} pathname={usePathname()} />;
}

/** A jelvények számai Pajzsitól érkeznek (ő tölti és frissíti az összesítőt), így a menü nem kér külön adatot. */
function useBadges() {
  const [badges, setBadges] = useState<Record<string, number>>({});
  useEffect(() => {
    const onInsights = (event: Event) => setBadges((event as CustomEvent<Record<string, number>>).detail ?? {});
    window.addEventListener(INSIGHTS_EVENT, onInsights);
    return () => window.removeEventListener(INSIGHTS_EVENT, onInsights);
  }, []);
  return badges;
}

function Badge({ count, kind }: { count: number; kind: "alert" | "info" }) {
  if (!count) return null;
  return (
    <span
      className={`pg-pop ml-auto grid min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[0.62rem] leading-5 font-bold tabular-nums ${
        kind === "alert" ? "bg-red-500/90 text-white shadow-[0_0_12px_-2px_rgba(239,68,68,0.8)]" : "bg-white/10 text-white/70"
      }`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

function NavList({ compact, pathname }: { compact: boolean; pathname: string | null }) {
  const badges = useBadges();
  const isActive = (href: string) =>
    pathname !== null && (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

  if (compact) {
    return (
      <nav aria-label="Fő navigáció" className="flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none]">
        {GROUPS.flatMap((group) => group.links).map(({ href, label, icon: Icon, badge }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? "page" : undefined}
            className="pg-nav-link flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-white/60 transition hover:bg-white/5 hover:text-white"
          >
            <Icon size={16} aria-hidden className="text-white/45" />
            {label}
            {badge && <Badge count={badges[href] ?? 0} kind={badge} />}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label="Fő navigáció" className="space-y-5">
      {GROUPS.map((group) => (
        <div key={group.title}>
          <p className="mb-1.5 px-3.5 text-[0.62rem] font-semibold tracking-[0.2em] text-white/35 uppercase">{group.title}</p>
          <div className="flex flex-col gap-0.5">
            {group.links.map(({ href, label, icon: Icon, badge }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(href) ? "page" : undefined}
                className="pg-nav-link group flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium text-white/60 transition hover:bg-white/5 hover:text-white"
              >
                <Icon size={17} aria-hidden className="shrink-0 text-white/45 transition group-hover:scale-110 group-hover:text-rose" />
                <span className="truncate">{label}</span>
                {badge && <Badge count={badges[href] ?? 0} kind={badge} />}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}
