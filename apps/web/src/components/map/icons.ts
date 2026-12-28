/** DivIcons for thrones, castles and banners, each built once and reused. */

import L from "leaflet";
import type { HouseId } from "@sot/core";
import { BANNER_SPRITE, KEEP_SPRITE, SPRITE_SCALE, THRONE_SPRITE, type Sprite } from "./sprites";

export type ScoreBand = keyof typeof THRONE_SPRITE;

/** Smallest tap target, CSS px. */
const TAP = 44;

export const SELECTED_SIZE = { w: 66, h: 74 };

const cache = new Map<string, L.DivIcon>();

function cached(key: string, w: number, h: number, html: () => string): L.DivIcon {
  let icon = cache.get(key);
  if (!icon) {
    icon = L.divIcon({
      className: "sot-marker",
      iconSize: [w, h],
      iconAnchor: [w / 2, h / 2],
      html: html(),
    });
    cache.set(key, icon);
  }
  return icon;
}

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

const img = (s: Sprite, scale: number) =>
  `<img class="sot-sprite" src="${s.src}" alt="" draggable="false" style="width:${s.w * scale}px;height:${s.h * scale}px">`;

const spoken = (label: string) => `<span class="sot-sr">${escape(label)}</span>`;

/** A shape for each rating, since the sprites differ mostly in color. A star
 * for good, a square for okay; poor has its own broken sprite, unrated none. */
const BADGE: Partial<Record<ScoreBand, string>> = {
  high: "M3 1h1v2h2v1h-1v2h-1v-1h-1v1h-1v-2h-1v-1h2z",
  mid: "M2 2h3v3h-3z",
};

const badge = (band: ScoreBand, scale: number) =>
  BADGE[band]
    ? `<svg class="sot-badge sot-badge-${band}" viewBox="0 0 7 7" width="${7 * scale}" height="${7 * scale}" shape-rendering="crispEdges" aria-hidden="true"><path d="${BADGE[band]}"/></svg>`
    : "";

export function throneIcon(opts: {
  band: ScoreBand;
  rumored: boolean;
  selected: boolean;
  small: boolean;
  label: string;
}): L.DivIcon {
  const { band, rumored, selected, small, label } = opts;
  const scale = selected ? SPRITE_SCALE + 1 : small ? SPRITE_SCALE - 1 : SPRITE_SCALE;
  const { w, h } = selected ? SELECTED_SIZE : { w: TAP, h: TAP };
  const sprite = THRONE_SPRITE[band];
  const classes = ["sot-throne", selected && "sot-selected", rumored && "sot-rumored"]
    .filter(Boolean)
    .join(" ");
  return cached(
    `t|${band}|${rumored}|${selected}|${small}|${label}`,
    w,
    h,
    () =>
      `<span class="${classes}"><span class="sot-art" style="width:${sprite.w * scale}px;height:${sprite.h * scale}px">${img(sprite, scale)}${badge(band, small ? 1 : scale)}</span></span>${spoken(label)}`
  );
}

export function castleIcon(opts: {
  count: number;
  rated: boolean;
  small: boolean;
  label: string;
}): L.DivIcon {
  const { count, rated, small, label } = opts;
  const scale = small ? SPRITE_SCALE - 1 : SPRITE_SCALE;
  return cached(
    `k|${count}|${rated}|${small}|${label}`,
    TAP,
    TAP + 2,
    () =>
      `<span class="sot-castle">${img(rated ? KEEP_SPRITE.rated : KEEP_SPRITE.unrated, scale)}<span class="sot-count" aria-hidden="true">${count}</span></span>${spoken(label)}`
  );
}

function bannerSize(scale: number) {
  const { w, h } = BANNER_SPRITE.flush;
  return { w: Math.max(TAP, w * scale), h: Math.max(TAP, h * scale) };
}

export function bannerIcon(houseId: HouseId, scale: number, label: string): L.DivIcon {
  const { w, h } = bannerSize(scale);
  return cached(
    `b|${houseId}|${scale}|${label}`,
    w,
    h,
    () => `<span class="sot-banner">${img(BANNER_SPRITE[houseId], scale)}</span>${spoken(label)}`
  );
}
