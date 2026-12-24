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
import type { McpHeader, McpInstallMode, McpUsage } from "../contract.ts";
import { discover } from "./auth.ts";
import { forget } from "./ask.ts";
import { headerSaid, sameHeader } from "./header.ts";
import { guarded, plausible, reachable } from "./http.ts";
import { open as session, type Unauthorized } from "./rpc.ts";
import { inTheOrg, ORG, policyOf, runsTheOrg, SELF } from "./policy.ts";
import { connections, listed, PROBLEMS } from "./session.ts";
import { settingsOf } from "./settings.ts";
import { declared, sameUsage } from "./usage.ts";

export const servers = (ctx: Context) => ctx.as().db.collection<Server>("mcpServer");

/** An entry's tools: all of them. */
export const ALL = "*";

/** How an entry is used: each person's own sign-in, unless it says otherwise. */
export const modeOf = (entry: { mode?: McpInstallMode }): McpInstallMode => entry.mode ?? "each";

export type Entry = {
  space?: string;
  name: string;
  url: string;
  tools?: string[];
  mode?: McpInstallMode;
  usage?: McpUsage[];
  header?: McpHeader | null;
  later?: true;
  clientId?: string;
  clientSecret?: string;
};

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Adds (installs) an entry, or changes one: the org's by its owners and
 * admins; a space's by its managers, under the org's policy (a change waits
 * again, under `approval`); a personal one by its person. Only a space has one
 * account for everyone (`mode: "space"`); nobody signs in to one with
 * `mode: "none"`. Asked for as it is, it's answered as it is. Another mode
 * ends every sign-in to it: they were made for the old one. So does another
 * header for its key.
 */
export async function add(ctx: Context, input: Entry): Promise<Server> {
  const person = personOf(ctx.actor)!;
  const personal = input.space === undefined;
  const space = input.space ?? SELF;
  const org = space === ORG;
  if (!personal && space === SELF) throw forbidden("Omit the space to connect a personal server.");
  const admin = await runsTheOrg(ctx);
  if (org && !admin) throw forbidden("Only the org's owners and admins add its servers.");
  if (!org && !personal) {
    await must(ctx, "manage", space, "Only who manages the space installs integrations there.");
  }
  if (input.mode === "space" && (org || personal)) {
    throw failure("invalid", "Only a space has one account for everyone: pick a space", {
      public: true,
    });
  }
  if (input.mode === "none" && (input.clientId || input.clientSecret || input.header)) {
    throw failure("invalid", "Nobody signs in to it: it takes no client, and no key", {
      public: true,
    });
  }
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
  const usage = input.usage ? declared(input.usage) : before?.usage;
  // Unsaid, its mode stays as it was (narrowing its tools changes nobody's sign-in).
  const mode = input.mode ?? (before ? modeOf(before) : "each");
  const header = input.header
    ? headerSaid(input.header)
    : input.header === null || mode === "none"
    ? undefined
    : before?.header;
  const rekeyed = !!before && !sameHeader(before.header, header);
  const remode = !!before && modeOf(before) !== mode;
  if (
    before && before.url === url && same(before.tools, tools) && !remode && !rekeyed &&
    sameUsage(usage, before.usage) &&
    (input.clientId ?? before.clientId) === before.clientId && input.clientSecret === undefined
  ) return before;
  if (before && before.by !== person && !admin && !await may(ctx, "manage", space)) {
    throw forbidden(`"${input.name}" is someone else's server there: pick another name.`);
  }
  const now = new Date().toISOString();
  const yes = admin || policy === "allowed";
  // Nobody signs in to it: no client is kept, not even one it had before.
  const clientId = mode === "none" ? undefined : input.clientId ?? before?.clientId;
  const secret = mode === "none"
    ? undefined
    : input.clientSecret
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
    ...(mode !== "each" ? { mode } : {}),
    ...(usage?.length ? { usage } : {}),
    ...(header ? { header } : {}),
    ...(before?.setup && mode !== "none" ? { setup: true } : {}),
    by: before?.by ?? person,
    status: yes ? "approved" : "pending",
    ...(yes ? { approved: { by: person, at: now } } : { asked: now }),
    ...(clientId ? { clientId } : {}),
    ...(secret ? { secret } : {}),
  };
  await servers(ctx).replaceOne({ _id }, doc, { upsert: true });
  let done = doc;
  if (mode === "none" && doc.status === "approved" && !input.later) {
    // Nobody signs in to it: checked now, and not installed as such if it asks for a sign-in
    // (left as it was, everyone's sign-ins included).
    try {
      done = await probeEntry(ctx, doc);
    } catch (error) {
      if (before) await servers(ctx).replaceOne({ _id }, before);
      else await servers(ctx).deleteOne({ _id });
      throw error;
    }
  }
  if (remode || rekeyed) await signOutAll(ctx, _id);
  // What was let of it was for the address it had.
  if (before && before.url !== url) await forget(ctx, _id);
  return done;
}

/** One installed with no sign-in that asks for one: it's installed for each person instead. */
export const signsInAfterAll = (name: string) =>
  failure(
    "mcp_signs_in",
    `${name} asks for a sign-in: install it so each person signs in, or with one account for the space`,
    { public: true },
  );

/**
 * An entry nobody signs in to (`none`), checked: reached, its tools listed to
 * anyone, and no sign-in asked for (refused, or said in its metadata, like
 * Gmail's). Its tools are kept on it; nothing else is. Only once approved.
 */
export async function probeEntry(ctx: Context, entry: Server): Promise<Server> {
  if (modeOf(entry) !== "none" || entry.status !== "approved") return entry;
  const settings = settingsOf(ctx);
  const fetch = guarded(ctx, settings);
  await reachable(new URL(entry.url), settings);
  let found;
  try {
    const opened = await session({ url: entry.url, fetch, maxBytes: settings.maxBytes });
    found = await listed(ctx, entry.name, opened).finally(() => opened.close());
  } catch (error) {
    const code = (error as Unauthorized).code;
    if (code === "mcp_unauthorized" || code === "mcp_scope") throw signsInAfterAll(entry.name);
    throw error;
  }
  if (await discover(fetch, entry.url, "").then(() => true, () => false)) {
    throw signsInAfterAll(entry.name);
  }
  const { status: _, tools, ...rest } = found;
  const snap = { listed: tools, ...rest };
  await servers(ctx).updateOne({ _id: entry._id }, { $set: snap, $unset: { problem: "" } });
  const { problem: _p, ...kept } = entry;
  return { ...kept, ...snap };
}

/** Every connection to an entry, and every sign-in under way to it, gone. */
export async function signOutAll(ctx: Context, server: string) {
  const gone = await connections(ctx).find({ server });
  if (!gone.length) return;
  await ctx.as().db.collection("mcpFlow").deleteMany({
    connection: { $in: gone.map((c) => c._id) },
  });
  await connections(ctx).deleteMany({ server });
}

/**
 * Whether the caller may change or remove an entry: a personal one, only its
 * person; any other, whoever added it, the org's owners and admins, or (a
 * space's) its managers.
 */
export async function mayChange(ctx: Context, entry: Server): Promise<boolean> {
  const me = personOf(ctx.actor);
  if (entry.in === SELF) return entry.by === me;
  return entry.by === me || await runsTheOrg(ctx) ||
    (entry.in !== ORG && await may(ctx, "manage", entry.in));
}

/** One the caller may change, or why not: unseen is `not_found`, seen but not theirs `forbidden`. */
export async function changeable(ctx: Context, id: string): Promise<Server> {
  const entry = await servers(ctx).findOne({ _id: id });
  if (!entry || !await visible(ctx, entry)) {
    throw failure("not_found", "No such server here", { public: true });
  }
  if (!await mayChange(ctx, entry)) {
    throw forbidden("Only who added it, or manages there, changes or removes it.");
  }
  return entry;
}

export type Change = { url?: string; clientId?: string; clientSecret?: string };

/**
 * Changes an entry's address, or the client signed in with: a secret only
 * when one is given (it's never read back), none with no client. Anything
 * that changed leaves no sign-in standing: each connection to it keeps its
 * person's choices but none of its tokens, and says to sign in again; a new
 * address waits again for the org's yes, as a new entry would.
 */
export async function change(ctx: Context, id: string, input: Change) {
  const entry = await changeable(ctx, id);
  const settings = settingsOf(ctx);
  let url = entry.url;
  if (input.url !== undefined && input.url !== entry.url) {
    if (!URL.canParse(input.url)) {
      throw failure("invalid", "That isn't an address", { public: true });
    }
    const address = new URL(input.url);
    address.hash = "";
    await plausible(address, settings);
    url = address.toString();
  }
  const clientId = input.clientId === undefined
    ? entry.clientId
    : input.clientId.trim() || undefined;
  const moved = url !== entry.url;
  if (modeOf(entry) === "none" && (input.clientId?.trim() || input.clientSecret)) {
    throw failure("invalid", "Nobody signs in to it: it takes no client", { public: true });
  }
  const otherClient = clientId !== entry.clientId;
  const newSecret = !!input.clientSecret && !!clientId;
  if (!moved && !otherClient && !newSecret) return { changed: false, status: entry.status };
  const admin = await runsTheOrg(ctx);
  const yes = !moved || entry.in === ORG || admin || await policyOf(ctx) === "allowed";
  const secret = !clientId
    ? undefined
    : newSecret
    ? await seal(settings.key, `${entry._id}:client`, {
      access: input.clientSecret!,
      account: "client",
    })
    : otherClient
    ? undefined
    : entry.secret;
  const now = new Date().toISOString();
  const { clientId: _c, secret: _s, asked: _a, approved: _y, ...rest } = entry;
  // Moved: what it listed was another address's.
  if (moved) {
    for (
      const key of [
        "listed",
        "notLoaded",
        "era",
        "version",
        "checked",
        "staleAt",
        "problem",
      ] as const
    ) {
      delete rest[key];
    }
  }
  const doc: Server = {
    ...rest,
    url,
    ...(yes
      ? {
        status: entry.status,
        ...(entry.asked ? { asked: entry.asked } : {}),
        ...(entry.approved ? { approved: entry.approved } : {}),
      }
      : { status: "pending" as const, asked: now }),
    ...(clientId ? { clientId } : {}),
    ...(secret ? { secret } : {}),
  };
  await servers(ctx).replaceOne({ _id: entry._id }, doc);
  // Moved, and nobody signs in to it: checked first, and left as it was if the new address asks for a sign-in.
  if (moved) {
    try {
      await probeEntry(ctx, doc);
    } catch (error) {
      await servers(ctx).replaceOne({ _id: entry._id }, entry);
      throw error;
    }
  }
  // What was let of it was for the address it had.
  if (moved) await forget(ctx, entry._id);
  const signedIn = await connections(ctx).find({ server: entry._id });
  for (const c of signedIn) {
    await connections(ctx).updateOne({ _id: c._id }, {
      $set: {
        url,
        status: "needs_reconnect",
        reason: "changed",
        problem: PROBLEMS.changed(c.name),
      },
      $unset: {
        tokens: "",
        secret: "",
        expires: "",
        refreshed: "",
        issuer: "",
        resource: "",
        tokenEndpoint: "",
        clientId: "",
        registration: "",
      },
      $inc: { rev: 1 },
    });
  }
  if (signedIn.length) {
    await ctx.as().db.collection("mcpFlow").deleteMany({
      connection: { $in: signedIn.map((c) => c._id) },
    });
  }
  return { changed: true, status: doc.status, signedOut: signedIn.length };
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
