import { INFLUENCE, rampedPoints, type Rating } from "@sot/core";

/** What the first rating at a throne really adds for this player. New accounts
 * earn half for their first week, so quoting the full bonus would overpromise.
 * Signed out counts as new. A trailing House can earn a little more. */
export function firstRatingBonus(joinedAt: number | null | undefined, now: number): number {
  return rampedPoints(INFLUENCE.firstOfNameBonus, joinedAt && now > 0 ? now - joinedAt : 0);
}

/** Opening day lasts until this many thrones have been rated. */
export const OPENING_DAY_THRONES = 10;

/** Greet people who haven't rated yet, while the Realm is still mostly bare. */
export function showOpeningDay(ratings: Pick<Rating, "throneId" | "authorName">[], viewerName: string | null): boolean {
  if (viewerName && ratings.some((r) => r.authorName === viewerName)) return false;
  return new Set(ratings.map((r) => r.throneId)).size < OPENING_DAY_THRONES;
}
