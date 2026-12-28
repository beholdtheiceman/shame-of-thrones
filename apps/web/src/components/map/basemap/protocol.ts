/** Messages between GroundLayer (page) and ground.worker (background thread). */

export type ToWorker =
  | { type: "paint"; id: number; z: number; x: number; y: number }
  | { type: "cancel"; id: number };

export interface PlacedName {
  name: string;
  kind: string;
  rank: number;
  lat: number;
  lng: number;
}

export type FromWorker =
  /** `ok: false` means the data didn't arrive and the pixels are a stand-in. */
  | { type: "tile"; id: number; pixels: ArrayBuffer; ok: boolean }
  | { type: "names"; names: PlacedName[] }
  /** The tile service itself can't be reached; nothing will ever be painted. */
  | { type: "dead" };
