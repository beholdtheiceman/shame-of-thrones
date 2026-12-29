import { useSyncExternalStore } from "react";

/** Where the player is. Shared by the marker, the find-me button and the first
 * view, so one permission and one location watch serve them all. It stays on
 * this device. */
export interface Here {
  lat: number;
  lng: number;
  /** Meters. */
  accuracy: number;
  /** When this fix arrived. */
  at: number;
}
export type LocateProblem = "off" | "blocked" | "failed";

let here: Here | null = null;
let watch: number | null = null;
const listeners = new Set<() => void>();

function set(next: Here | null) {
  here = next;
  for (const listener of listeners) listener();
}
const toHere = ({ coords }: GeolocationPosition): Here => ({
  lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy, at: Date.now(),
});

export function useHere(): Here | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => here,
    () => null
  );
}

/** Keep the marker moving. Only call once permission is known to be given. */
export function followHere(): void {
  if (watch !== null || !("geolocation" in navigator)) return;
  watch = navigator.geolocation.watchPosition(
    (pos) => set(toHere(pos)),
    (error) => {
      // Losing signal keeps the last spot; losing permission doesn't.
      if (error.code === error.PERMISSION_DENIED) stopFollowing();
    },
    { enableHighAccuracy: true, maximumAge: 10_000 }
  );
}

export function stopFollowing(): void {
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
  set(null);
}

const ask = (options: PositionOptions) =>
  new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, options)
  );

/** Find the player now, asking permission if needed. Rejects with a LocateProblem. */
export async function locate(): Promise<Here> {
  if (!("geolocation" in navigator)) throw "off" satisfies LocateProblem;
  // Already following the player closely enough: no need to ask again.
  if (watch !== null && here && here.accuracy <= 100 && Date.now() - here.at < 15_000) return here;
  let pos: GeolocationPosition;
  try {
    pos = await ask({ enableHighAccuracy: true, timeout: 8_000, maximumAge: 10_000 }).catch((e) => {
      if (e.code === e.PERMISSION_DENIED) throw e;
      // Indoors GPS can be slow. A rougher answer beats none.
      return ask({ enableHighAccuracy: false, timeout: 8_000, maximumAge: 60_000 });
    });
  } catch (e) {
    const denied = (e as GeolocationPositionError).code === 1;
    throw (denied ? "blocked" : "failed") satisfies LocateProblem;
  }
  const found = toHere(pos);
  set(found);
  followHere();
  return found;
}

/** Has the player already said yes? Never prompts. */
export async function allowedToLocate(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state === "granted";
  } catch {
    return false; // older Safari can't say
  }
}
