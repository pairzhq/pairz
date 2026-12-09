/**
 * The computers feature's contract, for apps and for features that build on
 * it (an app's own, such as hosted computers or published apps): the work a
 * computer serves and its shapes (lib/workloads.ts), the program's pool mode
 * (lib/pool.ts, and `startPool`, which runs it), a space's environment as
 * people read it (`envVar`), what an app that keeps computers says of them
 * (`computerWake`: how to wake them, what they cost, how long a wake
 * takes), the shapes of its records and settings, and where the computer
 * program is downloaded from (`computerDownloads`).
 * Other features send it work by these names through `ctx.workers`, and call
 * the feature's Actions by name.
 */
import type { Feature } from "../../runtime/mod.ts";
import type { Pool, PoolOptions } from "./lib/program/pool.ts";

export {
  type ArchiveInput,
  type Failed,
  type HttpRequestHead,
  type HttpResponseHead,
  type Job,
  type JobsStartInput,
  type Scope,
  type TerminalResult,
  WORK,
} from "./lib/workloads.ts";
export { POOL, POOL_KIND, type PoolAssign, type PoolRelease } from "./lib/pool.ts";
export type { Computer } from "./collections/computer.ts";
export type { Desk } from "./collections/desk.ts";
export type { EnvVar } from "./collections/envVar.ts";
export type { Preview } from "./collections/preview.ts";
export type { Domain } from "./collections/domain.ts";
export type { ComputersSettings, PreviewsSettings, PublishSettings } from "./lib/settings.ts";
export type { CustomHostnames, DnsTxt } from "./lib/domains.ts";
export type { ComputerWake, WakeEstimate } from "./lib/wake.ts";
export type { ComputerCost, ComputerPrices } from "./lib/cost.ts";
export { type Downloads, releaseOf, RELEASES } from "./lib/releases.ts";
export type { Pool, PoolOptions } from "./lib/program/pool.ts";
/** Offers a computer, or a free VM of a pool, the app's release when its program is older. */
export { offerUpdate } from "./lib/update.ts";
/** Asks and yeses computers kept before chat kept every ask, kept as chat keeps them now. */
export { upgradeAsks, type Upgraded } from "./lib/upgrade.ts";

/**
 * What a View the computers' web front end draws under a space's
 * environment (its `envActions` resource) is given: the space, and when its
 * environment was last changed from that page.
 */
export type EnvChanged = { _id: string; changed?: string };

// The two below load their code when called: the contract (and the web front end, which exports
// it) stays free of Node's built-ins and of the computer program, for the browser and for other
// features.

/**
 * The app's downloads of the computer program, as a feature (see
 * lib/downloads.ts): this Pairz's release on GitHub by default, a release
 * folder of its own (`{ dir }`, served at `/computer/download/`), or one at
 * a URL (`{ url }`).
 *
 * ```ts
 * features: [...features, await computerDownloads()]
 * ```
 */
export async function computerDownloads(
  from?: { dir: string } | { url: string },
): Promise<Feature> {
  const { computerDownloads } = await import("./lib/downloads.ts");
  return await computerDownloads(from);
}

/**
 * The computer program's pool mode, as code: what each VM of an app's pool
 * of hosted computers runs (`computer pool`, see lib/program/pool.ts),
 * started in a process of the app's own instead: a local host's VMs in
 * development, and tests. The program's command line is
 * lib/program/main.ts.
 */
export async function startPool(options: PoolOptions): Promise<Pool> {
  const { startPool } = await import("./lib/program/pool.ts");
  return await startPool(options);
}
