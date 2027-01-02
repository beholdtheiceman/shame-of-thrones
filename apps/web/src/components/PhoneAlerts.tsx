"use client";

import { useEffect, useState } from "react";

type Step = "checking" | "unsupported" | "off" | "on" | "busy";

/** Moderators only: get a phone notification when a photo or feedback comes in. */
export function PhoneAlerts() {
  const [step, setStep] = useState<Step>("checking");
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async (): Promise<Step> => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
      const registration = await navigator.serviceWorker.getRegistration();
      return (await registration?.pushManager.getSubscription()) ? "on" : "off";
    })()
      .catch((): Step => "off")
      .then((found) => {
        if (live) setStep(found);
      });
    return () => {
      live = false;
    };
  }, []);

  async function turnOn() {
    setStep("busy");
    setNote(null);
    try {
      if ((await Notification.requestPermission()) !== "granted") {
        setStep("off");
        setNote("Notifications are blocked for this site. Allow them in your browser's settings, then try again.");
        return;
      }
      const { publicKey } = await (await fetch("/api/push/web")).json();
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true, applicationServerKey: publicKey,
      });
      const res = await fetch("/api/push/web", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!res.ok) {
        // Otherwise this phone would look "on" next time while nothing was saved.
        await subscription.unsubscribe();
        throw new Error(`request failed (${res.status})`);
      }
      setStep("on");
      setNote((await res.json()).sent > 0 ? "A test notification is on its way." : "Saved, but the test notification didn't go out.");
    } catch {
      setStep("off");
      setNote("Couldn't turn on alerts. Try again.");
    }
  }

  async function turnOff() {
    setStep("busy");
    setNote(null);
    try {
      const subscription = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/push/web", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setStep("off");
    } catch {
      setStep("on");
      setNote("Couldn't turn off alerts. Try again.");
    }
  }

  return (
    <div className="pixel-panel mt-4 p-4">
      <p className="font-mono text-[18px] leading-tight text-ink">Alerts on this phone</p>
      <p className="mt-1.5 text-[16px] leading-snug text-ink-soft">
        {step === "unsupported"
          ? "This browser can't show alerts. On an iPhone, add the site to your home screen first."
          : "Get a notification when someone sends a photo or feedback."}
      </p>
      {step !== "unsupported" && (
        <button
          type="button"
          disabled={step === "checking" || step === "busy"}
          onClick={() => void (step === "on" ? turnOff() : turnOn())}
          className={`pixel-chip mt-3 min-h-12 w-full px-3 font-mono text-[18px] ${step === "on" ? "bg-vellum text-ink" : "bg-brass text-on-brass"}`}
        >
          {step === "on" ? "Turn off alerts" : "Turn on alerts"}
        </button>
      )}
      {note && <p role="status" className="mt-2 font-mono text-[17px] leading-tight text-brass-strong">{note}</p>}
    </div>
  );
}
