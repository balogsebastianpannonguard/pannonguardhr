"use client";

import type { ReactNode } from "react";
import type { PajzsiOpenDetail } from "@/components/pajzsi/pajzsi";

/** Gomb, amely megnyitja Pajzsit egy füllel, kalkulátorral vagy kész kérdéssel. */
export function AskPajzsi({ children, className, "aria-label": label, ...detail }: PajzsiOpenDetail & { children: ReactNode; className?: string; "aria-label"?: string }) {
  return (
    <button type="button" aria-label={label} className={className} onClick={() => window.dispatchEvent(new CustomEvent("pajzsi:open", { detail }))}>
      {children}
    </button>
  );
}
