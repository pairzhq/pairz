/**
 * The stripe webhook's contract: the events it acts on (`EVENTS`: subscribe an
 * account's webhook to these), and what one comes to for an org (`Fact`). The
 * rest is reached by name: its route (`POST /__stripe/<seller>`) and Action
 * (`stripe.fact`).
 */
export { EVENTS } from "./lib/events.ts";
export type { Fact } from "./lib/events.ts";
