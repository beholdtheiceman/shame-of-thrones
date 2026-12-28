import { describe, expect, it } from "vitest";
import { around, layoutNames, overlaps, shortStreet, type Candidate } from "./layout";

const view = { x0: 0, y0: 0, x1: 400, y1: 800 };
const name = (id: string, x: number, y: number, over: Partial<Candidate> = {}): Candidate => ({
  name: id,
  spots: [{ id, x, y }],
  w: 80,
  h: 14,
  gapX: 30,
  gapY: 40,
  nudges: [[0, 0], [0, -20], [0, 20], [0, -40], [0, 40]],
  repeat: Infinity,
  ...over,
});
const ids = (list: { id: string }[]) => list.map((p) => p.id);

describe("layoutNames", () => {
  it("leaves a name alone when nothing is in the way", () => {
    expect(layoutNames([name("a", 200, 200)], [], view)).toMatchObject([{ id: "a", x: 200, y: 200 }]);
  });

  it("nudges a name clear of a castle", () => {
    const castle = around(200, 200, 32, 40);
    const [a] = layoutNames([name("a", 200, 200)], [castle], view);
    expect(a.y).toBe(160);
    expect(overlaps(around(a.x, a.y, 80, 14), castle)).toBe(false);
  });

  it("hides a name that has nowhere to go", () => {
    expect(layoutNames([name("a", 200, 200)], [around(200, 200, 40, 200)], view)).toEqual([]);
  });

  it("lets the earlier name win", () => {
    expect(ids(layoutNames([name("a", 200, 200), name("b", 210, 205, { nudges: [[0, 0]] })], [], view))).toEqual(["a"]);
  });

  it("skips names outside the view", () => {
    const far = Array.from({ length: 300 }, (_, i) => name(`n${i}`, 5000 + i * 200, 100));
    expect(ids(layoutNames([...far, name("a", 200, 200)], [], view))).toEqual(["a"]);
  });

  it("repeats a street name only at its set distance", () => {
    const spots = Array.from({ length: 80 }, (_, i) => ({ id: `s${i}`, x: 200, y: i * 10, steep: true }));
    const placed = layoutNames([name("s", 0, 0, { spots, nudges: [[0, 0]], repeat: 340 })], [], view);
    expect(placed.map((p) => p.y)).toEqual([0, 340, 680]);
  });

  it("uses an upright box for steep text", () => {
    const beside = around(230, 200, 32, 40);
    const spots = [{ id: "s", x: 200, y: 200, steep: true }];
    expect(layoutNames([name("s", 0, 0, { spots, nudges: [[0, 0]] })], [beside], view)).toHaveLength(1);
    spots[0].steep = false;
    expect(layoutNames([name("s", 0, 0, { spots, nudges: [[0, 0]] })], [beside], view)).toHaveLength(0);
  });
});

describe("shortStreet", () => {
  it.each([
    ["South Wilmington Street", "S Wilmington St"],
    ["Capital Boulevard", "Capital Blvd"],
    ["East Street", "East St"],
    ["North Boulevard Avenue", "N Boulevard Ave"],
    ["Wake Forest Road North", "Wake Forest Rd N"],
    ["Broadway", "Broadway"],
    ["Martin Luther King Jr Boulevard", "Martin Luther King Jr Blvd"],
  ])("%s -> %s", (long, short) => expect(shortStreet(long)).toBe(short));
});
