"use client";

import { useState } from "react";
import Link from "next/link";
import { HOUSES } from "@sot/core";
import { useCopy } from "@/lib/copy";
import { forgetInvite, useInvite } from "@/lib/inviteLink";
import { useStore } from "@/lib/store";
import type { HouseId } from "@sot/core";
import { SignInGate } from "./SignInGate";

export function Onboarding() {
  const { state, setProfile } = useStore();
  const t = useCopy();
  const [name, setName] = useState("");
  const invited = useInvite();
  const [typedCode, setInviteCode] = useState<string | null>(null);
  const inviteCode = typedCode ?? invited ?? "";
  const [houseId, setHouseId] = useState<HouseId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = name.trim().length >= 2 && houseId !== null && (!state.inviteRequired || inviteCode.trim() !== "");

  async function handleSubmit() {
    if (!canSubmit || !houseId) return;
    setSubmitting(true);
    setError(null);
    try {
      await setProfile(name.trim(), houseId, inviteCode.trim() || undefined);
      forgetInvite();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("connectionError"));
    } finally {
      setSubmitting(false);
    }
  }

  if (state.authStatus === "anonymous") return <SignInGate />;
  if (state.authStatus !== "needs_profile") return null;

  return (
    <div className="stone-wall fixed inset-0 z-[1002] flex flex-col items-center overflow-y-auto px-4 py-8">
      <div className="flex items-center gap-4">
        <span className="torch" />
        <h1 className="font-display leading-[1.9] text-brass [text-shadow:3px_3px_0_var(--vellum-line)]">
          <span className="block text-[26px] tracking-wide">SHAME</span>
          <span className="block text-center text-[13px] text-ink-soft">of</span>
          <span className="block text-[26px] tracking-wide">THRONES</span>
        </h1>
        <span className="torch" />
      </div>
      <p className="mt-4 text-center font-mono text-[17px] text-ink-soft">
        A toilet fantasy RPG
      </p>

      <div className="pixel-panel mt-7 w-full max-w-md p-5">
        <p className="font-mono text-[15px] uppercase tracking-widest text-brass">
          ▸ Character Creation
        </p>
        <p className="mt-2 text-[15px] leading-snug text-ink-soft">
          Choose the name the Realm will know you by, then pledge to a House.
          You may switch Houses once per Season.
        </p>

        <label className="mt-5 block font-mono text-[13px] uppercase tracking-wide text-ink-faint">
          Your name
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="ser.yourname"
          maxLength={24}
          className="pixel-panel-flat mt-1.5 w-full px-3 py-2.5 font-mono text-[16px] text-ink outline-none placeholder:text-ink-faint"
        />
        <p className="mt-1.5 text-[14px] leading-snug text-ink-soft">
          Everyone can see this name next to your ratings, so don&rsquo;t use your real one.{" "}
          <Link href="/privacy" className="text-brass underline">
            Privacy
          </Link>
        </p>

        <p className="mt-5 font-mono text-[13px] uppercase tracking-wide text-ink-faint">
          Choose your House
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          {HOUSES.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => setHouseId(h.id)}
              className="pixel-chip p-3 text-left transition"
              style={{
                background: "var(--vellum)",
                outline: houseId === h.id ? "3px solid var(--brass)" : "none",
                outlineOffset: houseId === h.id ? "-3px" : undefined,
              }}
            >
              <span
                className="mb-2 block h-3 w-6"
                style={{
                  background: h.colorVar,
                  clipPath: "polygon(0 0,100% 0,100% 70%,50% 100%,0 70%)",
                }}
              />
              <span className="block font-display text-[9px] leading-relaxed text-ink">
                {h.name}
              </span>
              <span className="mt-1 block text-[13px] italic leading-tight text-ink-faint">
                &ldquo;{h.words}&rdquo;
              </span>
            </button>
          ))}
        </div>

        <label className="mt-5 block font-mono text-[13px] uppercase tracking-wide text-ink-faint">
          {state.inviteRequired ? "Invite code" : "Invite code (if you have one)"}
        </label>
        <input
          value={inviteCode}
          onChange={(e) => setInviteCode(e.target.value)}
          placeholder="SOT-XXXX-XXXX"
          maxLength={40}
          autoCapitalize="characters"
          className="pixel-panel-flat mt-1.5 w-full px-3 py-2.5 font-mono text-[16px] uppercase text-ink outline-none placeholder:text-ink-faint placeholder:normal-case"
        />

        <button
          type="button"
          disabled={!canSubmit || submitting}
          onClick={handleSubmit}
          className="pixel-btn mt-6 w-full py-3.5 text-center font-display text-[11px] tracking-wider"
        >
          ▸ Press Start
        </button>
        {error && (
          <p role="alert" className="mt-3 text-center font-mono text-[17px] text-crimson-strong">{error}</p>
        )}
      </div>
    </div>
  );
}
