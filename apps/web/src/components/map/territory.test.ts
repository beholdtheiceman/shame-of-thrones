import { describe, expect, it } from "vitest";
import { inradius, inset, placeBanner, uniqueEdges } from "./territory";
import { bannerLabel, castleLabel, throneLabel } from "./labels";

const hex = Array.from({ length: 6 }, (_, i) => ({
  x: 200 * Math.cos((Math.PI / 3) * i),
  y: 200 * Math.sin((Math.PI / 3) * i),
}));

describe("inset", () => {
  it("moves every edge inwards by the given distance", () => {
    expect(inradius(inset(hex, 10))).toBeCloseTo(inradius(hex) - 10, 6);
  });
});

describe("uniqueEdges", () => {
  it("lists a shared edge once", () => {
    const a: [number, number][] = [[0, 0], [0, 1], [1, 0]];
    const b: [number, number][] = [[1, 0], [0, 1], [1, 1]];
    expect(uniqueEdges([a, b])).toHaveLength(5);
  });
});

describe("placeBanner", () => {
  const size = { w: 46, h: 60 };

  it("uses the center when it is free", () => {
    const spot = placeBanner(hex, size, []);
    expect(spot.x).toBeCloseTo(0);
    expect(spot.y).toBeCloseTo(0);
  });

  it("moves off a marker without leaving the fief", () => {
    const spot = placeBanner(hex, size, [{ x: 0, y: 0, w: 40, h: 40 }]);
    expect(Math.abs(spot.x) >= 43 || Math.abs(spot.y) >= 50).toBe(true);
    expect(Math.hypot(spot.x, spot.y)).toBeLessThan(inradius(hex));
  });

  it("still answers when nowhere is free", () => {
    const spot = placeBanner(hex, size, [{ x: 0, y: 0, w: 1000, h: 1000 }]);
    expect(Math.hypot(spot.x, spot.y)).toBeLessThan(inradius(hex));
  });
});

describe("labels", () => {
  it("says everything in words", () => {
    expect(throneLabel("City of Raleigh Museum", "unrated", false, false)).toBe(
      "City of Raleigh Museum, not rated yet"
    );
    expect(throneLabel("Inn", "low", true, true)).toBe(
      "Inn, rated poorly, rumored, not yet confirmed, selected"
    );
    expect(castleLabel(20)).toBe("20 thrones, zoom in");
    expect(bannerLabel("House Flush", true)).toBe("House Flush holds this fief, contested");
  });
});
