"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, recordMetric } from "@/lib/api";
import { VERDICT_SCALE } from "@sot/core";
import { useCopy, usePlainSpeech } from "@/lib/copy";
import { haversineMeters } from "@sot/core";
import { RATING_TAGS } from "@sot/core";
import { useStore } from "@/lib/store";
import type { ThroneDTO } from "@/lib/api";
import { equippedFor, HOUSE_BY_ID } from "@sot/core";
import { INFLUENCE, proximityRadius } from "@sot/core";
import { firstBonusOpen } from "@/lib/firstRating";
import { SignInGate } from "./SignInGate";
import { BannerCrest } from "./BannerCrest";

type ProximityState = "checking" | "verified" | "hearsay" | "denied";

export function SittingFlow({
  throne,
  onCancel,
  onSubmitted,
}: {
  throne: ThroneDTO;
  onCancel: () => void;
  onSubmitted: () => void;
}) {
  const { state, submitRating } = useStore();
  const t = useCopy();
  const { plain } = usePlainSpeech();
  const myHouse = state.profile ? HOUSE_BY_ID[state.profile.houseId] : undefined;
  const myBanner = state.cosmetics ? equippedFor(state.cosmetics.equipped, "banner_style") : undefined;
  const [verdict, setVerdict] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [testimony, setTestimony] = useState("");
  const [blockedNote, setBlockedNote] = useState(false);
  const [proximity, setProximity] = useState<ProximityState>("checking");
  const [submitting, setSubmitting] = useState(false);
  const [influenceClaimed, setInfluenceClaimed] = useState(false);
  const [blessingApplied, setBlessingApplied] = useState(false);
  const [ratingQueued, setRatingQueued] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Time-to-rate starts when the Sitting flow opens (component mount).
  const flowStart = useRef(Date.now());

  const bonusOpen = firstBonusOpen(state.realm?.ratings ?? [], throne.id);

  const radius = proximityRadius(throne);

  const checkLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      window.setTimeout(() => setProximity("denied"), 0);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const meters = haversineMeters(
          { lat: throne.lat, lng: throne.lng },
          { lat: pos.coords.latitude, lng: pos.coords.longitude }
        );
        setProximity(meters <= radius ? "verified" : "hearsay");
      },
      () => setProximity("denied"),
      // 75 m is tight for Wi-Fi positioning alone, and the bonus depends on it.
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  }, [throne.lat, throne.lng, radius]);

  useEffect(() => {
    if (state.authStatus === "anonymous") return;
    checkLocation();
  }, [state.authStatus, checkLocation]);

  // If the permission prompt is ignored no answer ever comes. Stop waiting, but
  // a late answer still counts.
  useEffect(() => {
    if (proximity !== "checking") return;
    const giveUp = window.setTimeout(() => setProximity("denied"), 15_000);
    return () => window.clearTimeout(giveUp);
  }, [proximity]);

  function toggleTag(tag: string) {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  async function handleSubmit() {
    if (verdict === null) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await submitRating({
        throneId: throne.id,
        verdict,
        tags,
        testimony,
        verified: proximity === "verified",
      });
      void recordMetric("time_to_rate", { ms: Date.now() - flowStart.current });
      if (result.testimonyBlocked) setBlockedNote(true);
      if (result.queued) {
        setRatingQueued(true);
      } else {
        setInfluenceClaimed(true);
        setBlessingApplied(result.blessed);
      }
      window.setTimeout(onSubmitted, 700);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : e instanceof Error ? e.message : t("connectionError"));
      setSubmitting(false);
    }
  }

  if (state.authStatus === "anonymous") return <SignInGate />;

  return (
    <div className="p-5">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[15px] uppercase tracking-widest text-brass">
          ▸ The Sitting
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="pixel-chip bg-vellum px-2 py-1 font-mono text-[13px] text-ink-faint hover:text-ink"
        >
          Cancel
        </button>
      </div>
      <h2 className="mt-2 font-display text-[15px] leading-relaxed text-ink text-balance">
        {throne.name}
      </h2>
      <p className="mt-2 font-mono text-[14px] leading-snug text-ink-faint">
        {proximity === "checking" && "Confirming your location…"}
        {proximity === "verified" && (
          <span className="text-emerald">✓ Verified — you&rsquo;re here</span>
        )}
        {proximity === "hearsay" && (
          <span className="text-brass">
            Hearsay — you&rsquo;re too far for a Verified sitting (counts for less Influence)
          </span>
        )}
        {proximity === "denied" && (
          <span className="text-brass">
            Location unavailable — this will be logged as Hearsay
          </span>
        )}
      </p>
      {bonusOpen && proximity === "verified" && (
        <p className="mt-1 font-mono text-[16px] leading-snug text-ink">
          {t("bonusHere")}:{" "}
          <span className="text-brass-strong">+{INFLUENCE.firstOfNameBonus} {t("bonusInfluence")}</span>
        </p>
      )}
      {(proximity === "hearsay" || proximity === "denied") && (
        <>
          {bonusOpen && <p className="mt-1 font-mono text-[16px] leading-snug text-ink">{t("bonusAfar")}</p>}
          <button
            type="button"
            onClick={() => {
              setProximity("checking");
              checkLocation();
            }}
            className="min-h-11 font-mono text-[16px] text-ink-soft underline"
          >
            {t("checkAgain")}
          </button>
        </>
      )}

      <div className="mt-4 flex justify-between gap-1">
        {VERDICT_SCALE.map((v) => (
          <button
            key={v.value}
            type="button"
            onClick={() => setVerdict(v.value)}
            className="flex w-1/5 flex-col items-center gap-1.5"
          >
            <span
              className="pixel-chip flex h-10 w-10 items-center justify-center text-lg transition"
              style={{
                background: verdict === v.value ? "var(--brass)" : "var(--vellum)",
              }}
            >
              <span aria-hidden="true">{v.glyph}</span>
            </span>
            <span
              className={`text-center font-mono text-[10.5px] leading-tight ${
                verdict === v.value ? "text-brass" : "text-ink-faint"
              }`}
            >
              {plain ? v.plainLabel : v.label}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {RATING_TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => toggleTag(tag)}
            className="pixel-chip px-2.5 py-1 font-mono text-[13px] transition"
            style={{
              background: tags.includes(tag) ? "var(--brass)" : "var(--vellum)",
              color: tags.includes(tag) ? "var(--on-brass)" : "var(--ink-soft)",
            }}
          >
            {tag}
          </button>
        ))}
      </div>

      <label className="mt-4 block font-mono text-[13px] uppercase tracking-wide text-ink-faint">
        Scroll of Testimony (optional)
      </label>
      <textarea
        value={testimony}
        onChange={(e) => setTestimony(e.target.value)}
        maxLength={280}
        rows={3}
        placeholder="Speak, traveler. What horrors or wonders did you find?"
        className="pixel-panel-flat mt-1.5 w-full resize-none px-3 py-2.5 font-mono text-[14px] text-ink outline-none placeholder:text-ink-faint"
      />
      <p className="mt-1 text-right font-mono text-[11px] text-ink-faint">{testimony.length}/280</p>

      {error && <p className="mt-4 font-mono text-[14px] text-crimson">{error}</p>}
      {influenceClaimed && (
        <>
          {myHouse && (
            <div className="mt-4 flex justify-center">
              <BannerCrest colorVar={myHouse.colorVar} style={myBanner} className="h-10 w-16 animate-bounce" />
            </div>
          )}
          <p className="pixel-chip mt-4 animate-bounce bg-brass px-3 py-2 text-center font-mono text-[14px] text-on-brass">
            Influence claimed!
          </p>
          {blessingApplied && (
            <p className="font-mono text-[12px] text-brass">{t("underdogApplied")}</p>
          )}
        </>
      )}
      {ratingQueued && (
        <p className="pixel-chip mt-4 bg-vellum px-3 py-2 text-center font-mono text-[14px] text-ink-soft">
          {t("ratingQueued")}
        </p>
      )}
      {blockedNote && (
        <p className="mt-2 font-mono text-[13px] text-crimson">
          The Maester declines to record those words. Your verdict stands.
        </p>
      )}

      <button
        type="button"
        disabled={verdict === null || submitting || proximity === "checking"}
        onClick={handleSubmit}
        className="pixel-btn mt-4 w-full py-3 text-center font-display text-[11px] tracking-wider"
      >
        Strike Your Banner
      </button>
    </div>
  );
}
