/** Spoken names for map markers. Plain words, so nothing rests on color. */

const RATING = {
  high: "rated well",
  mid: "rated okay",
  low: "rated poorly",
  unrated: "not rated yet",
} as const;

export function throneLabel(
  name: string,
  band: keyof typeof RATING,
  rumored: boolean,
  selected: boolean,
  plain = false
): string {
  return [
    name,
    RATING[band],
    rumored ? (plain ? "not yet confirmed" : "rumored, not yet confirmed") : null,
    selected ? "selected" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

export const castleLabel = (count: number, plain = false): string =>
  `${count} ${plain ? "restroom" : "throne"}${count === 1 ? "" : "s"}, zoom in`;

export const bannerLabel = (houseName: string, contested: boolean, plain = false): string =>
  `${houseName} ${plain ? "leads this area" : "holds this fief"}${contested ? ", contested" : ""}`;
