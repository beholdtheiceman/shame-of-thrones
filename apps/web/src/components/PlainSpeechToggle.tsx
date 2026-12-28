"use client";

import { usePlainSpeech } from "@/lib/copy";

export function PlainSpeechToggle() {
  const { plain, toggle } = usePlainSpeech();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={plain}
      aria-label="Plain speech mode"
      title={plain ? "Plain speech: on" : "Plain speech: off"}
      className="pixel-chip flex h-11 w-11 items-center justify-center bg-vellum font-mono text-[19px] text-ink-soft"
    >
      Aa
    </button>
  );
}
