"use client";

import { HOUSE_BY_ID, fiefCardModel, type FiefControl } from "@sot/core";
import { PixelImg } from "@/components/PixelImg";
import { SHIELD_SPRITE } from "@/components/map/sprites";
import { useCopy } from "@/lib/copy";
import { useEscape } from "@/lib/useEscape";

export function FiefCard({ control, onClose }: { control: FiefControl | null; onClose: () => void }) {
  useEscape(onClose);
  const t = useCopy();
  const model = fiefCardModel(control);
  const leader = model.leaderHouseId ? HOUSE_BY_ID[model.leaderHouseId] : null;

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-[900] flex justify-center px-3">
      <div role="region" aria-label={t("thisFief")} className="pixel-panel pointer-events-auto w-full max-w-md px-[18px] pb-5 pt-[18px]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              className="font-display text-[13px] leading-normal text-ink text-balance"
              // House colors are too dark for small text; lightened they pass AA.
              style={leader ? { color: `color-mix(in srgb, ${leader.colorVar} 50%, white)` } : undefined}
            >
              {leader ? `${leader.name} ${t("holdsThisLand")}` : t("noHouseHolds")}
            </h2>
            {model.contested && (
              <span className="mt-2 inline-block border-2 border-crimson bg-crimson/20 px-2.5 pb-1.5 pt-1 font-mono text-[18px] leading-none text-crimson-strong">
                {t("contested")}
              </span>
            )}
          </div>
          <CloseButton onClose={onClose} />
        </div>

        {model.held ? (
          <ul className="mt-3.5 space-y-2.5">
            {model.rows.map((row) => {
              const house = HOUSE_BY_ID[row.houseId];
              return (
                <li key={row.houseId} className="flex items-center gap-3">
                  <PixelImg {...SHIELD_SPRITE[row.houseId]} />
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between font-mono text-[19px] leading-none text-ink">
                      <span>{house.name}</span>
                      <span className="tabular">{row.percent}%</span>
                    </div>
                    <div className="mt-1 h-2.5 border-2 border-vellum-line bg-vellum">
                      <div className="h-full" style={{ width: `${row.percent}%`, background: house.colorVar }} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 font-mono text-[19px] leading-tight text-ink-soft">{t("claimThisLand")}</p>
        )}
      </div>
    </div>
  );
}

export function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close"
      className="pixel-chip flex h-11 w-11 shrink-0 items-center justify-center bg-vellum font-mono text-[24px] leading-none text-ink"
    >
      ✕
    </button>
  );
}
