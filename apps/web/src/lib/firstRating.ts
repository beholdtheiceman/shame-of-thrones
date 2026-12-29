import type { Rating } from "@sot/core";

/** Opening day lasts until this many thrones have been rated. */
export const OPENING_DAY_THRONES = 10;

/** Greet people who haven't rated yet, while the Realm is still mostly bare. */
export function showOpeningDay(ratings: Pick<Rating, "throneId" | "authorName">[], viewerName: string | null): boolean {
  if (viewerName && ratings.some((r) => r.authorName === viewerName)) return false;
  return new Set(ratings.map((r) => r.throneId)).size < OPENING_DAY_THRONES;
}
