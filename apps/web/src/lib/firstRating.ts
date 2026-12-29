import type { Rating } from "@sot/core";

/** The bonus for being first is still there to win until someone has rated the
 * throne while standing at it. Matches the check in lib/server/ratings.ts. */
export function firstBonusOpen(ratings: Pick<Rating, "throneId" | "verified">[], throneId: string): boolean {
  return !ratings.some((r) => r.throneId === throneId && r.verified);
}

/** Opening day lasts until this many thrones have been rated in person. */
export const OPENING_DAY_THRONES = 10;

/** Greet people who haven't rated yet, while the Realm is still mostly bare. */
export function showOpeningDay(ratings: Pick<Rating, "throneId" | "authorName" | "verified">[], viewerName: string | null): boolean {
  if (viewerName && ratings.some((r) => r.authorName === viewerName)) return false;
  return new Set(ratings.filter((r) => r.verified).map((r) => r.throneId)).size < OPENING_DAY_THRONES;
}
