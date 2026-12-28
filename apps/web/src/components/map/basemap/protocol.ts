import type { Trouble } from "./retry";
import type { Place, Street } from "./scene";

/** Messages between GroundLayer (page) and ground.worker (background thread). */

export type ToWorker =
  | { type: "paint"; id: number; z: number; x: number; y: number }
  | { type: "cancel"; id: number };

export type FromWorker =
  | { type: "tile"; id: number; ok: true; pixels: ArrayBuffer }
  /** The data didn't arrive. `pixels` is a magnified stand-in, if one was at hand. */
  | { type: "tile"; id: number; ok: false; pixels: ArrayBuffer | null; trouble: Trouble }
  /** Names found in one data tile. Positions are in units of that tile. */
  | { type: "names"; z: number; x: number; y: number; places: Place[]; streets: Street[] };
