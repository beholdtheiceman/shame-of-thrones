"use client";

import { useState } from "react";
import { haversineMeters } from "@sot/core";
import { recordMetric, type ThroneDTO } from "@/lib/api";
import { useCopy } from "@/lib/copy";
import { locate, type Here } from "@/lib/here";
import { placesNear } from "@/lib/places";
import { useStore } from "@/lib/store";

/** Farther than this, a good rating isn't worth the trip. */
const WORTHY_WITHIN_M = 8_000;

/** Unrated places aren't equally good bets: a mapped public restroom is worth
 * a few extra steps, and plenty of parks have none. */
function guess(throne: ThroneDTO): number {
  if (!throne.place) return 0;
  if (throne.name === "Public restroom") return -200;
  return throne.category === "park" ? 600 : 0;
}

function nearest(here: Here, thrones: ThroneDTO[], within = Infinity): ThroneDTO | null {
  let best: ThroneDTO | null = null;
  let bestDist = within;
  for (const throne of thrones) {
    const d = haversineMeters(here, throne) + guess(throne);
    if (d < bestDist) {
      bestDist = d;
      best = throne;
    }
  }
  return best;
}

export function NearestWorthyButton({ onFound }: { onFound: (throne: ThroneDTO) => void }) {
  const { state } = useStore();
  const t = useCopy();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    setBusy(true);
    setNotice(null);
    try {
      const here = await locate();
      const thrones = state.realm?.thrones ?? [];
      let found = nearest(here, thrones.filter((x) => x.score !== null && x.score >= 3.5), WORTHY_WITHIN_M);
      if (!found) {
        // Nothing players vouch for nearby: the closest place likely to have one.
        const places = await placesNear(here.lat, here.lng, state.realm);
        const unrated = [...thrones.filter((x) => x.score === null), ...places];
        found = nearest(here, unrated, WORTHY_WITHIN_M);
        setNotice(found ? t("nearestUnrated") : t("nearestNone"));
      }
      void recordMetric("nwt_outcome", { success: found !== null });
      if (found) onFound(found);
    } catch (e) {
      setNotice(t(e === "blocked" || e === "off" ? "locateBlocked" : "locateFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative min-w-0 flex-1">
      {notice && (
        <p
          role="status"
          className="pixel-chip pointer-events-auto absolute inset-x-0 bottom-full mb-2.5 bg-vellum-raised px-2.5 py-1.5 text-center font-mono text-[16px] leading-tight text-ink"
        >
          {notice}
        </p>
      )}
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={busy}
        className="pixel-btn pointer-events-auto h-full min-h-[54px] w-full px-3 py-2 font-display text-[11px] leading-relaxed"
      >
        {busy ? "Scouting…" : t("nearestWorthy")}
      </button>
    </div>
  );
}
