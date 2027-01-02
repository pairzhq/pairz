/**
 * The directory (`@pairz/directory`), for apps that serve many orgs behind
 * one address (see design/tenancy.md): a runtime of its own, beside identity and the ways to
 * sign in, in front of every org's. It knows who signs in (the identity
 * feature's people, by their sign-in method), which orgs each belongs to,
 * invitations to orgs by email, where each org lives, the hosts orgs claimed
 * (a custom domain, an app's; or a name, a first label on every domain: a
 * published app's, a preview's; `orgHost.resolve` says whose), and
 * platform staff; the partners whose links bring people to the app, and what
 * they were paid (lib/payouts.ts); the plugin versions staff approved to
 * set prices; and a copy of the MCP registry's list, for people to search
 * (lib/listings.ts).
 * An org's own data (its people's roles, spaces, conversations) lives in the
 * org: each is a runtime of its own, opened on its first use and closed when
 * idle (the app's `runtimes(open)`, in `directory.orgs`), with
 * `directoryMember(dir, org)` among its features (lib/member.ts).
 *
 * Its runtime is the app's `fetch`: its routes answer what's the
 * directory's, and hand everything else, untouched, to the org's runtime
 * (lib/handlers/forward.ts):
 *
 * - `/o/<org>/…`: that org, by its address (its page's `/connect` and
 *   socket, its API, its webhooks, its computers);
 * - anything else: the org the browser is in (its `org` cookie), going in
 *   first when a page needs it to; for someone signed in nowhere, the
 *   lobby (`directory.lobby`: the sign-in page);
 * - a host an org claimed (with the app's own named, `hosts`): that
 *   org's routes by host alone; `GET /__pairz/hosts/resolve` says whose
 *   a host is, for the app's front.
 *
 * Its own: `GET /orgs`, `POST /orgs`, `POST /orgs/enter`, `POST
 * /orgs/invites/answer` (lib/handlers/orgs.ts), `POST /signout` out of every
 * org (lib/handlers/signout.ts), a partner's link, `GET /join/<partner>`,
 * which remembers who brought someone until they make an org
 * (lib/handlers/join.ts), and staff's download of an org's rows, `GET
 * /console/orgs/<id>/export` (lib/handlers/console.ts). Staff's console calls
 * the rest as the staff member, over the directory's REST API (`org.list`,
 * `org.suspend`, `org.rename`, `org.place`, `org.delete`, `code.list`,
 * `code.create`, `code.revoke`, `partner.list`, `partner.create`,
 * `partner.change`, `partner.end`, `payout.list`, `payout.approve`,
 * `payout.check`, `payout.settle`, `pluginVersion.list`,
 * `pluginVersion.approve`, `pluginVersion.withdraw`: see lib/staff.ts). People sign in at the
 * directory, with its features' routes (`/signin/google`, `/signin/dev`); its
 * session is identity's, in the `dir` cookie (`__Host-dir` wherever it's
 * Secure); which org a browser is in, `org`; each org's session, `s_<org>`.
 * Today's names, so nobody signs in again.
 *
 * ```ts
 * import { identity } from "pairz/features/identity";
 * import { googleSignIn } from "pairz/features/google-sign-in";
 * import { directory, directoryMember } from "@pairz/directory";
 *
 * const dir = await createRuntime({ store, features: [identity, googleSignIn, directory,
 *   defineFeature({ name: "d", resources: {
 *     directory: { staff: ["you@example.com"], orgs, lobby },
 *     hosts: { "app.example.com": true },
 *   } })] });
 * const orgs = runtimes(async (id, upgrading) => {
 *   const org = await dir.query("org.info", { org: id });
 *   return org && await createRuntime({
 *     store: storeOf(org),
 *     features: [...app, directoryMember(dir, org)],
 *     upgrading,
 *   });
 * });
 * Deno.serve(dir.fetch);
 * ```
 */
import type { Feature } from "pairz";
import { RESOLVE, RESOLVE_BEFORE } from "./lib/http.ts";
import { exportRoute } from "./lib/handlers/console.ts";
import {
  addressedRoute,
  claimedRoute,
  currentRoute,
  resolveRoute,
} from "./lib/handlers/forward.ts";
import { answerInviteRoute, enterOrgRoute, orgsRoute } from "./lib/handlers/orgs.ts";
import { joinRoute } from "./lib/handlers/join.ts";
import { signOutRoute } from "./lib/handlers/signout.ts";

// Its Routes stay here, all of them: a bare `*` and a host (`*://*:*/*`) can't be file names.
export default {
  requires: ["identity"],
  routes: {
    "/orgs": orgsRoute,
    "/orgs/enter": enterOrgRoute,
    "/orgs/invites/answer": answerInviteRoute,
    "/join/*": joinRoute,
    // Out of every org, in place of identity's own.
    "/signout": signOutRoute,
    "/console/orgs/:org/export": exportRoute,
    [RESOLVE]: resolveRoute,
    [RESOLVE_BEFORE]: resolveRoute,
    "/o/:org": addressedRoute,
    "/o/:org/*": addressedRoute,
    "/*": currentRoute,
    // Every host but the app's own (`hosts`): those orgs claimed.
    "*://*:*/*": claimedRoute,
  },
} satisfies Partial<Feature>;
