import { useSyncExternalStore } from "react";
import { normalizeInviteCode } from "@sot/core";

/** Invite links look like https://…/?invite=SOT-XXXX-XXXX. The code stays in the
 * address until the player has a profile, so opening the page in another
 * browser keeps it, and in storage so the trip through Google can't lose it. */
const KEY = "sot-invite";
const PARAM = "invite";

export function inviteUrl(origin: string, code: string): string {
  return `${origin}/?${PARAM}=${code}`;
}

export function inviteFromSearch(search: string): string | null {
  const raw = new URLSearchParams(search).get(PARAM);
  return raw ? normalizeInviteCode(raw).slice(0, 40) : null;
}

function readInvite(): string | null {
  const fromUrl = inviteFromSearch(window.location.search);
  if (fromUrl) return fromUrl;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

const subscribe = () => () => {};

export function useInvite(): string | null {
  return useSyncExternalStore(subscribe, readInvite, () => null);
}

export function rememberInvite(code: string): void {
  try {
    window.localStorage.setItem(KEY, code);
  } catch {
    // the address still carries it
  }
}

export function forgetInvite(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // nothing stored
  }
  const url = new URL(window.location.href);
  if (!url.searchParams.has(PARAM)) return;
  url.searchParams.delete(PARAM);
  window.history.replaceState(window.history.state, "", url);
}

/** Google refuses to sign people in inside the browsers built into other apps. */
export function isInAppBrowser(userAgent: string): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|Messenger|Snapchat|TikTok|musical_ly|LinkedInApp|; wv\)/i.test(userAgent);
}
