import { useEffect, useState } from "react";
import { REALM_CENTER, REALM_ZOOM } from "@sot/core";
import { api } from "./api";
import { allowedToLocate, locate } from "./here";

export interface View {
  center: [number, number];
  zoom: number;
}

const KEY = "sot-view";
const HERE_ZOOM = 16;
const CITY_ZOOM = 14;
/** Don't hold a blank screen longer than this for a better answer. */
const PATIENCE_MS = 1_800;

/** Where the map is now. Survives tab switches in memory and visits in storage. */
let current: View | null = null;

export function rememberView(view: View): void {
  current = view;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(view));
  } catch {
    // the next visit starts from the city guess instead
  }
}

export function readView(raw: string | null): View | null {
  try {
    const v = JSON.parse(raw ?? "null");
    const ok =
      Array.isArray(v?.center) && Math.abs(v.center[0]) <= 85 && Math.abs(v.center[1]) <= 180 && v.zoom >= 3 && v.zoom <= 19;
    return ok ? { center: [v.center[0], v.center[1]], zoom: v.zoom } : null;
  } catch {
    return null;
  }
}

function savedView(): View | null {
  try {
    return readView(window.localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

async function bestStart(): Promise<View> {
  if (await allowedToLocate()) {
    try {
      const { lat, lng } = await locate();
      return { center: [lat, lng], zoom: HERE_ZOOM };
    } catch {
      // fall through to the next best guess
    }
  }
  const saved = savedView();
  if (saved) return saved;
  const { lat, lng } = await api.where();
  if (lat !== null && lng !== null) return { center: [lat, lng], zoom: CITY_ZOOM };
  return { center: REALM_CENTER, zoom: REALM_ZOOM };
}

/** Where the map should open: on the player if they already allow location,
 * else where they left it, else their city, guessed from their connection.
 * Null while deciding. `late` is an answer that came after we stopped waiting. */
export function useStartView(): { start: View | null; late: View | null } {
  const [start, setStart] = useState<View | null>(() => current);
  const [late, setLate] = useState<View | null>(null);
  useEffect(() => {
    if (current) return;
    let live = true;
    let settled = false;
    const give = (view: View) => {
      if (!live) return;
      if (settled) setLate(view);
      else setStart(view);
      settled = true;
    };
    const timer = window.setTimeout(
      () => give(savedView() ?? { center: REALM_CENTER, zoom: REALM_ZOOM }),
      PATIENCE_MS
    );
    bestStart()
      .catch(() => savedView())
      .then((view) => {
        window.clearTimeout(timer);
        if (view) give(view);
        else if (!settled) give({ center: REALM_CENTER, zoom: REALM_ZOOM });
      });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, []);
  return { start, late };
}
