/**
 * Spaces' web side's contract: what other features' front ends use of it in
 * the browser, beside contract.ts. Only the web entry exports it
 * (`pairz/features/spaces/web`), so a server loads none of it: its labels
 * are the app's words, which only the web host has. What an `overview`
 * resource's View draws is a `Glance`.
 */
export { Glance, type Glanced } from "./lib/web/glance.tsx";
export { SeenBy, SeenNew, SeenPick, SeenTag } from "./lib/web/seen-by.tsx";
export { useAlone } from "./lib/web/seeing.ts";
export type { Guests } from "./lib/web/seen-choices.tsx";
export { spaceName as placeName } from "./lib/web/who.ts";
