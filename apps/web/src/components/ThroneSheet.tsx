"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, type ThroneDTO } from "@/lib/api";
import { HOUSE_BY_ID, THRONE_CATEGORY_LABEL, cosmeticBySku } from "@sot/core";
import { BannerCrest } from "./BannerCrest";
import { CloseButton } from "./FiefCard";
import { NoRestroom } from "./NoRestroom";
import { PixelImg } from "./PixelImg";
import { KEEP_SPRITE, SHIELD_SPRITE, THRONE_SPRITE } from "@/components/map/sprites";
import { useCopy, usePlainSpeech } from "@/lib/copy";
import { firstBonusOpen } from "@/lib/firstRating";
import { displayTier, INFLUENCE, scoreBand } from "@sot/core";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { useEscape } from "@/lib/useEscape";
import { ReportModal } from "./ReportModal";
import { SignInGate } from "./SignInGate";
import { SittingFlow } from "./SittingFlow";

const AMENITY_LABEL: Record<string, string> = {
  accessible: "Accessible",
  babyChanging: "Baby changing",
  genderNeutral: "Gender-neutral",
  freeAccess: "Free access",
  open24h: "Open 24h",
};

export function ThroneSheet({
  throne,
  onClose,
}: {
  throne: ThroneDTO;
  onClose: () => void;
}) {
  useEscape(onClose);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => { panelRef.current?.focus(); }, []);
  const { state, confirmThrone } = useStore();
  const t = useCopy();
  const { plain } = usePlainSpeech();
  const [mode, setMode] = useState<"detail" | "sitting">("detail");
  const [showSignInGate, setShowSignInGate] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [reporting, setReporting] = useState<{ kind: "throne" | "rating" | "photo"; id: string; label: string } | null>(null);
  const [photos, setPhotos] = useState<Awaited<ReturnType<typeof api.listPhotos>>["photos"]>([]);
  const [photoMessage, setPhotoMessage] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const now = useNow();

  const loadPhotos = useCallback(async () => {
    if (throne.place) return; // nothing is stored about it yet
    try {
      const result = await api.listPhotos(throne.id);
      setPhotos(result.photos);
    } catch {
      setPhotos([]);
    }
  }, [throne.id, throne.place]);

  useEffect(() => { void loadPhotos(); }, [loadPhotos]);

  const score = throne.score;
  const count = throne.ratingCount;
  const tier = score !== null ? displayTier(score) : null;

  const recentRatings = useMemo(
    () =>
      (state.realm?.ratings ?? [])
        .filter((r) => r.throneId === throne.id)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 4),
    [state.realm?.ratings, throne.id]
  );

  async function handleConfirm() {
    if (state.authStatus === "anonymous") {
      setShowSignInGate(true);
      return;
    }
    setConfirmError(null);
    try {
      await confirmThrone(throne.id);
    } catch (e) {
      setConfirmError(e instanceof ApiError ? e.message : e instanceof Error ? e.message : t("connectionError"));
    }
  }

  async function handlePhotoUpload(file: File) {
    setPhotoUploading(true);
    setPhotoMessage(null);
    try {
      const result = await api.uploadPhoto(throne.id, file);
      setPhotoMessage(result.status === "rejected"
        ? t("photoRefusedMsg")
        : t("photoPendingMsg"));
      await loadPhotos();
    } catch (e) {
      setPhotoMessage(e instanceof ApiError ? e.message : t("connectionError"));
    } finally {
      setPhotoUploading(false);
    }
  }

  const everVisited =
    !throne.listed || (state.realm?.ratings ?? []).some((r) => r.throneId === throne.id && r.verified);
  // "Forgotten" means players once vouched for it and then stopped coming. A
  // place nobody has visited yet was never known, so it can't be forgotten.
  const daysSinceConfirmed = Math.floor((now - throne.lastConfirmedAt) / 86_400_000);
  const forgotten = everVisited && now > 0 && daysSinceConfirmed > 120;

  const band = scoreBand(score);
  const amenities = Object.entries(throne.amenities).filter(([, v]) => v);
  const mine = state.profile ? SHIELD_SPRITE[state.profile.houseId] : null;
  const approved = photos.filter((p) => p.status === "approved");
  const waiting = photos.filter((p) => p.mine && p.status !== "approved");
  const canReport = state.authStatus === "ready" && !throne.place;
  const rumored = throne.status === "rumored" && !throne.settled;
  const unproven = throne.listed && !everVisited && state.authStatus === "ready";

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/35 px-2.5 pb-3.5 sm:items-center sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget && mode === "detail" && !reporting) onClose();
      }}
    >
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="throne-sheet-title" className="pixel-panel max-h-[80dvh] w-full max-w-md overflow-y-auto outline-none">
        {mode === "sitting" ? (
          <SittingFlow
            throne={throne}
            onCancel={() => setMode("detail")}
            onSubmitted={() => setMode("detail")}
          />
        ) : (
          <div className="flex flex-col gap-4 px-[18px] pb-5 pt-[18px]">
            <div className="flex items-start gap-3.5">
              <span className="flex h-[92px] w-[76px] shrink-0 items-center justify-center border-[3px] border-vellum-line bg-vellum">
                <PixelImg {...THRONE_SPRITE[band]} scale={4} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="throne-sheet-title" className="font-display text-[13px] leading-normal text-ink [overflow-wrap:anywhere]">
                  {throne.name}
                </h2>
                {throne.category !== "other" && (
                  <p className="mt-1.5 font-mono text-[18px] leading-none text-ink-soft">{THRONE_CATEGORY_LABEL[throne.category]}</p>
                )}
                {tier && score !== null ? (
                  <p className="mt-2 font-mono text-[20px] leading-tight text-ink-soft">
                    <span className="text-brass-strong">{plain ? tier.plainLabel : tier.label}</span>
                    <br />
                    <span className="tabular">{score.toFixed(1)}</span> · {count} {count === 1 ? t("sittingSingular") : t("sittingPlural")}
                  </p>
                ) : (
                  <p className="mt-2 font-mono text-[20px] leading-none text-ink-soft">{t("unrated")}</p>
                )}
              </div>
              <CloseButton onClose={onClose} />
            </div>

            <ul className="flex flex-wrap gap-2">
              {rumored ? (
                <Chip className="bg-brass/20 text-brass-strong">{t("rumored")}</Chip>
              ) : everVisited ? (
                <Chip className="bg-emerald/20 text-emerald">{t("verifiedChip")}</Chip>
              ) : (
                <Chip className="bg-vellum text-brass-strong">{t("unvisited")}</Chip>
              )}
              {forgotten && <Chip className="bg-crimson/20 text-crimson-strong">{t("forgotten")}</Chip>}
              {amenities.map(([k]) => (
                <Chip key={k} className="bg-vellum text-ink">{AMENITY_LABEL[k]}</Chip>
              ))}
            </ul>

            {throne.status === "verified" && !everVisited && score === null && (
              <p className="-mt-1 font-mono text-[17px] leading-tight text-ink-soft">{t(throne.place ? "mayHaveOne" : "unvisitedNote")}</p>
            )}

            {firstBonusOpen(state.realm?.ratings ?? [], throne.id) && (
              <div className="flex items-center gap-3 border-2 border-vellum-line bg-vellum px-3 py-2.5">
                <PixelImg {...(mine ?? KEEP_SPRITE.rated)} />
                <p className="font-mono text-[19px] leading-[1.1] text-ink">
                  {t("firstSitting")}{" "}
                  <span className="text-brass-strong">+{INFLUENCE.firstOfNameBonus} {t("bonusInfluence")}</span>.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMode("sitting")}
              className="pixel-btn min-h-14 w-full px-3 py-3 font-display text-[14px] leading-normal"
            >
              {t("sitHere")}
            </button>

            {throne.status === "rumored" && (
              <button type="button" onClick={handleConfirm} className="pixel-tool min-h-11 w-full px-3 py-2 font-mono text-[18px] leading-tight text-ink">
                {t("confirmThrone")}
              </button>
            )}
            {unproven && <NoRestroom throne={throne} onGone={onClose} />}
            {showSignInGate && <SignInGate />}
            {confirmError && <p className="font-mono text-[17px] text-crimson-strong">{confirmError}</p>}

            {recentRatings.length > 0 && (
              <section>
                <h3 className="font-mono text-[18px] leading-none text-ink-soft">{t("recentTestimony")}</h3>
                <ul className="mt-2.5 space-y-2.5">
                  {recentRatings.map((r) => (
                    <li key={r.id} className="border-2 border-vellum-line bg-vellum p-3">
                      <div className="flex items-center gap-2.5 font-mono text-[18px] leading-none text-ink">
                        {r.bannerStyle ? (
                          <BannerCrest colorVar={HOUSE_BY_ID[r.houseId].colorVar} style={cosmeticBySku(r.bannerStyle)} className="h-4 w-6" />
                        ) : (
                          <PixelImg {...SHIELD_SPRITE[r.houseId]} scale={1} alt={HOUSE_BY_ID[r.houseId].name} />
                        )}
                        <span className="min-w-0 flex-1 truncate">{r.authorName}</span>
                        <span className="tabular text-brass-strong">{r.verdict}/5</span>
                      </div>
                      {r.testimony && <p className="mt-2 text-[16px] leading-snug text-ink-soft [overflow-wrap:anywhere]">&ldquo;{r.testimony}&rdquo;</p>}
                      {canReport && (
                        <ReportLink onClick={() => setReporting({ kind: "rating", id: r.id, label: `a rating at ${throne.name}` })} label={t("report")} />
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {(approved.length > 0 || waiting.length > 0 || canReport) && (
              <section>
                {approved.length > 0 && (
                  <ul className="flex flex-wrap gap-2.5">
                    {approved.map((p) => (
                      <li key={p.id}>
                        {/* Served through a status-checked route, so next/image can't cache it. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={"/api/photos/" + p.id} alt={`${throne.name}, photo from a player`} className="h-24 w-24 border-[3px] border-vellum-line object-cover" />
                        {canReport && (
                          <ReportLink onClick={() => setReporting({ kind: "photo", id: p.id, label: `a portrait of ${throne.name}` })} label={t("report")} />
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {waiting.length > 0 && (
                  <ul className="mt-2.5 flex flex-wrap gap-2">
                    {waiting.map((p) => (
                      <Chip key={p.id} className="bg-vellum text-ink-soft">
                        {p.status === "pending" ? t("photoPendingChip") : t("photoRefusedChip")}
                      </Chip>
                    ))}
                  </ul>
                )}
                {canReport && (
                  <div className="mt-2.5">
                    <label className="pixel-tool flex min-h-11 w-full cursor-pointer items-center justify-center px-3 py-2 font-mono text-[18px] leading-tight text-ink focus-within:outline focus-within:outline-2 focus-within:outline-brass-strong">
                      {photoUploading ? "…" : t("addPhoto")}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={photoUploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handlePhotoUpload(file);
                          e.target.value = "";
                        }}
                        className="sr-only"
                      />
                    </label>
                    <p className="mt-2 font-mono text-[16px] leading-tight text-ink-soft">{t("photoRules")}</p>
                  </div>
                )}
                {photoMessage && <p role="status" className="mt-2 font-mono text-[17px] leading-tight text-ink">{photoMessage}</p>}
              </section>
            )}

            {canReport && (
              <ReportLink onClick={() => setReporting({ kind: "throne", id: throne.id, label: throne.name })} label={t("report")} />
            )}
          </div>
        )}
      </div>
      {reporting && (
        <ReportModal subjectKind={reporting.kind} subjectId={reporting.id} subjectLabel={reporting.label} onClose={() => setReporting(null)} />
      )}
    </div>
  );
}

function Chip({ className, children }: { className: string; children: React.ReactNode }) {
  return <li className={`border-2 border-vellum-line px-2.5 pb-1.5 pt-1 font-mono text-[18px] leading-none ${className}`}>{children}</li>;
}

function ReportLink({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} className="-mb-2 mt-1 min-h-11 self-start text-left font-mono text-[16px] leading-none text-ink-soft underline">
      {label}
    </button>
  );
}
