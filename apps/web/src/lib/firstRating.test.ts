import { describe, expect, it } from "vitest";
import { firstRatingBonus, OPENING_DAY_THRONES, showOpeningDay } from "./firstRating";

const DAY = 86_400_000;
const now = 1_800_000_000_000;
const rating = (throneId: string, authorName = "someone") => ({ throneId, authorName });

describe("firstRatingBonus", () => {
  it("quotes half for signed-out visitors and accounts under a week old", () => {
    expect(firstRatingBonus(null, now)).toBe(8);
    expect(firstRatingBonus(now - DAY, now)).toBe(8);
  });
  it("quotes the full bonus after the first week", () => {
    expect(firstRatingBonus(now - 30 * DAY, now)).toBe(15);
  });
});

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
