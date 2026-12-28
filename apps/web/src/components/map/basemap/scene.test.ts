import { describe, expect, it } from "vitest";
import { readScene } from "./scene";

// Just enough of an encoder to build a tile by hand.
const varint = (n: number): number[] => (n < 128 ? [n] : [(n % 128) | 128, ...varint(Math.floor(n / 128))]);
const bytes = (field: number, body: number[]) => [(field << 3) | 2, ...varint(body.length), ...body];
const text = (field: number, s: string) => bytes(field, [...new TextEncoder().encode(s)]);
const zig = (n: number) => varint(n < 0 ? -n * 2 - 1 : n * 2);
const geometry = (points: number[][], close: boolean) => {
  const deltas = points.map(([x, y], i) => [x - (points[i - 1]?.[0] ?? 0), y - (points[i - 1]?.[1] ?? 0)]);
  const [first, ...rest] = deltas.map(([x, y]) => [...zig(x), ...zig(y)]);
  return [9, ...first, ...(rest.length ? [...varint((rest.length << 3) | 2), ...rest.flat()] : []), ...(close ? [15] : [])];
};
const layer = (name: string, features: { type: number; props: Record<string, string>; at: number[][] }[]) => {
  const words = [...new Set(features.flatMap((f) => Object.entries(f.props).flat()))];
  return bytes(3, [
    ...text(1, name),
    ...features.flatMap((f) =>
      bytes(2, [
        ...bytes(2, Object.entries(f.props).flat().flatMap((w) => varint(words.indexOf(w)))),
        0x18, f.type,
        ...bytes(4, geometry(f.at, f.type === 3)),
      ])
    ),
    ...words.flatMap((w) => text(3, w)),
    ...words.flatMap((w) => bytes(4, text(1, w))),
    0x28, ...varint(4096),
  ]);
};
const read = (...layers: number[][]) => readScene(new Uint8Array(layers.flat()).buffer);

describe("names in a tile", () => {
  it("names parks from poi and sizes them by the green around them", () => {
    const scene = read(
      layer("landcover", [
        { type: 3, props: { class: "grass", subclass: "park" }, at: [[1000, 1000], [2000, 1000], [2000, 2000], [1000, 2000]] },
      ]),
      layer("poi", [
        { type: 1, props: { class: "park", subclass: "park", name: "Dix Park" }, at: [[1500, 1500]] },
        { type: 1, props: { class: "park", subclass: "park", name: "Tiny Park" }, at: [[3000, 3000]] },
        { type: 1, props: { class: "cafe", subclass: "cafe", name: "Cafe" }, at: [[1500, 1500]] },
      ])
    );
    expect(scene.places.map((p) => [p.name, p.kind, p.size])).toEqual([
      ["Dix Park", "park", 1000],
      ["Tiny Park", "park", 0],
    ]);
  });

  it("merges a street's pieces, ranks it, and marks where it runs steeply", () => {
    const { streets } = read(
      layer("transportation_name", [
        { type: 2, props: { class: "primary", name: "Main Street" }, at: [[0, 100], [1024, 100]] },
        { type: 2, props: { class: "minor", name: "Main Street" }, at: [[1024, 100], [1024, 612]] },
        { type: 2, props: { class: "path", name: "Greenway" }, at: [[0, 0], [900, 0]] },
        { type: 2, props: { class: "motorway", ref: "40" }, at: [[0, 0], [900, 0]] },
      ])
    );
    expect(streets).toHaveLength(1);
    expect(streets[0]).toMatchObject({ name: "Main Street", weight: 0, length: 1024 });
    const steep = streets[0].spots.filter((_, i) => i % 3 === 2);
    expect(steep).toEqual([...Array(8).fill(0), ...Array(4).fill(1)]);
  });

  it("leaves the buffer around a tile to its neighbour", () => {
    const { streets } = read(
      layer("transportation_name", [
        { type: 2, props: { class: "minor", name: "Edge Street" }, at: [[-300, 50], [4400, 50]] },
      ])
    );
    const xs = streets[0].spots.filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(4096);
  });
});
