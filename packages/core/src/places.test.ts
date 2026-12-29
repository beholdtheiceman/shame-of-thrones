import { describe, expect, it } from "vitest";
import { isKnownPlace, parsePlaceRef, placeKind, placeRef, proximityRadius, samePlaceName } from "./places";

describe("placeRef", () => {
  it("round-trips and rejects junk", () => {
    expect(parsePlaceRef(placeRef(4617, 6447, "n123451"))).toEqual({ x: 4617, y: 6447, id: "n123451" });
    for (const bad of ["place:1/2", "place:99999/1/n1", "place:1/1/../x", "3f7b8459-6f21-4f61-8211-8f41da8509fc"]) {
      expect(parsePlaceRef(bad)).toBeNull();
    }
  });
});

describe("placeKind", () => {
  it("knows everyday places and nothing private or sensitive", () => {
    expect(placeKind("fuel")).toEqual(["gas_station", true]);
    expect(placeKind("restaurant")).toEqual(["restaurant", false]);
    for (const no of ["school", "place_of_worship", "hospital", "hotel", "constructor"]) expect(placeKind(no)).toBeNull();
  });
});

describe("samePlaceName", () => {
  it("sees through punctuation, accents and extra words", () => {
    expect(samePlaceName("Bruegger's Bagels", "Brueggers Bagels")).toBe(true);
    expect(samePlaceName("Café de los Muertos", "Cafe De Los Muertos")).toBe(true);
    expect(samePlaceName("Trophy Brewing", "Trophy Brewing & Pizza")).toBe(true);
    expect(samePlaceName("The Third Place", "Third Place")).toBe(true);
    expect(samePlaceName("BP", "BP Pulse")).toBe(false);
    expect(samePlaceName("Subway", "Starbucks")).toBe(false);
  });
});

describe("isKnownPlace", () => {
  const known = [{ placeId: null, name: "Morning Times", lat: 35.778249, lng: -78.638862 }];
  it("matches the same business nearby, not its neighbor", () => {
    expect(isKnownPlace({ id: "n1", name: "The Morning Times", lat: 35.7785, lng: -78.6389 }, known)).toBe(true);
    expect(isKnownPlace({ id: "n2", name: "Raleigh Raw", lat: 35.77825, lng: -78.63886 }, known)).toBe(false);
    expect(isKnownPlace({ id: "n3", name: "Morning Times", lat: 35.79, lng: -78.6389 }, known)).toBe(false);
  });
  it("matches by id wherever it is, and unnamed restrooms by distance", () => {
    expect(isKnownPlace({ id: "n9", name: "X", lat: 0, lng: 0 }, [{ placeId: "n9", name: "Y", lat: 5, lng: 5 }])).toBe(true);
    const park = [{ name: "Pullen Park restroom", lat: 35.77932, lng: -78.66324 }];
    expect(isKnownPlace({ id: "n4", name: "Public restroom", lat: 35.77935, lng: -78.66326 }, park)).toBe(true);
  });
});

describe("proximityRadius", () => {
  it("is wider for big places from the map, never for a pin a player placed", () => {
    expect(proximityRadius({ category: "park", listed: true })).toBe(400);
    expect(proximityRadius({ category: "park" })).toBe(75);
    expect(proximityRadius({ category: "cafe", listed: true })).toBe(75);
  });
});
