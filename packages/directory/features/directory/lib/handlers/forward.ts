/**
 * What the directory hands to an org's runtime, the request untouched (its
 * path, its body, its socket): the org's own runtime answers it (its page,
 * its `/connect` and socket under its address, its webhooks, its routes),
 * by the org's own `who`.
 *
 * - **By its address** (`/o/<org>/…`): whatever reaches an org without a
 *   browser's session (its API with a key, its webhooks, its computers), and
 *   its page's `/connect` and socket. A 404 for no such org, a 403 for a
 *   suspended one.
 * - **By the browser's cookie** (`/*`, matched last): the org the browser is
 *   in (`org`), with its session there (`s_<org>`). A page asked for without
 *   one (signed in at the directory, but in no org yet, or its session there
 *   gone or someone else's, or the org no longer theirs) goes in first: the
 *   one they were in, else their last, else their own, made now; then the
 *   same page again (302). Anything else with no org is the lobby's (the sign-in page, the
 *   app's settings), as is every page for someone not signed in at the
 *   directory: an org's session alone opens none, so the page always knows
 *   their orgs.
 * - **Hosts orgs claimed** (`*` for every host but the app's own, which the
 *   app names: `resources.hosts`): the org that claimed it, for its
 *   routes by host alone (its runtime has the app's hosts too); a host
 *   nobody claimed, a 404.
 * - `GET /__pairz/hosts/resolve?host=<h>`: whose a host is, `{ org,
 *   target? }` (or 404), for the app's front alone (it carries the front's
 *   secret, `resources.caller.front`), on any host: the front sends a host
 *   with a target (an app's service) straight there.
 *
 * Each way finds the org as a unit (its id, and the base the request came
 * under: `/o/<org>`, but at the root on a claimed host), by address and by
 * host with `atPath` and `byHost` from `pairz`, by its cookie as the
 * directory's runtime names it; the pool hands the request on
 * (`orgs.fetch(request, unit)`). What's the directory's is the checks
 * between: an org that's no longer, a suspended one, a session to enter.
 */
import {
  type Actor,
  atPath,
  byHost,
  failure,
  navigating,
  type Route,
  type RouteContext,
  type Runtime,
  throughFront,
  type Unit,
  vouched,
} from "pairz";
import { enter, landing, personIn, profileOf, report } from "../enter.ts";
import { baseOf, CURRENT, json, orgCookie, orgsOf, RESOLVE, RESOLVE_BEFORE } from "../http.ts";
import { settingsOf } from "../settings.ts";
import { claimOf, infoOf } from "../state.ts";

type Dir = Pick<Runtime, "call" | "query" | "describe">;

/** An org by its address: `/o/<org>/…`, under `/o/<org>`. */
const addressed = atPath("/o");

/** The request, answered by the org's runtime, open for it: as it came, under the unit's base. */
async function into(dir: Dir, unit: Unit, request: Request): Promise<Response> {
  const orgs = orgsOf(dir);
  const response = await orgs.fetch(request, unit);
  const runtime = orgs.peek(unit.id);
  if (runtime) report(dir, unit.id, runtime);
  return response;
}

/**
 * While an org opens, for a page: the one that says so (`Runtimes.opening`), by the org's name to
 * those who belong to it. Nothing when it's open, or for anything but a page.
 */
const opening = (
  request: Request,
  { runtime, actor }: Pick<RouteContext, "runtime" | "actor">,
  org: string,
): Promise<Response | undefined> =>
  orgsOf(runtime).opening(request, org, async () => {
    if (actor.kind !== "person") return undefined;
    const { orgs } = await runtime.call<{ orgs: { id: string; name: string }[] }>("org.mine", {
      person: actor.id,
    });
    return orgs.find(({ id }) => id === org)?.name;
  });

/** What answers someone signed in nowhere: the lobby the app gives (its sign-in page). */
async function lobby(dir: Dir, request: Request): Promise<Response> {
  const given = settingsOf({ resources: dir.describe().resources }).lobby;
  return given ? await given.fetch(request) : json({ error: "Not signed in" }, 401);
}

/** `/o/<org>` and `/o/<org>/…`: that org, by its address. */
export const addressedRoute: Route = async (request, ctx) => {
  const { runtime } = ctx;
  const unit = await addressed(request) as Unit | undefined;
  const info = unit && await infoOf(runtime, runtime.describe().resources, unit.id);
  if (!unit || !info) return json({ error: "No such org" }, 404);
  if (info.suspended) return json({ error: "This org is suspended." }, 403);
  return await opening(request, ctx, info.id) ?? await into(runtime, unit, request);
};

/** `/*`: the org the browser is in, going in first when a page needs it to. */
export const currentRoute: Route = async (request, ctx) => {
  const { runtime, cookies } = ctx;
  const resources = runtime.describe().resources;
  const page = navigating(request);
  // Read as the directory's runtime names its cookies (an app may rename them), under its address.
  const org = cookies.get(CURRENT);
  const unit: Unit | undefined = org ? { id: org, base: baseOf(org) } : undefined;
  const name = org ? orgCookie(org) : undefined;
  const held = name ? cookies.get(name) : undefined;
  const info = unit && held ? await infoOf(runtime, resources, unit.id) : null;
  if (unit && info && !info.suspended) {
    const wait = await opening(request, ctx, info.id);
    if (wait) return wait;
    // A page goes on only with a session there that's still whoever is signed in here.
    const open = page ? await orgsOf(runtime).get(info.id) : undefined;
    const there = await open?.query<Actor | null>("credential.actor", { secret: held })
      .catch(() => null);
    if (!page || there?.id === ctx.actor.id) return await into(runtime, unit, request);
  } else if (info && !page) {
    return json({ error: "This org is suspended." }, 403);
  }
  // Someone a front signed in holds no session here, and enters no org: the lobby's.
  if (ctx.actor.kind !== "person" || throughFront(ctx.actor) || !page) {
    return await lobby(runtime, request);
  }
  // A page, for someone signed in at the directory: in the org they were in, else one that's theirs.
  const person = personIn(ctx);
  const profile = await profileOf(runtime, person);
  const called = profile?.name ?? profile?.email ?? person;
  const url = new URL(request.url);
  const to = url.pathname + url.search;
  const first = org && !info?.suspended ? org : await landing(ctx, person, called, org);
  const wait = await opening(request, ctx, first);
  if (wait) return wait;
  try {
    return await enter(request, ctx, first, { to });
  } catch (error) {
    if ((error as { code?: string }).code !== "forbidden") throw error;
    const other = await landing(ctx, person, called, first);
    return await opening(request, ctx, other) ?? await enter(request, ctx, other, { to });
  }
};

/** `GET /__pairz/hosts/resolve?host=`: whose a host is, for the front alone. */
export const resolveRoute: Route = async (request, { runtime }) => {
  if (request.method !== "GET") return json({ error: "Only GET" }, 405);
  const resources = runtime.describe().resources;
  const front = (resources.caller as { front?: string } | undefined)?.front;
  if (!vouched(request, front)) return json({ error: "The front's only" }, 403);
  const host = new URL(request.url).searchParams.get("host") ?? "";
  const claim = await claimOf(runtime, resources, host);
  return claim ? json(claim) : json({ error: "Nobody's host" }, 404);
};

/** Every host but the app's own: the org that claimed it, its routes by host alone, at the root. */
export const claimedRoute: Route = async (request, ctx) => {
  const { runtime } = ctx;
  const url = new URL(request.url);
  if (url.pathname === RESOLVE || url.pathname === RESOLVE_BEFORE) {
    return await resolveRoute(request, ctx);
  }
  const resources = runtime.describe().resources;
  const claimed = byHost(async (host) => (await claimOf(runtime, resources, host))?.org);
  const unit = await claimed(request) as Unit | undefined;
  const info = unit && await infoOf(runtime, resources, unit.id);
  if (!unit || !info) return json({ error: "Not found" }, 404);
  if (info.suspended) throw failure("forbidden", "This org is suspended.", { public: true });
  return await into(runtime, unit, request);
};
