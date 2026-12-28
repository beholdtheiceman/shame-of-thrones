"use client";

import { PixelImg } from "@/components/PixelImg";

export type TabId = "realm" | "ledger" | "ranks" | "standings";

const TABS: { id: TabId; label: string; w: number; h: number }[] = [
  { id: "realm", label: "Realm", w: 9, h: 8 },
  { id: "ledger", label: "Ledger", w: 9, h: 8 },
  { id: "ranks", label: "Ranks", w: 9, h: 7 },
  { id: "standings", label: "Standings", w: 9, h: 7 },
];

export function TabBar({
  active,
  onChange,
}: {
  active: TabId;
  onChange: (tab: TabId) => void;
}) {
  return (
    <nav
      aria-label="Main"
      className="grid shrink-0 grid-cols-4 border-t-4 border-vellum-line bg-vellum-raised pb-[env(safe-area-inset-bottom)]"
    >
      {TABS.map((t) => {
        const on = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            aria-current={on ? "page" : undefined}
            className={`flex h-16 flex-col items-center justify-center gap-1.5 ${on ? "bg-vellum" : ""}`}
          >
            <span className="flex h-4 items-end">
              <PixelImg src={`/sprites/ic-${t.id}-${on ? "on" : "off"}.png`} w={t.w} h={t.h} />
            </span>
            <span
              className={`font-mono text-[17px] leading-none ${on ? "text-brass-strong" : "text-ink-soft"}`}
            >
              {t.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
