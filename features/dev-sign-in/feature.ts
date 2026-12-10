/**
 * Dev sign-in: people sign in by the name they type, from this machine only,
 * for trying an app out (with the identity feature). Its route, `/signin/dev`,
 * is there only from a loopback address, to a loopback host, with nothing
 * saying a proxy forwarded it: `GET` tells the page to show a field for the
 * name, and `POST` `{ name }` sets the session's cookie (see routes/signin/dev.ts).
 * In an app whose `links` origin is public (not this machine, nor one on
 * its network) it's off, said at start: its route answers 404 and its
 * Action refuses, since a proxy on its machine that says nothing of whom it
 * forwards for would make anyone this machine. So an app lists it always.
 *
 * ```ts
 * features: [...access, devSignIn]
 * ```
 */
import type { Feature } from "../../runtime/mod.ts";
import { publicOrigin } from "./lib/nearby.ts";

export default {
  requires: ["identity"],
  // Signing in by name is for this machine: with a public links origin it's off, its route a 404
  // and its Action refused, so a deployed app may list it.
  check(merged) {
    const origin = publicOrigin(merged.resources);
    if (origin) return `off: the app's links origin (${origin}) is public, and it signs in by name`;
  },
} satisfies Partial<Feature>;
