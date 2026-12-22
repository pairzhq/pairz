/**
 * The catalog (collections/mcpServer.ts): adding an entry, whether one may be
 * reached, who sees it, and which of its tools a connection offers. Adding
 * one reaches nothing: only what can be said of its address without a lookup
 * is checked; the whole check runs when a person connects it.
 */
import { type Context, failure, forbidden, personOf } from "../../../runtime/mod.ts";
import { digest, seal } from "../../accounts/contract.ts";
import { may, must } from "../../spaces/contract.ts";
import type { Server } from "../collections/mcpServer.ts";
import { plausible } from "./http.ts";
import { inTheOrg, ORG, policyOf, runsTheOrg, SELF } from "./policy.ts";
import { settingsOf } from "./settings.ts";

export const servers = (ctx: Context) => ctx.as().db.collection<Server>("mcpServer");

/** An entry's tools: all of them. */
export const ALL = "*";

export type Entry = {
  space?: string;
  name: string;
  url: string;
  tools?: string[];
  clientId?: string;
  clientSecret?: string;
};

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Adds an entry, or changes one: the org's by its owners and admins; a
 * space's by whoever may write there, under the org's policy (a change waits
 * again, under `approval`). Asked for as it is, it's answered as it is.
 */
export async function add(ctx: Context, input: Entry): Promise<Server> {
  const person = personOf(ctx.actor)!;
  const personal = input.space === undefined;
  const space = input.space ?? SELF;
  const org = space === ORG;
  if (!personal && space === SELF) throw forbidden("Omit the space to connect a personal server.");
  const admin = await runsTheOrg(ctx);
  if (org && !admin) throw forbidden("Only the org's owners and admins add its servers.");
  if (!org && !personal) await must(ctx, "write", space, "You can't add servers there.");
  const policy = org ? "allowed" : await policyOf(ctx);
  if (policy === "off") throw forbidden("This org's spaces have no servers: only the org's own.");
  if (!URL.canParse(input.url)) throw failure("invalid", "That isn't an address", { public: true });
  const address = new URL(input.url);
  address.hash = "";
  const settings = settingsOf(ctx);
  await plausible(address, settings);
  const url = address.toString();
  const _id = (await digest(`${space}\n${personal ? `${person}\n` : ""}${input.name}`)).slice(
    0,
    32,
  );
  const before = await servers(ctx).findOne({ _id });
  const tools = input.tools ? [...new Set(input.tools)] : before?.tools ?? [ALL];
  if (
    before && before.url === url && same(before.tools, tools) &&
    (input.clientId ?? before.clientId) === before.clientId && input.clientSecret === undefined
  ) return before;
  if (before && before.by !== person && !admin && !await may(ctx, "manage", space)) {
    throw forbidden(`"${input.name}" is someone else's server there: pick another name.`);
  }
  const now = new Date().toISOString();
  const yes = admin || policy === "allowed";
  const clientId = input.clientId ?? before?.clientId;
  const secret = input.clientSecret
    ? await seal(settings.key, `${_id}:client`, {
      access: input.clientSecret,
      account: "client",
    })
    : before?.secret;
  const doc: Server = {
    _id,
    in: space,
    name: input.name,
    url,
    tools,
    by: before?.by ?? person,
    status: yes ? "approved" : "pending",
    ...(yes ? { approved: { by: person, at: now } } : { asked: now }),
    ...(clientId ? { clientId } : {}),
    ...(secret ? { secret } : {}),
  };
  await servers(ctx).replaceOne({ _id }, doc, { upsert: true });
  return doc;
}

/** Whether an entry may be reached now: approved, and (a space's) its spaces' servers not off. */
export async function open(ctx: Context, entry: Server | null | undefined): Promise<boolean> {
  if (!entry || entry.status !== "approved") return false;
  return entry.in === ORG || await policyOf(ctx) !== "off";
}

/** Whether whom the work is for sees an entry: the org's, in the org but not a guest; a space's, there. */
export const visible = (ctx: Context, entry: Server) =>
  entry.in === SELF
    ? Promise.resolve(entry.by === personOf(ctx.actor))
    : entry.in === ORG
    ? inTheOrg(ctx)
    : may(ctx, "read", entry.in);

/** Whether a connection offers a tool: its entry allows it, and its person didn't switch it off. */
export const offers = (
  entry: Server | null | undefined,
  doc: { toolsOff?: string[] },
  tool: string,
) =>
  (!entry || entry.tools.includes(ALL) || entry.tools.includes(tool)) &&
  !doc.toolsOff?.includes(tool);
