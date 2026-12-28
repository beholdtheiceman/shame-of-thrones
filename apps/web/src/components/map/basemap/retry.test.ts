import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RetryRounds, retryDelay } from "./retry";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** Lets `ms` pass with every request failing, and notes when each round ran. */
function outage(trouble: "network" | "server", painted: boolean, ms: number) {
  const start = Date.now();
  const runs: { at: number; probe: boolean }[] = [];
  const rounds: RetryRounds = new RetryRounds((probe) => {
    runs.push({ at: Date.now() - start, probe });
    rounds.failed(trouble, painted);
  });
  rounds.failed(trouble, painted);
  vi.advanceTimersByTime(ms);
  return { rounds, runs };
}

describe("RetryRounds", () => {
  it("keeps trying every few seconds through a long loss of signal", () => {
    const { runs } = outage("network", true, 10 * 60_000);
    const gaps = runs.slice(1).map((r, i) => r.at - runs[i].at);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(5_000);
    expect(runs.at(-1)!.at).toBeGreaterThan(10 * 60_000 - 5_001);
  });

  it("asks for everything at first, then for one tile at a time", () => {
    const { runs } = outage("network", true, 30_000);
    expect(runs.slice(0, 4).map((r) => r.probe)).toEqual([false, false, true, true]);
  });

  it("goes easy on a service that answers with errors", () => {
    const { runs } = outage("server", false, 10 * 60_000);
    expect(runs.length).toBeLessThanOrEqual(14);
  });

  it("fetches the rest as soon as a probe gets through, then starts afresh", () => {
    const run = vi.fn();
    const rounds = new RetryRounds(run);
    for (const wait of [1_000, 2_000, 4_000]) {
      rounds.failed("network", true);
      vi.advanceTimersByTime(wait);
    }
    expect(run).toHaveBeenLastCalledWith(true);
    rounds.succeeded();
    expect(run).toHaveBeenCalledTimes(4);
    expect(run).toHaveBeenLastCalledWith(false);
    rounds.succeeded();
    expect(run).toHaveBeenCalledTimes(4);
    rounds.failed("network", true);
    vi.advanceTimersByTime(retryDelay(0, "network", true));
    expect(run).toHaveBeenCalledTimes(5);
  });

  it("shares one round between tiles that fail together", () => {
    const run = vi.fn();
    const rounds = new RetryRounds(run);
    for (let i = 0; i < 12; i++) rounds.failed("network", true);
    vi.advanceTimersByTime(1_000);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("retries at once on a nudge, but not on every one, and never without cause", () => {
    const run = vi.fn();
    const rounds = new RetryRounds(run);
    rounds.nudge();
    expect(run).not.toHaveBeenCalled();
    rounds.failed("server", true);
    rounds.nudge();
    expect(run).toHaveBeenCalledTimes(1);
    rounds.failed("server", true);
    rounds.nudge();
    expect(run).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5_000);
    rounds.nudge();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("sleeps while the page is hidden and catches up on return", () => {
    let awake = false;
    const run = vi.fn();
    const rounds = new RetryRounds(run, () => awake);
    rounds.failed("network", true);
    vi.advanceTimersByTime(60_000);
    expect(run).not.toHaveBeenCalled();
    awake = true;
    rounds.nudge();
    expect(run).toHaveBeenCalledWith(false);
  });

  it("does nothing after stop", () => {
    const run = vi.fn();
    const rounds = new RetryRounds(run);
    rounds.failed("network", true);
    rounds.stop();
    vi.advanceTimersByTime(60_000);
    expect(run).not.toHaveBeenCalled();
  });
});
