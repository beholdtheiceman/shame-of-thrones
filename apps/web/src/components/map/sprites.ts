import type { HouseId } from "@sot/core";

/** Pixel art in /public/sprites. PNGs are pre-upscaled 6x with hard edges, so
 * always draw them at a whole multiple of `w`/`h` (their native art size) with
 * `image-rendering: pixelated`. On the map, 1 art pixel = SPRITE_SCALE CSS px. */
export const SPRITE_SCALE = 2;

export interface Sprite {
  src: string;
  w: number;
  h: number;
}

const sprite = (name: string, w: number, h: number): Sprite => ({
  src: `/sprites/${name}.png`,
  w,
  h,
});

/** Keyed by scoreBand() from @sot/core. */
export const THRONE_SPRITE: Record<"high" | "mid" | "low" | "unrated", Sprite> = {
  high: sprite("throne-high", 13, 17),
  mid: sprite("throne-mid", 13, 17),
  low: sprite("throne-low", 13, 17),
  unrated: sprite("throne-unrated", 13, 17),
};

/** Cluster marker: gold once any throne inside is rated, stone until then. */
export const KEEP_SPRITE = {
  rated: sprite("keep", 15, 12),
  unrated: sprite("keep-stone", 15, 12),
};

export const BANNER_SPRITE: Record<HouseId, Sprite> = {
  flush: sprite("banner-flush", 19, 30),
  bidet: sprite("banner-bidet", 19, 30),
  plunger: sprite("banner-plunger", 19, 30),
  porcelain: sprite("banner-porcelain", 19, 30),
};

export const SHIELD_SPRITE: Record<HouseId, Sprite> = {
  flush: sprite("shield-flush", 13, 14),
  bidet: sprite("shield-bidet", 13, 14),
  plunger: sprite("shield-plunger", 13, 14),
  porcelain: sprite("shield-porcelain", 13, 14),
};

export const YOU_SPRITE = sprite("you", 11, 13);
