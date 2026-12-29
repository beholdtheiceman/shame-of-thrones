import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { influenceEvents, ledgerEntries, ratings, thrones, users } from "@/db/schema";
import { fiefIdForCoords, INFLUENCE, parsePlaceRef, rampedPoints } from "@sot/core";
import { placesInTile } from "./placeTiles";
import { ThroneError } from "./thrones";

type UserRow = typeof users.$inferSelect;

const SYSTEM_SUBJECT = "source:system";

/** The account that owns everything imported from public maps. */
async function cartographerId(): Promise<string> {
  const find = () => db.select({ id: users.id }).from(users).where(eq(users.googleSubject, SYSTEM_SUBJECT));
  const [sys] = await find();
  if (sys) return sys.id;
  await db.insert(users)
    .values({ googleSubject: SYSTEM_SUBJECT, displayName: "Realm Cartographer", houseId: "flush" })
    .onConflictDoNothing();
  return (await find())[0].id;
}

/** A throne id for whatever the player tapped. An everyday place becomes a
 * throne the first time somebody acts on it; its details come from the map
 * data, never from the browser. */
export async function throneIdFor(ref: string): Promise<string> {
  const place = parsePlaceRef(ref);
  if (!place) return ref;
  const bySource = () =>
    db.select({ id: thrones.id }).from(thrones)
      .where(and(eq(thrones.source, "osm"), eq(thrones.sourceId, place.id)));
  const [existing] = await bySource();
  if (existing) return existing.id;

  let found;
  try {
    found = (await placesInTile(place.x, place.y)).find((p) => p.id === place.id);
  } catch {
    throw new ThroneError("the map is slow to answer right now. Try again in a minute.", 503);
  }
  if (!found) throw new ThroneError("that place is no longer on the map", 404);
  await db.insert(thrones).values({
    name: found.name, lat: found.lat, lng: found.lng, category: found.category,
    status: "verified", publicAccessAttested: true,
    amenities: { accessible: false, babyChanging: false, genderNeutral: false, freeAccess: false, open24h: false },
    addedBy: await cartographerId(), source: "osm", sourceId: place.id,
  }).onConflictDoNothing({ target: [thrones.source, thrones.sourceId], where: sql`source is not null` });
  return (await bySource())[0].id;
}

/** Someone went and looked, and there is no public restroom. Takes it off the
 * map for everyone and pays the scout. Only for places from public lists that
 * nobody else has rated in person. */
export async function reportNoRestroom(user: UserRow, throneId: string, now = Date.now()) {
  return db.transaction(async (tx) => {
    const throne = await tx.query.thrones.findFirst({ where: eq(thrones.id, throneId) });
    if (!throne || throne.hiddenAt) throw new ThroneError("no such throne", 404);
    if (throne.source === null) throw new ThroneError("a player added this one. Use Report a problem instead.", 409);
    const [seen] = await tx.select({ id: ratings.id }).from(ratings)
      .where(and(eq(ratings.throneId, throneId), eq(ratings.verified, true), ne(ratings.userId, user.id))).limit(1);
    if (seen) throw new ThroneError("another player has rated it in person. Use Report a problem instead.", 409);

    const updated = await tx.update(thrones)
      .set({ hiddenAt: new Date(now), hiddenBy: user.id })
      .where(and(eq(thrones.id, throneId), sql`${thrones.hiddenAt} is null`)).returning({ id: thrones.id });
    if (updated.length === 0) throw new ThroneError("no such throne", 404);

    const points = rampedPoints(INFLUENCE.confirmAction, now - user.joinedAt.getTime());
    await tx.insert(influenceEvents).values({
      fiefId: fiefIdForCoords(throne.lat, throne.lng), houseId: user.houseId, userId: user.id,
      points, reason: "confirmation", throneId, createdAt: new Date(now),
    });
    await tx.insert(ledgerEntries).values({
      text: `🧭 **${user.displayName}** scouted **${throne.name}** and found no throne there (+${points} Influence).`,
      createdAt: new Date(now),
    });
    return { points };
  });
}
