import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { influenceEvents, ledgerEntries, photos, ratings, thrones, users } from "@/db/schema";
import { fiefIdForCoords } from "@sot/core";
import { fiefControl, throneScore } from "@sot/core";
import { toGameEvent, toGameRating } from "./mappers";

/** A lone player in a new town has nobody to confirm what they add, so after
 * this long an in-person rating is enough to stop calling it a rumor. */
const SETTLE_MS = 7 * 86_400_000;

export async function realmPayload(now = Date.now()) {
  const [throneRows, ratingRows, eventRows, ledgerRows, photoCounts, closedRows] = await Promise.all([
    db.select().from(thrones).where(isNull(thrones.hiddenAt)),
    db
      .select({ rating: ratings, displayName: users.displayName, houseId: users.houseId, equipped: users.equipped })
      .from(ratings)
      .innerJoin(users, eq(ratings.userId, users.id))
      .where(isNull(ratings.hiddenAt)),
    db.select().from(influenceEvents),
    db.select().from(ledgerEntries).orderBy(desc(ledgerEntries.createdAt)).limit(60),
    db.select({ throneId: photos.throneId, n: sql<number>`count(*)::int` })
      .from(photos).where(eq(photos.status, "approved")).groupBy(photos.throneId),
    db.select({ source: thrones.source, sourceId: thrones.sourceId, name: thrones.name, lat: thrones.lat, lng: thrones.lng })
      // Public listings only: a pin a moderator struck may be somebody's home.
      .from(thrones).where(and(isNotNull(thrones.hiddenAt), isNotNull(thrones.source))),
  ]);

  const visibleThroneIds = new Set(throneRows.map((t) => t.id));
  const gameRatings = ratingRows
    .filter((r) => visibleThroneIds.has(r.rating.throneId))
    .map((r) => toGameRating(r.rating, { displayName: r.displayName, houseId: r.houseId, equipped: r.equipped }));
  const gameEvents = eventRows.map(toGameEvent);
  const photoCountByThrone = new Map(photoCounts.map((p) => [p.throneId, p.n]));

  const throneDtos = throneRows.map((t) => {
    const { score, count } = throneScore(t.id, gameRatings, now);
    return {
      id: t.id,
      name: t.name,
      lat: t.lat,
      lng: t.lng,
      category: t.category,
      status: t.status,
      amenities: t.amenities,
      addedBy: t.addedBy,
      addedAt: t.addedAt.getTime(),
      lastConfirmedAt: t.lastConfirmedAt.getTime(),
      fiefId: fiefIdForCoords(t.lat, t.lng),
      score,
      ratingCount: count,
      photoCount: photoCountByThrone.get(t.id) ?? 0,
      listed: t.source !== null,
      placeId: t.source === "osm" ? t.sourceId : null,
      settled:
        t.status === "rumored" &&
        now - t.addedAt.getTime() >= SETTLE_MS &&
        gameRatings.some((r) => r.throneId === t.id && r.verified),
    };
  });

  const fiefIds = [...new Set(gameEvents.map((e) => e.fiefId))];
  const fiefs = fiefIds.map((id) => fiefControl(id, gameEvents, now));

  return {
    thrones: throneDtos,
    ratings: gameRatings,
    fiefs,
    closed: closedRows.map(({ source, sourceId, ...c }) => ({ ...c, placeId: source === "osm" ? sourceId : null })),
    ledger: ledgerRows.map((l) => ({ id: l.id, createdAt: l.createdAt.getTime(), text: l.text })),
  };
}

export type RealmPayload = Awaited<ReturnType<typeof realmPayload>>;
