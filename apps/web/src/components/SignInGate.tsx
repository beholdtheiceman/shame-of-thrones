"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useCopy } from "@/lib/copy";

/** Shown when authStatus === "anonymous" and the visitor taps Sign in or tries
 * to act. Google returns them to the page they left. */
export function SignInGate() {
  const t = useCopy();
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="p-5 text-center">
      <p className="text-[17px] leading-snug text-ink">{t("signInPrompt")}</p>
      <button
        type="button"
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          signIn("google").catch(() => setLeaving(false));
        }}
        className="pixel-btn mt-4 w-full px-3 py-3.5 font-display text-[11px] leading-relaxed"
      >
        {leaving ? "Opening Google…" : "Sign in with Google"}
      </button>
      <Link href="/privacy" className="mt-4 inline-block font-mono text-[16px] text-brass underline">
        How we handle your information
      </Link>
    </div>
  );
}
