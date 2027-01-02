/** Where a place's page is: a space's (`/space/<id>`), or the org's (`/org`). */
import { ORG } from "./reach.ts";

/**
 * A place's page (a space's id, or `*`, the org), at a tab: a section's key opens its tab there.
 * With `chose`, the address says the tab's own View was chosen, not just its tab opened: a phone
 * shows a tab's menu of sections until one is.
 */
export const placePath = (place: string, tab?: string, chose?: boolean): string =>
  `${place === ORG ? "/org" : `/space/${encodeURIComponent(place)}`}${
    tab ? `?tab=${encodeURIComponent(tab)}` : ""
  }${tab && chose ? "&open=1" : ""}`;
