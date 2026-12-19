/**
 * What a `run_code` run may take (lib/run-code.ts, its sandbox), in a file of its own: what a
 * turn's tools say of it (lib/tool-search.ts) reads them here. Chat's contract exports those
 * tools, and a page loads its contract, so they never import the sandbox: QuickJS is the
 * server's alone.
 */
export type CodeLimits = {
  /** Wall time, in ms (2 min: `codeMs`). */
  ms: number;
  /** Its memory, in bytes (64 MB). */
  memory: number;
  /** Tool calls (50). */
  calls: number;
  /** Its result's length as JSON, and its logs' (100,000). */
  maxResult: number;
};

export const CODE_LIMITS: CodeLimits = {
  ms: 120_000,
  memory: 64 << 20,
  calls: 50,
  maxResult: 100_000,
};

/**
 * A run's time, in ms: an app's (`chat.toolSearch.codeMs`), kept within 5 s and 10 min, or
 * 2 min without one.
 */
export const codeMs = (ms?: unknown): number =>
  typeof ms === "number" && Number.isFinite(ms)
    ? Math.min(600_000, Math.max(5_000, ms))
    : CODE_LIMITS.ms;
