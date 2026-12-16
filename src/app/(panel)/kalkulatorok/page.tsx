import type { Metadata } from "next";
import { Suspense } from "react";
import { Sparkles } from "lucide-react";
import { AskPajzsi } from "@/components/ask-pajzsi";
import { Calculator } from "@/components/calculators";
import { TOOLS } from "@/lib/hr-tools";
import { PageTitle } from "@/components/page-title";
import { Panel, Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Kalkulátorok" };

export default function CalculatorsPage() {
  return (
    <div className="space-y-8">
      <PageTitle eyebrow="Tudás és riport" title="Okos" accent="HR-kalkulátorok.">
        Szabadság, felmondási idő és végkielégítés, határidők és bérköltség – azonnal, a Munka törvénykönyve általános szabályai szerint. Az adatok a
        böngészőben maradnak, semmit nem mentünk el belőlük.
      </PageTitle>

      <nav aria-label="Kalkulátorok" className="flex flex-wrap gap-2">
        {TOOLS.map(({ key, title, icon: Icon }) => (
          <a key={key} href={`#${key}`} className="inline-flex items-center gap-2 rounded-full border border-white/12 px-3.5 py-2 text-sm font-medium text-white/70 transition hover:border-rose/50 hover:text-white">
            <Icon size={15} aria-hidden className="text-rose" /> {title}
          </a>
        ))}
        <AskPajzsi ask="Segíts kiszámolni egy munkajogi határidőt vagy juttatást – mit kell megadnom?" className="inline-flex items-center gap-2 rounded-full border border-rose/40 bg-rose/8 px-3.5 py-2 text-sm font-semibold text-rose-bright transition hover:bg-rose/15">
          <Sparkles size={15} aria-hidden /> Kérdezd Pajzsit
        </AskPajzsi>
      </nav>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        {TOOLS.map(({ key, title, line, icon }) => (
          <div key={key} id={key} className="scroll-mt-24">
            <Panel title={title} icon={icon}>
              <p className="-mt-2 mb-5 text-sm text-white/55">{line}</p>
              {/* A kalkulátorok a mai napból indulnak, ezért kérésenként (nem előre) rajzolódnak ki. */}
              <Suspense fallback={<Skeleton className="h-72" />}>
                <Calculator tool={key} />
              </Suspense>
            </Panel>
          </div>
        ))}
      </div>

      <p className="max-w-3xl text-xs leading-relaxed text-white/40">
        A számítások tájékoztató jellegűek: az Mt. általános szabályait követik, de kollektív szerződés, a felek megállapodása vagy egyedi körülmény (pl.
        védett kor, vezető állású munkavállaló, munkaidőkeret) eltérést adhat. Bizonytalan esetben egyeztess jogásszal vagy a bérszámfejtéssel.
      </p>
    </div>
  );
}
