// Daily hard budget, per-visitor daily cap and concurrency guard for model inference: one SQLite-backed Durable Object
// instance ("global").
//
// Why a Durable Object: the cap must hold across all Cloudflare locations, Worker instances and concurrent requests.
// Rate-limiting bindings are approximate and per location, and KV is eventually consistent, so neither can enforce
// "never more than N neurons per UTC day". A single DO processes reserve/commit calls one at a time, and its counters
// live in SQLite storage, so they survive DO and Worker restarts. SQLite-backed DOs are available on Workers Free.
//
// Flow per answer: reserve(estimate) before calling the model → commit(actual) after it finishes, or after a failure
// (charging what was processed). Reservations count against the budget immediately, so concurrent requests cannot
// overshoot it; the only possible overshoot is a model reporting more usage than its reservation estimate.
// Days are UTC calendar days, the same window Cloudflare uses for the Workers AI free allocation (resets 00:00 UTC).
import { DurableObject } from 'cloudflare:workers';

export interface Limits { neurons: number; answers: number; concurrent: number; perVisitor: number }
export interface Reservation { ok: boolean; id?: string; day?: string; reason?: 'budget' | 'answers' | 'busy' | 'visitor'; usedNeurons: number; budget: number }

const utcDay = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const LEASE_MS = 90_000; // a reservation whose commit never arrives (crash) stops counting as "in flight" after this

export class BudgetGuard extends DurableObject {
  /** In-flight generations (concurrency only; all counters are in SQLite). */
  private inflight = new Map<string, number>();

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, neurons REAL NOT NULL DEFAULT 0, answers INTEGER NOT NULL DEFAULT 0, refused INTEGER NOT NULL DEFAULT 0)`);
    // Per-visitor answer counts for the current UTC day. `visitor` is an HMAC of the IP and day (keyed by a Worker
    // secret): the IP is never stored, and rows from earlier days are deleted.
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS visitor_usage (day TEXT NOT NULL, visitor TEXT NOT NULL, answers INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, visitor))`);
    // Strict per-visitor request window (fixed 60 s windows). The Workers rate-limiting binding is approximate and per
    // location (production test: 25 requests in 15 s were all allowed), so this is the enforcing limit.
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS visitor_rate (visitor TEXT PRIMARY KEY, win INTEGER NOT NULL, n INTEGER NOT NULL)`);
  }

  /** Admit one chat request for this visitor in the current minute (checked before retrieval, MCP or the model). */
  async admit(visitor: string, perMinute: number): Promise<boolean> {
    const win = Math.floor(Date.now() / 60_000);
    const row = this.ctx.storage.sql.exec<{ win: number; n: number }>(`SELECT win, n FROM visitor_rate WHERE visitor = ?`, visitor).toArray()[0];
    if (row && row.win === win && row.n >= perMinute) return false;
    if (!row || row.win !== win) this.ctx.storage.sql.exec(`INSERT INTO visitor_rate (visitor, win, n) VALUES (?, ?, 1) ON CONFLICT (visitor) DO UPDATE SET win = excluded.win, n = 1`, visitor, win);
    else this.ctx.storage.sql.exec(`UPDATE visitor_rate SET n = n + 1 WHERE visitor = ?`, visitor);
    if (win % 10 === 0) this.ctx.storage.sql.exec(`DELETE FROM visitor_rate WHERE win < ?`, win - 1);
    return true;
  }

  private row(d: string) {
    this.ctx.storage.sql.exec(`INSERT OR IGNORE INTO usage (day) VALUES (?)`, d);
    return this.ctx.storage.sql.exec<{ neurons: number; answers: number }>(`SELECT neurons, answers FROM usage WHERE day = ?`, d).one();
  }

  async reserve(estimate: number, limits: Limits, visitor: string): Promise<Reservation> {
    const d = utcDay(), now = Date.now();
    for (const [k, t] of this.inflight) if (now - t > LEASE_MS) this.inflight.delete(k);
    this.ctx.storage.sql.exec(`DELETE FROM visitor_usage WHERE day < ?`, d);
    const r = this.row(d);
    const v = this.ctx.storage.sql.exec<{ answers: number }>(`SELECT answers FROM visitor_usage WHERE day = ? AND visitor = ?`, d, visitor).toArray()[0]?.answers ?? 0;
    const refuse = (reason: Reservation['reason']): Reservation => {
      this.ctx.storage.sql.exec(`UPDATE usage SET refused = refused + 1 WHERE day = ?`, d);
      return { ok: false, reason, usedNeurons: r.neurons, budget: limits.neurons };
    };
    if (r.neurons + estimate > limits.neurons) return refuse('budget');
    if (r.answers + 1 > limits.answers) return refuse('answers');
    if (v + 1 > limits.perVisitor) return refuse('visitor');
    if (this.inflight.size >= limits.concurrent) return refuse('busy');
    const id = crypto.randomUUID();
    this.inflight.set(id, now);
    this.ctx.storage.sql.exec(`UPDATE usage SET neurons = neurons + ?, answers = answers + 1 WHERE day = ?`, estimate, d);
    this.ctx.storage.sql.exec(`INSERT INTO visitor_usage (day, visitor, answers) VALUES (?, ?, 1) ON CONFLICT (day, visitor) DO UPDATE SET answers = answers + 1`, d, visitor);
    return { ok: true, id, day: d, usedNeurons: r.neurons + estimate, budget: limits.neurons };
  }

  /** Replace the reserved estimate by the measured usage, on the day the reservation was made. */
  async commit(id: string, day: string, estimate: number, actual: number): Promise<void> {
    this.inflight.delete(id);
    const delta = Math.max(-estimate, actual - estimate);
    this.ctx.storage.sql.exec(`UPDATE usage SET neurons = MAX(0, neurons + ?) WHERE day = ?`, delta, day);
  }

  /** Aggregated counters only (for the health endpoint and a future Voilà Insights). */
  async today(): Promise<{ day: string; neurons: number; answers: number; refused: number; inflight: number }> {
    const d = utcDay(); this.row(d);
    const r = this.ctx.storage.sql.exec<{ neurons: number; answers: number; refused: number }>(`SELECT neurons, answers, refused FROM usage WHERE day = ?`, d).one();
    return { day: d, neurons: Math.round(r.neurons), answers: r.answers, refused: r.refused, inflight: this.inflight.size };
  }
}
