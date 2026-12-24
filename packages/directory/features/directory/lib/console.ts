/**
 * Staff's operations on an org's rows, from the console (`org.place`,
 * `org.delete`): the app's (`operations` in the directory's settings: its
 * stores know where the rows live), the org closed first, so nothing writes
 * while they move or go. An app that doesn't do one says so (`unavailable`,
 * a 501).
 */
import { type Context, failure, invalid } from "pairz";
import type { Org } from "../collections/org.ts";
import { orgsIn } from "./http.ts";
import { closeShares } from "./payouts.ts";
import { type OrgInfo, settingsOf } from "./settings.ts";

/** The org as the app's operations take it (as `org.info` says it), or a 404. */
async function infoOf(ctx: Context, id: string): Promise<OrgInfo> {
  const org = await ctx.db.collection<Org>("org").findOne({ _id: id });
  if (!org) throw failure("not_found", "No such org", { public: true });
  return {
    id: org._id,
    name: org.name,
    kind: org.kind,
    placement: org.placement,
    ...(org.suspended ? { suspended: true } : {}),
  };
}

const unavailable = (message: string) => failure("unavailable", message, { public: true });

/**
 * Moves an org's rows to another schema (`operations.move`), the org closed
 * first: it opens again where they went, on its next use. False when they're
 * there already.
 */
export async function moveRows(ctx: Context, org: string, to: OrgInfo["placement"]) {
  const info = await infoOf(ctx, org);
  const { move } = settingsOf(ctx).operations ?? {};
  if (!move) throw unavailable("This app doesn't move orgs");
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(to.schema)) {
    throw invalid("A schema name (lowercase letters, digits, _)");
  }
  if (to.schema === info.placement.schema) return false;
  await orgsIn(ctx.resources).close(info.id);
  await move(info, to);
  return true;
}

/**
 * Drops an org's rows (`operations.drop`), the org closed first: nothing of it is kept but
 * what its payments gave a partner, so its name, typed (`confirm`), must say which.
 */
export async function dropRows(ctx: Context, org: string, confirm?: string): Promise<void> {
  const info = await infoOf(ctx, org);
  const { drop } = settingsOf(ctx).operations ?? {};
  if (!drop) throw unavailable("This app doesn't delete orgs");
  if (confirm !== info.name) throw invalid("Type the org's name to delete it");
  await orgsIn(ctx.resources).close(info.id);
  // Its payments go with its rows, and what they gave a partner is still the partner's.
  await closeShares(ctx, info.id);
  // Asking what they gave may have opened it again, where each org is asked in turn.
  await orgsIn(ctx.resources).close(info.id);
  await drop(info);
}
