import { describe, expect, it } from "vitest";
import { OPENING_DAY_THRONES, showOpeningDay } from "./firstRating";

const rating = (throneId: string, authorName = "someone") => ({ throneId, authorName });

describe("showOpeningDay", () => {
  it("shows on an empty Realm, signed in or not", () => {
    expect(showOpeningDay([], null)).toBe(true);
    expect(showOpeningDay([], "ser.larry")).toBe(true);
  });
  it("stops for a player once they have rated", () => {
    expect(showOpeningDay([rating("a", "ser.larry")], "ser.larry")).toBe(false);
    expect(showOpeningDay([rating("a", "ser.larry")], "ser.other")).toBe(true);
  });
  it("counts thrones, not ratings, and ends for everyone at the limit", () => {
    const same = Array.from({ length: 30 }, () => rating("a"));
    expect(showOpeningDay(same, null)).toBe(true);
    const many = Array.from({ length: OPENING_DAY_THRONES }, (_, i) => rating(`t${i}`));
    expect(showOpeningDay(many, null)).toBe(false);
  });
});
