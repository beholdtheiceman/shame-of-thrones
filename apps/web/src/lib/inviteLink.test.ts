import { describe, expect, it } from "vitest";
import { inviteFromSearch, inviteUrl, isInAppBrowser } from "./inviteLink";

describe("invite links", () => {
  it("round-trips a code", () => {
    const url = new URL(inviteUrl("https://example.test", "SOT-7K2M-QW9P"));
    expect(inviteFromSearch(url.search)).toBe("SOT-7K2M-QW9P");
    expect(inviteFromSearch("")).toBeNull();
  });
});

describe("isInAppBrowser", () => {
  it("spots browsers Google won't sign in", () => {
    expect(isInAppBrowser("Mozilla/5.0 (iPhone) AppleWebKit Mobile/15E148 Instagram 300.0")).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) Chrome/140 Mobile")).toBe(true);
  });
  it("leaves real browsers alone", () => {
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 10; K) Chrome/140.0 Mobile Safari/537.36")).toBe(false);
    expect(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0) Version/26.0 Mobile/15E148 Safari/604.1")).toBe(false);
  });
});
