"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useCopy } from "@/lib/copy";
import { isInAppBrowser, useInvite } from "@/lib/inviteLink";

const subscribe = () => () => {};

/** Shown when authStatus === "anonymous" and the visitor taps Sign in or tries
 * to act. Google returns them to the page they left. */
export function SignInGate() {
  const t = useCopy();
  const invite = useInvite();
  const inApp = useSyncExternalStore(subscribe, () => isInAppBrowser(navigator.userAgent), () => false);
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="p-5 text-center">
      {invite ? (
        <>
          <h2 className="text-[20px] font-semibold leading-tight text-brass-strong">{t("invitedTitle")}</h2>
          <p className="mt-2 text-[17px] leading-snug text-ink">{t("invitedBody")}</p>
        </>
      ) : (
        <p className="text-[17px] leading-snug text-ink">{t("signInPrompt")}</p>
      )}
      {inApp && (
        <p role="alert" className="mt-3 border-2 border-vellum-line bg-vellum p-3 text-[17px] leading-snug text-brass-strong">
          {t("openInBrowser")}
        </p>
      )}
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
