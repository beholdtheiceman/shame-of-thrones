"use client";

import { useState } from "react";
import type { FeedbackKind } from "@/lib/server/feedback";

const KINDS: { id: FeedbackKind; label: string; ask: string }[] = [
  { id: "broken", label: "Something broke", ask: "What were you doing, and what happened?" },
  { id: "confusing", label: "I got confused", ask: "Where did you get stuck?" },
  { id: "idea", label: "I have an idea", ask: "What would make it better?" },
  { id: "love", label: "I liked something", ask: "What did you like?" },
];

/** Enough to reproduce a bug: phone, browser and screen size. */
function device(): string {
  return `${navigator.userAgent} · ${window.innerWidth}×${window.innerHeight}`.slice(0, 300);
}

export function FeedbackForm() {
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const ask = KINDS.find((k) => k.id === kind)?.ask;

  async function send() {
    setStatus("sending");
    setError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, text, device: device() }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "That didn't send. Try again.");
      setStatus("sent");
      setText("");
      setKind(null);
    } catch (e) {
      setStatus("idle");
      // fetch itself failing means there's no connection; keep what they wrote.
      setError(e instanceof TypeError ? "No connection. Your note is still here, so try again in a moment." : (e as Error).message);
    }
  }

  return (
    <div className="pixel-panel mt-4 p-4">
      {status === "sent" && (
        <p role="status" className="mb-4 font-mono text-[18px] leading-tight text-emerald">Sent. Thank you!</p>
      )}
      <fieldset>
        <legend className="text-[17px] text-ink">What kind of feedback?</legend>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={kind === k.id}
              onClick={() => {
                setKind(k.id);
                setStatus("idle");
              }}
              className={`pixel-chip min-h-12 px-2 font-mono text-[17px] leading-tight ${
                kind === k.id ? "bg-brass text-on-brass" : "bg-vellum text-ink"
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
      </fieldset>
      {kind && (
        <>
          <label htmlFor="feedback-text" className="mt-4 block text-[17px] text-ink">{ask}</label>
          <textarea
            id="feedback-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2000}
            rows={5}
            className="pixel-panel-flat mt-1.5 w-full px-3 py-2.5 text-[17px] leading-snug text-ink outline-none"
          />
          <p className="mt-1 text-[15px] leading-snug text-ink-soft">
            Only the people running the game see this. It includes your player name and what phone and browser you use.
          </p>
          <button
            type="button"
            disabled={!text.trim() || status === "sending"}
            onClick={() => void send()}
            className="pixel-btn mt-4 min-h-14 w-full px-3 py-3 font-display text-[12px] leading-relaxed"
          >
            Send
          </button>
        </>
      )}
      {error && <p role="alert" className="mt-3 font-mono text-[17px] leading-tight text-crimson-strong">{error}</p>}
    </div>
  );
}
