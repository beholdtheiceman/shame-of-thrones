"use client";

import { useEffect, useState } from "react";
import { useCopy } from "@/lib/copy";
import { locate, useHere, type Here, type LocateProblem } from "@/lib/here";

/** The crosshair every map app has: find me and show me what's around. */
export function LocateButton({ onLocated }: { onLocated: (here: Here) => void }) {
  const t = useCopy();
  const here = useHere();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<LocateProblem | null>(null);

  useEffect(() => {
    if (!problem) return;
    const timer = window.setTimeout(() => setProblem(null), 8_000);
    return () => window.clearTimeout(timer);
  }, [problem]);

  async function find() {
    setBusy(true);
    setProblem(null);
    try {
      onLocated(await locate());
    } catch (e) {
      setProblem(e === "blocked" || e === "off" ? e : "failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-3 flex items-end justify-end gap-2.5">
      {problem && (
        <p role="status" className="pixel-chip pointer-events-auto min-w-0 flex-1 bg-vellum-raised px-3 py-2 font-mono text-[17px] leading-tight text-ink">
          {t(problem === "failed" ? "locateFailed" : "locateBlocked")}
        </p>
      )}
      <button
        type="button"
        onClick={() => void find()}
        disabled={busy}
        aria-label={t("findMe")}
        title={t("findMe")}
        className={`pixel-tool pointer-events-auto flex h-[52px] w-[52px] shrink-0 items-center justify-center ${here ? "text-brass-strong" : "text-ink"}`}
      >
        <svg viewBox="0 0 13 13" width="26" height="26" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true"
          className={busy ? "motion-safe:animate-pulse" : ""}>
          <path d="M6 0h1v3h-1zM6 10h1v3h-1zM0 6h3v1h-3zM10 6h3v1h-3zM4 2h5v1h-5zM4 10h5v1h-5zM2 4h1v5h-1zM10 4h1v5h-1zM3 3h1v1h-1zM9 3h1v1h-1zM3 9h1v1h-1zM9 9h1v1h-1z" />
          {here && <path d="M5 5h3v3h-3z" />}
        </svg>
      </button>
    </div>
  );
}
