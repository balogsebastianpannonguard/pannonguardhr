import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Building2, Crown, MapPin, Network, Users, Workflow } from "lucide-react";
import { PageTitle } from "@/components/page-title";
import { Empty, LinkButton, Panel, Skeleton, Stat } from "@/components/ui";
import { EMPLOYEE_STATUS_SHORT, listEmployees, type Employee } from "@/lib/employees";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Szervezet" };

export default function OrganisationPage({ searchParams }: PageProps<"/szervezet">) {
  return (
    <div className="space-y-8">
      <PageTitle eyebrow="Állomány" title="A" accent="szervezet.">
        Ki hol dolgozik: cégek, szervezeti egységek (objektumok, telephelyek) és munkakörök szerint, a vezetőkkel együtt. A kilépett munkatársak nem
        szerepelnek benne.
      </PageTitle>
      <Suspense fallback={<Skeleton className="h-[36rem]" />}>
        <Organisation searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const NO_COMPANY = "Cég nincs megadva";
const NO_UNIT = "Egység nincs megadva";
const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

const count = (values: string[]) => {
  const map = new Map<string, number>();
  for (const value of values) map.set(value, (map.get(value) ?? 0) + 1);
  return [...map].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "hu"));
};

function Person({ person, lead }: { person: Employee; lead: boolean }) {
  return (
    <Link href={`/munkavallalok/${person.id}`} className="pg-row group flex items-center gap-2.5 rounded-xl px-2 py-1.5">
      <span className={`grid size-8 shrink-0 place-items-center rounded-full text-[0.68rem] font-bold ${lead ? "bg-linear-to-br from-rose to-pink text-ink-950" : "bg-linear-to-br from-rose/30 to-pink/20 text-rose-bright"}`}>
        {initials(person.name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 truncate text-sm font-medium group-hover:text-rose-bright">
          <span className="truncate">{person.name}</span>
          {lead && <Crown size={12} aria-label="vezető" className="shrink-0 text-rose" />}
        </span>
        <span className="block truncate text-xs text-white/45">{person.position}</span>
      </span>
      {person.status !== "aktiv" && <span className="shrink-0 rounded-full bg-white/8 px-2 py-0.5 text-[0.62rem] font-semibold text-white/60">{EMPLOYEE_STATUS_SHORT[person.status]}</span>}
    </Link>
  );
}

async function Organisation({ searchParams }: Pick<PageProps<"/szervezet">, "searchParams">) {
  const [, params] = await Promise.all([requireUser(), searchParams]);
  const people = await listEmployees();
  if (people.length === 0) {
    return <Empty icon={Network} title="Még nincs munkatárs a rendszerben" text="Vedd fel az első munkatársat, vagy importáld az állományt – a szervezeti kép magától felépül." action={<LinkButton href="/munkavallalok/uj">Új munkatárs</LinkButton>} />;
  }

  const raw = Array.isArray(params.ceg) ? params.ceg[0] : (params.ceg ?? "");
  const companies = count(people.map((person) => person.company?.trim() || NO_COMPANY));
  const company = companies.some((item) => item.label === raw) ? raw : "";
  const shown = company ? people.filter((person) => (person.company?.trim() || NO_COMPANY) === company) : people;
  // Vezetőnek számít, akit legalább egy munkatárs adatlapján vezetőként jelöltek meg.
  const leads = new Set(people.map((person) => person.manager?.trim().toLowerCase()).filter(Boolean));
  const isLead = (person: Employee) => leads.has(person.name.trim().toLowerCase());
  const positions = count(shown.map((person) => person.position?.trim() || "Munkakör nincs megadva"));
  const units = new Map<string, Employee[]>();
  for (const person of shown) {
    const key = person.department?.trim() || NO_UNIT;
    units.set(key, [...(units.get(key) ?? []), person]);
  }
  const unitList = [...units].sort((a, b) => (a[0] === NO_UNIT ? 1 : b[0] === NO_UNIT ? -1 : b[1].length - a[1].length || a[0].localeCompare(b[0], "hu")));
  const chip = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${active ? "border-rose/70 bg-rose/15 text-rose-bright" : "border-white/12 text-white/60 hover:border-rose/40 hover:text-white"}`;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Munkatárs" value={shown.length} icon={Users} tone="text-rose-bright" hint={company || "minden cég"} />
        <Stat label="Cég" value={companies.filter((item) => item.label !== NO_COMPANY).length} icon={Building2} tone="text-pink-bright" />
        <Stat label="Szervezeti egység" value={unitList.filter(([name]) => name !== NO_UNIT).length} icon={MapPin} />
        <Stat label="Munkakör" value={positions.length} icon={Workflow} />
      </div>

      {companies.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <Link href="/szervezet" className={chip(!company)}>
            Minden cég <span className="opacity-60">{people.length}</span>
          </Link>
          {companies.map((item) => (
            <Link key={item.label} href={`/szervezet?ceg=${encodeURIComponent(item.label)}`} className={chip(company === item.label)}>
              {item.label} <span className="opacity-60">{item.value}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]">
        <Panel title="Munkakörök" icon={Workflow}>
          <ul className="space-y-3">
            {positions.map((item, index) => (
              <li key={item.label}>
                <Link href={`/munkavallalok?q=${encodeURIComponent(item.label)}`} className="group block">
                  <span className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate text-white/80 group-hover:text-rose-bright">{item.label}</span>
                    <b className="shrink-0 tabular-nums">{item.value} fő</b>
                  </span>
                  <span className="block h-2 overflow-hidden rounded-full bg-white/8">
                    <span className="pg-grow block h-full rounded-full bg-linear-to-r from-pink to-rose-bright" style={{ width: `${Math.max(4, (item.value / positions[0].value) * 100)}%`, animationDelay: `${index * 0.05}s` }} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="grid items-start gap-4 md:grid-cols-2">
          {unitList.map(([name, members], index) => {
            const sorted = [...members].sort((a, b) => Number(isLead(b)) - Number(isLead(a)) || a.name.localeCompare(b.name, "hu"));
            const managers = [...new Set(members.map((person) => person.manager?.trim()).filter((value): value is string => Boolean(value)))];
            const visible = sorted.slice(0, 6);
            const rest = sorted.slice(6);
            return (
              <section key={name} className="pg-glass pg-rise p-4" style={{ animationDelay: `${Math.min(index, 10) * 0.04}s` }}>
                <header className="mb-2 flex items-start gap-3 px-1">
                  <span className="pg-chip-icon grid size-10 shrink-0 place-items-center rounded-xl">
                    <MapPin size={18} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-base font-semibold">{name}</h2>
                    <p className="truncate text-xs text-white/50">{managers.length ? `Vezető: ${managers.slice(0, 2).join(", ")}` : "Vezető nincs megadva"}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-rose/12 px-2.5 py-1 text-xs font-bold text-rose-bright">{members.length} fő</span>
                </header>
                <div>
                  {visible.map((person) => (
                    <Person key={person.id} person={person} lead={isLead(person)} />
                  ))}
                </div>
                {rest.length > 0 && (
                  <details className="group/more">
                    <summary className="mt-1 cursor-pointer list-none rounded-lg px-2 py-1.5 text-xs font-semibold text-rose hover:bg-white/5 [&::-webkit-details-marker]:hidden">
                      <span className="group-open/more:hidden">+ még {rest.length} munkatárs</span>
                      <span className="hidden group-open/more:inline">Kevesebb</span>
                    </summary>
                    {rest.map((person) => (
                      <Person key={person.id} person={person} lead={isLead(person)} />
                    ))}
                  </details>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
