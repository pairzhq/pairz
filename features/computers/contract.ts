/**
 * The computers feature's contract, for apps and for features that build on
 * it (an app's own, such as hosted computers or published apps): the work a
 * computer serves and its shapes (lib/workloads.ts), the program's pool mode
 * (lib/pool.ts), a space's environment as people read it (`envVar`), what
 * an app that keeps computers says of them (`computerWake`: how to wake
 * them, what they cost, how long a wake takes), and the shapes of its
 * records and settings. `computerDownloads` and `startPool` are the
 * server's alone (contract.server.ts).
 * Other features send it work by these names through `ctx.workers`, and call
 * the feature's Actions by name.
 */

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
