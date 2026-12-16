import type { ReactNode } from "react";

export function PageTitle({
  eyebrow,
  title,
  accent,
  children,
}: {
  eyebrow: string;
  title: string;
  accent?: string;
  children?: ReactNode;
}) {
  return (
    <div className="pg-rise">
      <p className="inline-flex items-center gap-2 rounded-full border border-rose/25 bg-rose/8 px-3 py-1 text-[0.66rem] font-semibold tracking-[0.2em] text-rose-bright uppercase">
        <span aria-hidden className="size-1.5 rounded-full bg-rose shadow-[0_0_8px_2px_rgba(232,167,150,0.7)]" />
        {eyebrow}
      </p>
      <h1 className="mt-3 font-display text-3xl leading-[1.08] font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-[2.6rem]">
        {title} {accent && <span className="pg-headline">{accent}</span>}
      </h1>
      {children && <div className="mt-3 max-w-2xl leading-relaxed text-white/60">{children}</div>}
    </div>
  );
}
