import { describe, expect, it } from "vitest";
import { readTile } from "./mvt";
import { PALETTE, TILE_ART, paintTile } from "./paint";
import type { Scene, Shape, WayKind } from "./scene";

const way = (kind: WayKind, part: number[]): Shape<WayKind> => {
  const xs = part.filter((_, i) => i % 2 === 0);
  const ys = part.filter((_, i) => i % 2 === 1);
  return {
    kind,
    parts: [part],
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    seed: 1,
    ramp: false,
  };
};
const scene = (over: Partial<Scene>): Scene => ({ areas: [], ways: [], buildings: [], places: [], streets: [], ...over });
const square = (x: number, y: number, size: number) => [x, y, x + size, y, x + size, y + size, x, y + size];

describe("readTile", () => {
  it("reads a hand-encoded line feature and skips layers nobody asked for", () => {
    const str = (s: string) => [s.length, ...new TextEncoder().encode(s)];
    const field = (n: number, body: number[]) => [(n << 3) | 2, body.length, ...body];
    // MoveTo(5,5) LineTo(+10,-2), tags class=primary
    const feature = [0x08, 7, ...field(2, [0, 0]), 0x18, 2, ...field(4, [9, 10, 10, 10, 20, 3])];
    const layer = (name: string) => [
      0x0a, ...str(name), ...field(2, feature), 0x1a, ...str("class"),
      ...field(4, [0x0a, ...str("primary")]), 0x28, 0x80, 0x10, // extent 2048
    ];
    const tile = new Uint8Array([...field(3, layer("roads")), ...field(3, layer("poi"))]);
    expect(readTile(tile.buffer, ["roads"])).toEqual({
      roads: [{ id: 7, type: 2, props: { class: "primary" }, parts: [[10, 10, 30, 6]] }],
    });
  });

  it("throws on a truncated tile instead of looping", () => {
    expect(() => readTile(new Uint8Array([0x1a, 50, 1, 2]).buffer, ["roads"])).toThrow();
  });
});

describe("paintTile", () => {
  const busy = scene({
    areas: [
      { ...way("minor", square(-64, 2000, 2200)), kind: "park" },
      { ...way("minor", square(2500, -64, 900)), kind: "wood" },
      { ...way("minor", square(3000, 3000, 1160)), kind: "water" },
    ],
    ways: [
      way("primary", [-64, 300, 4160, 1900]),
      way("secondary", [900, -64, 1400, 4160]),
      way("rail", [4160, 200, -64, 3900]),
      way("creek", [100, 4160, 4160, 900]),
      way("minor", [2000, 0, 2000, 4096]),
    ],
    buildings: Array.from({ length: 300 }, (_, i) => ({
      ...way("minor", square((i * 733) % 4000 - 40, (i * 397) % 4000 - 40, 90)),
      kind: "building" as const,
      seed: i,
    })),
  });

  it("uses only palette colors at every zoom", () => {
    for (let z = 11; z <= 18; z++) {
      const up = Math.max(0, z - 14);
      const colors = new Set(paintTile(busy, z, 4603 << up, 6447 << up, z - up));
      expect([...colors].filter((c) => !PALETTE.has(c))).toEqual([]);
    }
  });

  it("paints the same tile the same way twice", () => {
    expect(paintTile(busy, 14, 4603, 6447, 14)).toEqual(paintTile(busy, 14, 4603, 6447, 14));
  });

  it("carries a road across a tile edge without a step", () => {
    // One line through two neighbouring tiles, each clipped with a 64-unit buffer.
    const y = (x: number) => 1000 + x * 0.37;
    const left = paintTile(scene({ ways: [way("primary", [0, y(0), 4160, y(4160)])] }), 14, 10, 10, 14);
    const right = paintTile(scene({ ways: [way("primary", [-64, y(4032), 4096, y(8192)])] }), 14, 11, 10, 14);
    const empty = paintTile(null, 14, 0, 0, 14);
    const ground = new Set(empty);
    const rows = (tile: Uint32Array, x: number) =>
      Array.from({ length: TILE_ART }, (_, r) => r).filter((r) => !ground.has(tile[r * TILE_ART + x]));
    const a = rows(left, TILE_ART - 1);
    const b = rows(right, 0);
    expect(a.length).toBeGreaterThanOrEqual(4);
    expect(Math.abs(a[0] - b[0])).toBeLessThanOrEqual(1);
    expect(Math.abs(a.length - b.length)).toBeLessThanOrEqual(1);
  });
});
