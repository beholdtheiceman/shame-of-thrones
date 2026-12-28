"use client";

import { useMemo } from "react";
import { HOUSE_BY_ID, type FiefControl } from "@sot/core";
import { PixelImg } from "@/components/PixelImg";
import { SHIELD_SPRITE } from "@/components/map/sprites";
import { houseShares } from "@/lib/houseShares";
import { useCopy } from "@/lib/copy";

/** Who is winning the Realm, always in view above the map. */
export function HouseBar({ fiefs, onOpen }: { fiefs: FiefControl[]; onOpen: () => void }) {
  const t = useCopy();
  const rows = useMemo(() => houseShares(fiefs), [fiefs]);
  const summary = rows.map((r) => `${HOUSE_BY_ID[r.houseId].name} ${r.percent}%`).join(", ");
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${t("houseStandings")}: ${summary}`}
      className="grid h-11 w-full shrink-0 grid-cols-4 border-b-4 border-vellum-line bg-vellum"
    >
      {rows.map((r) => (
        <span key={r.houseId} className="flex items-center justify-center gap-2">
          <PixelImg {...SHIELD_SPRITE[r.houseId]} />
          <span className="tabular font-mono text-[21px] leading-none text-ink">{r.percent}%</span>
        </span>
      ))}
    </button>
  );
}
