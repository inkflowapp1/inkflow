"use client";

import React from "react";
import { usePathname } from "next/navigation";

export function PageShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === "/" || pathname === "";

  if (isHome) {
    return <main className="flex-1">{children}</main>;
  }

  return (
    <main className="flex-1 px-2 pt-2.5 pb-1 md:px-3 md:pt-3">
      <div className="bento-panel relative overflow-hidden min-h-[70vh]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-36 -right-28 h-[340px] w-[340px] rounded-full opacity-20 blur-3xl"
          style={{
            background: "radial-gradient(circle, #00C2FF 0%, #5B4BFF 55%, transparent 75%)",
          }}
        />
        <div className="relative">{children}</div>
      </div>
    </main>
  );
}
