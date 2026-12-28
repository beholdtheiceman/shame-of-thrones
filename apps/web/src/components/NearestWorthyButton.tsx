"use client";

import { useState } from "react";
import { REALM_CENTER } from "@sot/core";
import { haversineMeters } from "@sot/core";
import { recordMetric } from "@/lib/api";
import { useCopy } from "@/lib/copy";
import { useStore } from "@/lib/store";

export function NearestWorthyButton({
  onFound,
}: {
  onFound: (throneId: string, coords: [number, number]) => void;
}) {
  const { state } = useStore();
  const t = useCopy();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function locateAndPick(origin: { lat: number; lng: number }, usedFallback: boolean) {
    const thrones = state.realm?.thrones ?? [];
    const worthy = thrones.filter((t) => t.score !== null && t.score >= 3.5);
    const pool = worthy.length > 0 ? worthy : thrones;

    let best = pool[0];
    let bestDist = Infinity;
    for (const t of pool) {
      const d = haversineMeters(origin, { lat: t.lat, lng: t.lng });
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    if (!best) {
      // No throne to send the user to — the NWT could not succeed.
      void recordMetric("nwt_outcome", { success: false });
      setBusy(false);
      return;
    }
    void recordMetric("nwt_outcome", { success: true });
    setNotice(
      usedFallback
        ? "Location unavailable — showing the Realm's most acclaimed throne instead."
        : null
    );
    onFound(best.id, [best.lat, best.lng]);
    setBusy(false);
  }

  function handleClick() {
    setBusy(true);
    setNotice(null);
    if (!("geolocation" in navigator)) {
      locateAndPick({ lat: REALM_CENTER[0], lng: REALM_CENTER[1] }, true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        locateAndPick(
          { lat: pos.coords.latitude, lng: pos.coords.longitude },
          false
        ),
      () => locateAndPick({ lat: REALM_CENTER[0], lng: REALM_CENTER[1] }, true),
      { timeout: 6000 }
    );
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
        onClick={handleClick}
        disabled={busy}
        className="pixel-btn pointer-events-auto h-full min-h-[54px] w-full px-3 py-2 font-display text-[11px] leading-relaxed"
      >
        {busy ? "Scouting…" : t("nearestWorthy")}
      </button>
    </div>
  );
}
