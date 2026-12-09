/**
 * The org's people and their roles (see `ORG` in reach.ts): who's in it, and
 * as what. The host lets people in (`org.join`, as the system, once the
 * directory says they belong); owners and admins change roles and take
 * people out. Only owners make or unmake owners, and an org always keeps
 * one. Taking someone out ends their memberships and hands the shared spaces
 * only they managed to someone who stays; their Personal space stays, where
 * the org's admins still reach it.
 */
import { type Context, forbidden, invalid } from "../../../runtime/mod.ts";
import { ORG, type OrgRole, orgRoleOf, runsOrg } from "./reach.ts";

/** The caller's say in the org: staff, or their role. */
export const standing = async (ctx: Context) =>
  ctx.actor?.staff === true ? "staff" : await orgRoleOf(ctx.actor!, ctx.as());

/** Throws unless the caller runs the org (an owner, an admin, staff). */
export async function runs(ctx: Context) {
  const mine = await standing(ctx);
  if (mine !== "staff" && !runsOrg(mine)) {
    throw forbidden("Only the org's owners and admins do that.");
  }
  return mine;
}

/** Throws if `person` is the org's last owner and wouldn't stay one. */
export async function keepsAnOwner(ctx: Context, person: string, next?: OrgRole) {
  if (next === "owner") return;
  const owners = await ctx.as().db.collection("member").find({ space: ORG, role: "owner" });
  if (owners.length === 1 && owners[0].member === `person:${person}`) {
    throw forbidden("An org keeps an owner: make someone else an owner first.");
  }
}

export const join = async (ctx: Context, person: string, as: OrgRole) =>
  await ctx.as().db.collection("member").replaceOne(
    { _id: `${ORG}|person:${person}` },
    { member: `person:${person}`, space: ORG, role: as },
    { upsert: true },
  );

/**
 * The `directory` resource, which a host serving many orgs gives each org:
 * how the org reaches the directory, for what only it holds.
 */
export type DirectoryPort = {
  invite(invite: { email: string; role: string; by: string; from?: string }): Promise<void>;
  invites(): Promise<{ id: string; email: string; role: string; at: string }[]>;
  cancel(email: string): Promise<void>;
  leave(person: string): Promise<void>;
  rename(name: string): Promise<void>;
};

export const directoryOf = (ctx: Context) => {
  const port = ctx.resources.directory as DirectoryPort | undefined;
  if (!port?.invite) {
    throw invalid("This app serves one org: people join its spaces by invitation.");
  }
  return port;
};
