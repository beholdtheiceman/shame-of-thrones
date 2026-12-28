import { describe, expect, it } from "vitest";
import {
  UNCLUSTER_ZOOM,
  layoutThrones,
  project,
  revealSelected,
  splitZoom,
  unproject,
  type MarkerGroup,
  type Placed,
} from "./cluster";

/** A deterministic scatter over downtown Raleigh. */
const scatter = (n: number): Placed[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `t${String(i).padStart(4, "0")}`,
    lat: 35.77 + (((i * 7919) % 1000) / 1000) * 0.03,
    lng: -78.66 + (((i * 104729) % 997) / 997) * 0.04,
  }));

const ids = (groups: MarkerGroup<Placed>[]) =>
  groups.map((g) => g.members.map((m) => m.id).join("+")).sort();

const minGap = (groups: MarkerGroup<Placed>[]) => {
  let best = Infinity;
  groups.forEach((a, i) =>
    groups.slice(i + 1).forEach((b) => {
      best = Math.min(best, Math.hypot(a.x - b.x, a.y - b.y));
    })
  );
  return best;
};

describe("project", () => {
  it("round-trips", () => {
    const [lat, lng] = unproject(project(35.785, -78.64, 14), 14);
    expect(lat).toBeCloseTo(35.785, 8);
    expect(lng).toBeCloseTo(-78.64, 8);
  });
});

describe("layoutThrones", () => {
  it("keeps every throne exactly once and leaves no two markers overlapping", () => {
    for (const zoom of [11, 14, 17]) {
      const groups = layoutThrones(scatter(500), zoom);
      expect(groups.flatMap((g) => g.members)).toHaveLength(500);
      groups.forEach((a, i) =>
        groups.slice(i + 1).forEach((b) => {
          expect(Math.abs(a.x - b.x) >= 40 || Math.abs(a.y - b.y) >= 44).toBe(true);
        })
      );
    }
  });

  it("does not depend on the order of the data", () => {
    const thrones = scatter(100);
    expect(ids(layoutThrones([...thrones].reverse(), 14))).toEqual(
      ids(layoutThrones(thrones, 14))
    );
  });

  it("is computed once per data set and zoom", () => {
    const thrones = scatter(20);
    expect(layoutThrones(thrones, 14)).toBe(layoutThrones(thrones, 14));
  });

  it("has no castles from the uncluster zoom up", () => {
    const groups = layoutThrones(scatter(200), UNCLUSTER_ZOOM);
    expect(groups).toHaveLength(200);
  });

  it("fans out thrones on the same spot so each can be tapped", () => {
    const stack = Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, lat: 35.78, lng: -78.64 }));
    const neighbour = { id: "n", lat: 35.78, lng: -78.63988 };
    const groups = layoutThrones([...stack, neighbour], UNCLUSTER_ZOOM);
    expect(groups).toHaveLength(6);
    expect(minGap(groups)).toBeGreaterThanOrEqual(29);
  });
});

describe("revealSelected", () => {
  const pair: Placed[] = [
    { id: "a", lat: 35.78, lng: -78.64 },
    { id: "b", lat: 35.78, lng: -78.64 },
    { id: "c", lat: 35.78, lng: -78.64 },
  ];

  it("takes the selected throne out of its castle and keeps the castle clear of it", () => {
    const groups = revealSelected(layoutThrones(pair, 14), "b", 14);
    expect(ids(groups)).toEqual(["a+c", "b"]);
    const [castle, lone] = [groups[0], groups[1]];
    expect(Math.abs(castle.x - lone.x) >= 54 || Math.abs(castle.y - lone.y) >= 60).toBe(true);
  });

  it("changes nothing when the selection is not inside a castle", () => {
    const layout = layoutThrones(pair, 14);
    expect(revealSelected(layout, null, 14)).toBe(layout);
  });
});

describe("splitZoom", () => {
  it("returns a zoom at which the castle really does split", () => {
    const thrones = scatter(100);
    const castle = layoutThrones(thrones, 12).find((g) => g.members.length > 3)!;
    const z = splitZoom(castle.members, 12);
    expect(z).toBeGreaterThan(12);
    expect(layoutThrones(castle.members, z).length).toBeGreaterThan(1);
  });

  it("falls back to the uncluster zoom for stacked thrones", () => {
    const stack = [
      { id: "a", lat: 35.78, lng: -78.64 },
      { id: "b", lat: 35.78, lng: -78.64 },
    ];
    expect(splitZoom(stack, 14)).toBe(UNCLUSTER_ZOOM);
  });
});
