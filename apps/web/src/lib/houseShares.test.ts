import { describe, expect, it } from "vitest";
import type { FiefControl, HouseId } from "@sot/core";
import { houseShares } from "./houseShares";

function fief(influence: Partial<Record<HouseId, number>>): FiefControl {
  const shares = (["flush", "bidet", "plunger", "porcelain"] as HouseId[]).map((houseId) => ({
    houseId,
    influence: influence[houseId] ?? 0,
    share: 0,
  }));
  return { fiefId: "f", shares, leader: null, contested: false, totalInfluence: 0 };
}

describe("houseShares", () => {
  it("is all zeros on an unclaimed Realm", () => {
    expect(houseShares([]).map((r) => r.percent)).toEqual([0, 0, 0, 0]);
  });

  it("sums across fiefs and puts the leader first", () => {
    const rows = houseShares([fief({ flush: 10, plunger: 30 }), fief({ plunger: 30, bidet: 30 })]);
    expect(rows[0]).toEqual({ houseId: "plunger", percent: 60 });
    expect(rows[1]).toEqual({ houseId: "bidet", percent: 30 });
  });

  it("always adds up to 100", () => {
    const rows = houseShares([fief({ flush: 1, bidet: 1, plunger: 1 })]);
    expect(rows.reduce((a, r) => a + r.percent, 0)).toBe(100);
  });
});
