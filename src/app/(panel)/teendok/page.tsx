import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertOctagon, AlertTriangle, ArrowRight, CheckCircle2, ListChecks, Sparkles } from "lucide-react";
import { AskPajzsi } from "@/components/ask-pajzsi";
import { PageTitle } from "@/components/page-title";
import { Skeleton, Stat } from "@/components/ui";
import { formatShortDate } from "@/lib/dates";
import { loadInsights } from "@/lib/insights";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Teendők" };

export default function TodosPage({ searchParams }: PageProps<"/teendok">) {
  return (
    <div className="space-y-8">
      <PageTitle eyebrow="Munka" title="Mai" accent="teendők.">
        A rendszer folyamatosan összeveti a munkatársak adatait, a lejáratokat, a távolléteket, a be- és kilépéseket, a toborzást és a képzéseket – itt
        látod, mi sürgős és mire érdemes figyelni. Amit elintézel, magától eltűnik a listáról.
      </PageTitle>
      <Suspense fallback={<Skeleton className="h-[32rem]" />}>
        <Todos searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function Todos({ searchParams }: Pick<PageProps<"/teendok">, "searchParams">) {
  const [, params] = await Promise.all([requireUser(), searchParams]);
  const data = await loadInsights();
  const { items, errors, warnings } = data.todos;
  const area = one(params.terulet);
  const level = one(params.szint);
  const areas = [...new Set(items.map((item) => item.area))];
  const shown = items.filter((item) => (!area || item.area === area) && (!level || item.level === level));
  const link = (next: { terulet?: string; szint?: string }) => {
    const query = new URLSearchParams();
    const merged = { terulet: area, szint: level, ...next };
    if (merged.terulet) query.set("terulet", merged.terulet);
    if (merged.szint) query.set("szint", merged.szint);
    const text = query.toString();
    return text ? `/teendok?${text}` : "/teendok";
  };
  const chip = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${active ? "border-rose/70 bg-rose/15 text-rose-bright" : "border-white/12 text-white/60 hover:border-rose/40 hover:text-white"}`;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Link href={link({ szint: level === "error" ? "" : "error" })} className="block">
          <Stat label="Sürgős" value={errors} icon={AlertOctagon} tone={errors ? "text-red-300" : "text-emerald-300"} hint="lejárt vagy elmaradt" />
        </Link>
        <Link href={link({ szint: level === "warning" ? "" : "warning" })} className="block">
          <Stat label="Figyelendő" value={warnings} icon={AlertTriangle} tone={warnings ? "text-amber-300" : "text-white"} hint="közelgő határidő, hiányzó adat" />
        </Link>
        <Stat label="Érintett terület" value={areas.length} icon={ListChecks} hint={areas.slice(0, 4).join(", ") || "nincs nyitott tétel"} />
      </div>

      {items.length === 0 ? (
        <div className="pg-glass grid place-items-center gap-3 px-6 py-16 text-center">
          <CheckCircle2 size={48} aria-hidden className="text-emerald-300" />
          <p className="font-display text-2xl font-semibold">Minden rendben 💗</p>
          <p className="max-w-md text-sm text-white/60">Nincs lejárt alkalmasság, elmaradt belépési teendő, várakozó jelölt vagy hiányzó adat. Élvezd a nyugalmat!</p>
        </div>
      ) : (
        <section className="pg-glass p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <Link href={link({ terulet: "" })} className={chip(!area)}>
              Mind <span className="opacity-60">{items.length}</span>
            </Link>
            {areas.map((key) => (
              <Link key={key} href={link({ terulet: area === key ? "" : key })} className={chip(area === key)}>
                {key} <span className="opacity-60">{items.filter((item) => item.area === key).length}</span>
              </Link>
            ))}
            <AskPajzsi ask="Mi a legsürgősebb teendőm ma, és milyen sorrendben érdemes haladnom?" className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-rose/40 bg-rose/8 px-3 py-1.5 text-xs font-semibold text-rose-bright transition hover:bg-rose/15">
              <Sparkles size={13} aria-hidden /> Pajzsi, miben segítesz?
            </AskPajzsi>
          </div>

          {shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-white/55">Ezzel a szűréssel nincs tétel.</p>
          ) : (
            <ul className="space-y-2">
              {shown.map((item, index) => (
                <li key={`${item.href}-${index}`} className="pg-rise" style={{ animationDelay: `${Math.min(index, 12) * 0.03}s` }}>
                  <Link
                    href={item.href}
                    className={`group flex items-start gap-3.5 rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:brightness-125 ${item.level === "error" ? "border-red-400/25 bg-red-500/8" : "border-amber-300/20 bg-amber-300/6"}`}
                  >
                    <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${item.level === "error" ? "bg-red-500/18 text-red-300" : "bg-amber-300/14 text-amber-300"}`}>
                      {item.level === "error" ? <AlertOctagon size={19} aria-hidden /> : <AlertTriangle size={19} aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="rounded bg-white/8 px-1.5 py-0.5 text-[0.62rem] font-bold tracking-wide text-white/60 uppercase">{item.area}</span>
                        <span className="font-semibold">{item.title}</span>
                        {item.date && <span className="text-xs text-white/45">{formatShortDate(item.date)}</span>}
                      </span>
                      <span className="mt-1 block text-sm leading-snug text-white/65">{item.message}</span>
                    </span>
                    <ArrowRight size={17} aria-hidden className="mt-2.5 shrink-0 text-white/30 transition group-hover:translate-x-1 group-hover:text-rose" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
