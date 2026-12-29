"use client";

import { useState } from "react";
import { haversineMeters, proximityRadius } from "@sot/core";
import type { ThroneDTO } from "@/lib/api";
import { useCopy } from "@/lib/copy";
import { locate } from "@/lib/here";
import { useStore } from "@/lib/store";

/** For listed places that turn out to have no public restroom. */
export function NoRestroom({ throne, onGone }: { throne: ThroneDTO; onGone: () => void }) {
  const { reportNoRestroom } = useStore();
  const t = useCopy();
  const [step, setStep] = useState<"idle" | "checking" | "sure" | "sending">("idle");
  const [note, setNote] = useState<string | null>(null);

  async function check() {
    setStep("checking");
    setNote(null);
    try {
      const here = await locate();
      const there = haversineMeters(here, throne) <= proximityRadius(throne);
      setStep(there ? "sure" : "idle");
      if (!there) setNote(t("noneFar"));
    } catch (e) {
      setStep("idle");
      setNote(t(e === "blocked" || e === "off" ? "locateBlocked" : "locateFailed"));
    }
  }

  async function send() {
    setStep("sending");
    try {
      await reportNoRestroom(throne.id);
      onGone();
    } catch (e) {
      setStep("idle");
      setNote(e instanceof Error ? e.message : t("connectionError"));
    }
  }

  return (
    <div>
      {step === "sure" || step === "sending" ? (
        <div className="border-2 border-vellum-line bg-vellum p-3">
          <p className="font-mono text-[18px] leading-tight text-ink">{t("noneSure")}</p>
          <div className="mt-3 flex gap-2.5">
            <button type="button" disabled={step === "sending"} onClick={() => void send()} className="pixel-chip min-h-11 flex-1 bg-brass px-2 font-mono text-[18px] text-on-brass">
              {t("noneYes")}
            </button>
            <button type="button" onClick={() => setStep("idle")} className="pixel-chip min-h-11 flex-1 bg-vellum-raised px-2 font-mono text-[18px] text-ink">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={step === "checking"} onClick={() => void check()} className="pixel-tool min-h-11 w-full px-3 py-2 font-mono text-[18px] leading-tight text-ink">
          {t("noneHere")}
        </button>
      )}
      {note && <p role="status" className="mt-2 font-mono text-[17px] leading-tight text-brass-strong">{note}</p>}
    </div>
  );
}
