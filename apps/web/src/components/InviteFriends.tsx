"use client";

import { useCallback, useEffect, useState } from "react";
import { inviteUrl } from "@/lib/inviteLink";

interface Invite {
  code: string;
  redeemed: boolean;
  redeemedByName: string | null;
}
interface Sent {
  code: string;
  to: string;
  at: number;
}

/** Who each code went to is only a note to self, so it stays on this device. */
const SENT_KEY = "sot-invites-sent";

function readSent(): Sent[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SENT_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function message(code: string): string {
  return (
    "I'm making a game where you rate Raleigh's public restrooms and fight for territory. Want to try it? " +
    `Open this on your phone and sign in with Google. The link works for one person: ${inviteUrl(window.location.origin, code)}`
  );
}

export function InviteFriends() {
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [sent, setSent] = useState<Sent[]>([]);
  const [to, setTo] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/invites");
    if (!res.ok) throw new Error(`request failed (${res.status})`);
    setInvites((await res.json()).invites);
    setSent(readSent());
  }, []);

  useEffect(() => {
    load().catch(() => setNote("Couldn't load your invites. Check your connection and reload the page."));
  }, [load]);

  async function nextCode(): Promise<string> {
    const used = new Set(sent.map((s) => s.code));
    const free = (invites ?? []).filter((i) => !i.redeemed && !used.has(i.code));
    // Any free code, not the first one: another device doesn't know which codes
    // this one has already handed out.
    if (free.length > 0) return free[Math.floor(Math.random() * free.length)].code;
    const res = await fetch("/api/invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cohort: "raleigh", count: 25 }),
    });
    if (!res.ok) throw new Error("no codes");
    const { codes } = (await res.json()) as { codes: string[] };
    setInvites((all) => [...codes.map((code) => ({ code, redeemed: false, redeemedByName: null })), ...(all ?? [])]);
    return codes[0];
  }

  async function send(how: "share" | "copy") {
    setBusy(true);
    setNote(null);
    try {
      const code = await nextCode();
      if (how === "share") await navigator.share({ text: message(code) });
      else await navigator.clipboard.writeText(message(code));
      const next = [{ code, to: to.trim(), at: Date.now() }, ...sent];
      setSent(next);
      setTo("");
      setNote(how === "copy" ? "Copied. Paste it into a text or an email." : null);
      try {
        window.localStorage.setItem(SENT_KEY, JSON.stringify(next));
      } catch {
        // the list below just won't survive a reload
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setNote("That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!invites) return <p className="mt-4 font-mono text-[17px] text-ink-soft">{note ?? "Loading your invites…"}</p>;

  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  const byCode = new Map(invites.map((i) => [i.code, i]));
  const sentCodes = new Set(sent.map((s) => s.code));
  const joinedElsewhere = invites.filter((i) => i.redeemed && !sentCodes.has(i.code));

  return (
    <>
      <div className="pixel-panel mt-4 p-4">
        <p className="text-[17px] leading-snug text-ink">
          Each invite is a link that lets one person in. Send a new one to each friend.
        </p>
        <label className="mt-4 block text-[16px] text-ink-soft" htmlFor="invite-to">
          Who is it for? Only you see this.
        </label>
        <input
          id="invite-to"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          maxLength={40}
          className="pixel-panel-flat mt-1.5 w-full px-3 py-2.5 font-mono text-[18px] text-ink outline-none"
        />
        {canShare && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void send("share")}
            className="pixel-btn mt-4 min-h-14 w-full px-3 py-3 font-display text-[12px] leading-relaxed"
          >
            Send an invite
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void send("copy")}
          className={
            canShare
              ? "pixel-tool mt-3 min-h-11 w-full px-3 py-2 font-mono text-[18px] text-ink"
              : "pixel-btn mt-4 min-h-14 w-full px-3 py-3 font-display text-[12px] leading-relaxed"
          }
        >
          Copy an invite
        </button>
        {note && <p role="status" className="mt-3 font-mono text-[17px] leading-tight text-brass-strong">{note}</p>}
      </div>

      {(sent.length > 0 || joinedElsewhere.length > 0) && (
        <section className="mt-6">
          <h2 className="font-mono text-[19px] text-ink">Sent</h2>
          <ul className="mt-2 space-y-2">
            {sent.map((s) => {
              const joined = byCode.get(s.code)?.redeemedByName;
              return <Row key={s.code} who={s.to || s.code} code={s.to ? s.code : null} joined={joined ?? null} />;
            })}
            {joinedElsewhere.map((i) => (
              <Row key={i.code} who={i.code} code={null} joined={i.redeemedByName ?? "someone"} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Row({ who, code, joined }: { who: string; code: string | null; joined: string | null }) {
  return (
    <li className="flex items-baseline justify-between gap-3 border-2 border-vellum-line bg-vellum-raised px-3 py-2.5 font-mono text-[17px] leading-tight text-ink">
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {who}
        {code && <span className="block text-[15px] text-ink-soft">{code}</span>}
      </span>
      <span className={`shrink-0 text-right ${joined ? "text-emerald" : "text-ink-soft"}`}>
        {joined ? `Joined as ${joined}` : "Not yet"}
      </span>
    </li>
  );
}
