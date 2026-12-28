/** When to ask again for tiles that failed. Knows nothing about maps. */

/** `network`: nothing answered, as on a weak signal. `server`: the service
 * answered with an error, so asking often would only add to its trouble. */
export type Trouble = "network" | "server";

const SERVER_DELAYS = [3_000, 10_000, 30_000, 60_000];
const NETWORK_DELAYS = [1_000, 2_000, 4_000];
/** With ground already on screen the service is known good and only the signal
 * is missing, so keep a close eye on it. */
const NETWORK_CAP_PAINTED = 5_000;
const NETWORK_CAP_BARE = 10_000;
/** After this many rounds, test the water with one tile instead of all. */
const FULL_ROUNDS = 2;
/** Closest that rounds started by the user (a pan, coming back) may follow another. */
const NUDGE_GAP = { network: 1_000, server: 5_000 };

export function retryDelay(round: number, trouble: Trouble, painted: boolean): number {
  if (trouble === "server") return SERVER_DELAYS[Math.min(round, SERVER_DELAYS.length - 1)];
  return NETWORK_DELAYS[round] ?? (painted ? NETWORK_CAP_PAINTED : NETWORK_CAP_BARE);
}

export class RetryRounds {
  private round = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private trouble: Trouble = "network";
  private overdue = false;
  private lastRun = -Infinity;

  /** `run(probe)` asks again: for every failed tile, or just one if `probe`.
   * `awake` is false while nobody is looking; rounds then wait for a nudge. */
  constructor(
    private run: (probe: boolean) => void,
    private awake: () => boolean = () => true
  ) {}

  /** Call for each failed tile; tiles failing together share one round. */
  failed(trouble: Trouble, painted: boolean) {
    this.trouble = trouble;
    if (this.timer !== undefined || this.overdue) return;
    this.timer = setTimeout(this.due, retryDelay(this.round++, trouble, painted));
  }

  /** Call for each tile that arrives. If that was the lone probe, get the rest. */
  succeeded() {
    const wasProbing = this.round > FULL_ROUNDS;
    this.round = 0;
    if (wasProbing) this.go(false);
  }

  /** The user panned, came back to the page, or the phone says it's online. */
  nudge() {
    if (this.timer === undefined && !this.overdue) return;
    if (Date.now() - this.lastRun < NUDGE_GAP[this.trouble]) return;
    this.go(false);
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.overdue = false;
  }

  private due = () => {
    this.timer = undefined;
    if (this.awake()) this.go(this.round > FULL_ROUNDS);
    else this.overdue = true;
  };

  private go(probe: boolean) {
    this.stop();
    this.lastRun = Date.now();
    this.run(probe);
  }
}
