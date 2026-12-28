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
  selected: boolean
): string {
  return [
    name,
    RATING[band],
    rumored ? "rumored, not yet confirmed" : null,
    selected ? "selected" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

export const castleLabel = (count: number): string =>
  `${count} ${count === 1 ? "throne" : "thrones"}, zoom in`;

export const bannerLabel = (houseName: string, contested: boolean): string =>
  `${houseName} holds this fief${contested ? ", contested" : ""}`;
