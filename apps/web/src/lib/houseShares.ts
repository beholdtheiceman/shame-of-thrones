import { HOUSES, type FiefControl, type HouseId } from "@sot/core";

export interface HouseShare {
  houseId: HouseId;
  /** Whole percent of all Influence in the Realm. The four always add up to 100, or are all 0. */
  percent: number;
}

/** Realm-wide share per House, summed from the fiefs the map already loaded,
 * so the bar needs no request of its own. Highest first; ties keep House order. */
export function houseShares(fiefs: FiefControl[]): HouseShare[] {
  const totals = new Map<HouseId, number>(HOUSES.map((h) => [h.id, 0]));
  for (const fief of fiefs) {
    for (const s of fief.shares) totals.set(s.houseId, (totals.get(s.houseId) ?? 0) + s.influence);
  }
  const sum = [...totals.values()].reduce((a, b) => a + b, 0);
  if (sum <= 0) return HOUSES.map((h) => ({ houseId: h.id, percent: 0 }));

  // Largest remainder: plain rounding can add up to 99 or 101.
  const rows = HOUSES.map((h) => {
    const exact = ((totals.get(h.id) ?? 0) / sum) * 100;
    return { houseId: h.id, exact, percent: Math.floor(exact) };
  });
  let left = 100 - rows.reduce((a, r) => a + r.percent, 0);
  for (const r of [...rows].sort((a, b) => b.exact - b.percent - (a.exact - a.percent))) {
    if (left <= 0) break;
    r.percent += 1;
    left -= 1;
  }
  return rows.sort((a, b) => b.exact - a.exact).map(({ houseId, percent }) => ({ houseId, percent }));
}
