import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db/client";
import { influenceEvents, thrones } from "@/db/schema";
import { placeRef } from "@sot/core";
import { reportNoRestroom, throneIdFor } from "@/lib/server/places";
import { submitRating } from "@/lib/server/ratings";
import { realmPayload } from "@/lib/server/realm";
import { resetDb } from "./db";
import { makeThrone, makeUser } from "./fixtures";

vi.mock("@/lib/server/placeTiles", () => ({
  placesInTile: vi.fn(async () => [
    { id: "n7", name: "Sheetz", lat: 35.84, lng: -78.65, category: "gas_station", major: true },
  ]),
}));

const ref = placeRef(4612, 6442, "n7");
const DAY = 86_400_000;

describe("everyday places", () => {
  beforeEach(resetDb);

  it("becomes one throne on first use, with details from the map", async () => {
    const [a, b] = await Promise.all([throneIdFor(ref), throneIdFor(ref)]);
    expect(a).toBe(b);
    const rows = await db.select().from(thrones);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Sheetz", category: "gas_station", source: "osm", sourceId: "n7", status: "verified" });
    expect(await throneIdFor(a)).toBe(a);
    await expect(throneIdFor(placeRef(4612, 6442, "n8"))).rejects.toMatchObject({ status: 404 });
  });

  it("can be rated, with the first bonus, and shows up with its place id", async () => {
    const user = await makeUser();
    const id = await throneIdFor(ref);
    expect(await submitRating(user, { throneId: id, verdict: 4, tags: [], verified: true })).toMatchObject({ influence: 25 });
    expect((await realmPayload()).thrones).toMatchObject([{ id, placeId: "n7", listed: true, score: 4 }]);
  });

  it("leaves the map when a scout finds no restroom, and stays gone", async () => {
    const user = await makeUser();
    const id = await throneIdFor(ref);
    expect(await reportNoRestroom(user, id)).toEqual({ points: 3 });
    const realm = await realmPayload();
    expect(realm.thrones).toEqual([]);
    expect(realm.closed).toMatchObject([{ placeId: "n7", name: "Sheetz" }]);
    await expect(reportNoRestroom(user, await throneIdFor(ref))).rejects.toMatchObject({ status: 404 });
    expect(await db.select().from(influenceEvents)).toHaveLength(1);
  });

  it("can't remove what another player rated in person, or a player's own pin", async () => {
    const [alice, bob] = [await makeUser(), await makeUser()];
    const id = await throneIdFor(ref);
    await submitRating(alice, { throneId: id, verdict: 5, tags: [], verified: true });
    await expect(reportNoRestroom(bob, id)).rejects.toMatchObject({ status: 409 });
    const pin = await makeThrone(alice.id);
    await expect(reportNoRestroom(bob, pin.id)).rejects.toMatchObject({ status: 409 });
  });

  it("never lists a struck player pin among closed places", async () => {
    const user = await makeUser();
    await makeThrone(user.id, { hiddenAt: new Date() });
    expect((await realmPayload()).closed).toEqual([]);
  });

  it("settles a lone player's throne after a week and an in-person rating", async () => {
    const user = await makeUser();
    const old = await makeThrone(user.id, { status: "rumored", addedAt: new Date(Date.now() - 8 * DAY) });
    expect((await realmPayload()).thrones[0].settled).toBe(false);
    await submitRating(user, { throneId: old.id, verdict: 3, tags: [], verified: true });
    expect((await realmPayload()).thrones[0].settled).toBe(true);
  });
});
