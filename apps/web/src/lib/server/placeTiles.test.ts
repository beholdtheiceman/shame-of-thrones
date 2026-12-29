import { describe, expect, it } from "vitest";
import { readPlaces } from "./placeTiles";

/** Just enough protobuf writing to build a tile with a "poi" layer. */
const varint = (n: number): number[] => (n < 128 ? [n] : [(n % 128) | 128, ...varint(Math.floor(n / 128))]);
const field = (no: number, bytes: number[]) => [(no << 3) | 2, ...varint(bytes.length), ...bytes];
const text = (s: string) => [...new TextEncoder().encode(s)];
const zigzag = (n: number) => (n < 0 ? -2 * n - 1 : 2 * n);

function tile(pois: { id: number; subclass: string; name?: string; x: number; y: number }[]): ArrayBuffer {
  const keys = ["subclass", "name"];
  const values: string[] = [];
  const val = (s: string) => values.push(s) - 1;
  const features = pois.map((p) => {
    const tags = [0, val(p.subclass), ...(p.name ? [1, val(p.name)] : [])];
    return field(2, [
      (1 << 3) | 0, ...varint(p.id),
      ...field(2, tags.flatMap(varint)),
      (3 << 3) | 0, 1,
      ...field(4, [(1 << 3) | 1, ...varint(zigzag(p.x)), ...varint(zigzag(p.y))]),
    ]);
  });
  const layer = [
    ...field(1, text("poi")), ...features.flat(),
    ...keys.flatMap((k) => field(3, text(k))),
    ...values.flatMap((v) => field(4, field(1, text(v)))),
    (5 << 3) | 0, ...varint(4096),
  ];
  return new Uint8Array(field(3, layer)).buffer;
}

describe("readPlaces", () => {
  it("keeps everyday places, names nameless ones, and puts them where they are", () => {
    const got = readPlaces(
      tile([
        { id: 11, subclass: "supermarket", name: "Harris Teeter", x: 2048, y: 2048 },
        { id: 21, subclass: "toilets", x: 100, y: 100 },
        { id: 31, subclass: "cafe", x: 200, y: 200 },
        { id: 41, subclass: "school", name: "A School", x: 300, y: 300 },
      ]),
      4612, 6442
    );
    expect(got.map((p) => [p.id, p.name, p.category, p.major])).toEqual([
      ["n11", "Harris Teeter", "retail", true],
      ["n21", "Public restroom", "other", true],
    ]);
    expect(got[0].lat).toBeCloseTo(35.844, 1);
    expect(got[0].lng).toBeCloseTo(-78.651, 2);
  });
  it("drops overlap from the next square and doubles of the same shop", () => {
    const got = readPlaces(
      tile([
        { id: 1, subclass: "fuel", name: "Exxon", x: -20, y: 50 },
        { id: 2, subclass: "fuel", name: "Sheetz", x: 500, y: 500 },
        { id: 3, subclass: "convenience", name: "Sheetz", x: 510, y: 505 },
      ]),
      4612, 6442
    );
    expect(got.map((p) => p.id)).toEqual(["n2"]);
  });
});
