/**
 * Spaces' web side's contract: what other features' front ends use of it in
 * the browser, beside contract.ts. Only the web entry exports it
 * (`pairz/features/spaces/web`), so a server loads none of it: its labels
 * are the app's words, which only the web host has. What an `overview`
 * resource's View draws is a `Glance`.
 */
export { AGENT_ROLES } from "./lib/web/who.ts";
export { Glance, type Glanced } from "./lib/web/glance.tsx";
export { SeenBy, SeenPick, SeenTag } from "./lib/web/seen-by.tsx";
export type { Guests } from "./lib/web/seen-choices.tsx";
