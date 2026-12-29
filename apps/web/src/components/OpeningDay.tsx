"use client";

import { useState, useSyncExternalStore } from "react";
import { firstRatingBonus, showOpeningDay } from "@/lib/firstRating";
import { useCopy } from "@/lib/copy";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/useNow";

const KEY = "sot-opening-day-closed";
const subscribe = () => () => {};
function wasClosed(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Greets newcomers on the bare map. Sits directly above the map buttons. */
export function OpeningDay() {
  const { state } = useStore();
  const t = useCopy();
  const now = useNow();
  const [justClosed, setJustClosed] = useState(false);
  // Counts as closed while rendering on the server, so it never flashes.
  const closedBefore = useSyncExternalStore(subscribe, wasClosed, () => true);

  if (justClosed || closedBefore || !state.realm || state.offline || state.authStatus === "loading") return null;
  if (!showOpeningDay(state.realm.ratings, state.profile?.name ?? null)) return null;

  return (
    <section
      aria-label={t("openingTitle")}
      className="pixel-panel pointer-events-auto mb-3.5 flex items-start gap-2 py-3.5 pl-4 pr-3"
    >
      <div className="min-w-0 flex-1">
        <h2 className="text-[19px] font-semibold leading-tight text-brass-strong">{t("openingTitle")}</h2>
        <p className="mt-1.5 font-mono text-[19px] leading-[1.1] text-ink">
          {t("openingBody")} <span className="text-brass-strong">+{firstRatingBonus(state.profile?.joinedAt, now)} {t("bonusInfluence")}</span>.
        </p>
      </div>
      <button
        type="button"
        aria-label="Close"
        onClick={() => {
          setJustClosed(true);
          try {
            window.localStorage.setItem(KEY, "1");
          } catch {
            // storage unavailable — it stays closed for this visit
          }
        }}
        className="-mr-1 -mt-1.5 flex h-11 w-11 shrink-0 items-center justify-center font-mono text-[22px] leading-none text-ink-soft"
      >
        ✕
      </button>
    </section>
  );
}
