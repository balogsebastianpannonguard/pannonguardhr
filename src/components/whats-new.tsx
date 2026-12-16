"use client";

import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, Calculator, CalendarDays, LayoutDashboard, ListChecks, Network, Search, Sparkles, X } from "lucide-react";
import { Mascot } from "@/components/pajzsi/mascot";
import { PAJZSI_OPEN_EVENT } from "@/components/pajzsi/pajzsi";

/** A „Megújult a HR” ablak: böngészőnként egyszer, és csak a kiadás utáni hetekben jelenik meg. */
const RELEASE = "hr-2.0";
const SHOW_UNTIL = new Date("2027-01-31T23:59:59+01:00");
const STORAGE_KEY = `pg-hr-whats-new:${RELEASE}`;

const ITEMS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: LayoutDashboard, title: "Új Áttekintés", text: "Egy képernyőn a mai nap: létszám, lejáratok, távollévők, toborzás, képzések." },
  { icon: ListChecks, title: "Teendők", text: "A rendszer magától összegyűjti, mi sürgős és mi maradt el – a menüben is jelzi." },
  { icon: CalendarDays, title: "HR-naptár", text: "Lejáratok, távollétek, képzések, interjúk és évfordulók egy havi nézetben." },
  { icon: Sparkles, title: "Okosabb Pajzsi", text: "Élő adatokkal válaszol, táblázatot és levelet ír, ismeri a munkajogi szabályokat." },
  { icon: Search, title: "Kereső mindenben", text: "Munkatárs, jelölt, képzés, dokumentum – egy mezőből (Ctrl/⌘+Shift+K)." },
  { icon: Calculator, title: "HR-kalkulátorok", text: "Szabadság, felmondási idő, végkielégítés, határidő és bérköltség." },
  { icon: Network, title: "Szervezet", text: "Ki hol dolgozik: cégek, egységek és munkakörök szerint, vezetőkkel." },
];

export function WhatsNew() {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (Date.now() > SHOW_UNTIL.getTime()) return;
    let seen = false;
    try {
      seen = localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      // Tiltott tárolónál is megjelenik; bezárás után az adott oldalbetöltésen belül nem jön vissza.
    }
    if (seen) return;
    const timer = setTimeout(() => setOpen(true), 700);
    return () => clearTimeout(timer);
  }, []);

  function dismiss() {
    setOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // nincs tároló: csak most zárjuk be
    }
  }

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto p-4 print:hidden" role="dialog" aria-modal="true" aria-labelledby="whats-new-title">
      <button type="button" aria-label="Bezárás" onClick={dismiss} className="pg-wn-fade absolute inset-0 cursor-default bg-ink-950/75 backdrop-blur-md" />

      <div className="pg-wn-pop relative my-auto w-full max-w-2xl">
        <div aria-hidden className="pg-wn-ring absolute -inset-px rounded-[2rem] opacity-80" />
        <div aria-hidden className="absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full bg-rose/25 blur-3xl" />

        <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-ink-900/95 shadow-2xl shadow-black/60">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgb(232_167_150/0.2),transparent_60%)]" />
          {Array.from({ length: 14 }).map((_, index) => (
            <span
              key={index}
              aria-hidden
              className="pg-wn-spark pointer-events-none absolute size-1 rounded-full bg-rose-bright"
              style={{ left: `${(index * 37) % 100}%`, top: `${(index * 53) % 45}%`, animationDelay: `${(index % 7) * 0.45}s` }}
            />
          ))}

          <button ref={closeRef} type="button" onClick={dismiss} aria-label="Bezárás" className="absolute top-4 right-4 z-10 grid size-9 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white">
            <X size={18} aria-hidden />
          </button>

          <div className="relative px-6 pt-8 pb-5 text-center sm:px-10">
            <div className="mx-auto grid w-fit place-items-center">
              <Mascot size={84} mood="happy" float />
            </div>
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-rose/12 px-3 py-1 text-xs font-semibold tracking-[0.2em] text-rose uppercase ring-1 ring-rose/25">
              <Sparkles size={13} aria-hidden /> Új verzió
            </p>
            <h2 id="whats-new-title" className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">
              Megújult a <span className="pg-accent-text">HR</span>!
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm text-white/60">Szebb, átláthatóbb, és sokkal többet tud. Íme a legfontosabb újdonságok:</p>
          </div>

          <ul className="relative grid gap-2.5 px-6 sm:grid-cols-2 sm:px-8">
            {ITEMS.map((item, index) => (
              <li
                key={item.title}
                className={`pg-wn-item flex gap-3 rounded-2xl border border-white/8 bg-white/[0.035] p-3.5 transition hover:border-rose/30 hover:bg-white/[0.06] ${index === ITEMS.length - 1 && ITEMS.length % 2 ? "sm:col-span-2" : ""}`}
                style={{ animationDelay: `${0.15 + index * 0.07}s` }}
              >
                <span className="pg-chip-icon grid size-10 shrink-0 place-items-center rounded-xl">
                  <item.icon size={19} aria-hidden />
                </span>
                <span className="min-w-0 text-left">
                  <span className="block text-sm font-semibold">{item.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-white/55">{item.text}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="relative flex flex-col-reverse items-stretch gap-2 px-6 pt-6 pb-7 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <button type="button" onClick={dismiss} className="h-11 rounded-xl px-4 text-sm font-medium text-white/60 transition hover:bg-white/6 hover:text-white">
              Körülnézek
            </button>
            <button
              type="button"
              onClick={() => {
                dismiss();
                window.dispatchEvent(new CustomEvent(PAJZSI_OPEN_EVENT, { detail: { tab: "chat" } }));
              }}
              className="pg-button group inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 font-semibold"
            >
              Megnézem, mit tud Pajzsi
              <ArrowRight size={18} aria-hidden className="transition group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
