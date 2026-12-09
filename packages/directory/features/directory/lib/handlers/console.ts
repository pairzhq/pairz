/**
 * Staff's download of an org's rows, as SQL to save: `GET
 * /console/orgs/<id>/export` (platform staff only, by their sign-in or the
 * email they verified; anyone else, a 403). The rows' part is the app's
 * (`operations.export` in the directory's settings); without it, a 501.
 *
 * The rest of staff's console is the directory's Actions, which the page
 * calls as the staff member over the directory's REST API (see
 * ../staff.ts): a download is a page's link, not a call, so it stays a route.
 * It calls no Action: who's asking is the directory's session, checked here.
 */
import { failure, type Route, type RouteContext } from "pairz";
import { personIn, profileOf } from "../enter.ts";
import { json } from "../http.ts";
import { type OrgInfo, settingsOf } from "../settings.ts";

/** The staff member the directory's session is, or a 403. */
async function staffOnly(ctx: Pick<RouteContext, "runtime" | "actor">): Promise<string> {
  if (ctx.actor.kind !== "person") throw failure("forbidden", "Staff only", { public: true });
  const person = personIn(ctx);
  const email = (await profileOf(ctx.runtime, person))?.email;
  const { staff } = await ctx.runtime.call<{ staff: boolean }>("org.mine", {
    person,
    ...(email ? { email } : {}),
  });
  if (!staff) throw failure("forbidden", "Staff only", { public: true });
  return person;
}

/** `GET /console/orgs/<id>/export`: its rows, as SQL, to save. */
export const exportRoute: Route = async (request, ctx) => {
  if (request.method !== "GET") return json({ error: "Only GET" }, 405);
  await staffOnly(ctx);
  const { runtime, params } = ctx;
  const org = decodeURIComponent(params.org);
  const info = await runtime.query<OrgInfo | null>("org.info", { org });
  if (!info) return json({ error: "No such org" }, 404);
  const ops = settingsOf({ resources: runtime.describe().resources }).operations ?? {};
  if (!ops.export) return json({ error: "This app doesn't export orgs" }, 501);
  return new Response(await ops.export(info), {
    headers: {
      "content-type": "application/sql; charset=utf-8",
      "content-disposition": `attachment; filename="${info.id}.sql"`,
      "cache-control": "no-store",
    },
  });
};
