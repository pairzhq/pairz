/**
 * `directoryMember(dir, org)`: the feature each org's runtime gets from the directory
 * (`dir`, its runtime) that serves it, beside the app's own features:
 *
 * - **Which org it is** (`resources.org`: its id, name, kind and address,
 *   `/o/<org>`, where what needs no browser's session reaches it: a
 *   computer). Where its page is served comes with each request, the base
 *   the directory's way to it says (see handlers/forward.ts).
 * - **Its cookies' names** (`resources.cookies`): identity's session goes by
 *   `s_<org>`, any other cookie by `<name>_<org>` (`visitor_<org>`), so one
 *   org's never reads another's. Today's names.
 * - **The app's own hosts** (`resources.hosts`, the directory's): a host an
 *   org claimed reaches only its host routes.
 * - **How it reaches the directory** (`resources.directory`): invitations,
 *   who leaves, its name, the hosts and names it claims, gift codes, the
 *   partner whose link brought it, which plugin versions may set prices, and
 *   the MCP servers people may bring (`mcpServers`).
 * - **The org as a partner** (`partner.is`, `partner.mine`, `partner.choose`,
 *   `partner.payee`), for its Partner tab: what its owners and admins see of
 *   its link, its plugins and what it earned, the plugin its new orgs start
 *   with, and the provider's page where it says how it's paid. Each asks
 *   about this org and no other: whose id it is is the directory's, not the
 *   caller's.
 * - **Its `/enter`**, which only the directory's handoff opens (see
 *   handlers/enter.ts).
 */
import {
  type Context,
  defineAction,
  defineFeature,
  type Feature,
  forbidden,
  type HostsSettings,
  inPerson,
  ownHost,
  people,
  personOf,
  type Runtime,
} from "pairz";
import { runsOrg } from "pairz/features/spaces/contract";
import { enterRoute } from "./handlers/enter.ts";
import { baseOf, sessionOf } from "./http.ts";
import type { OrgPartner } from "./partners.ts";
import type { ExactPlugin } from "./plugins.ts";
import { type OrgInfo, settingsOf } from "./settings.ts";
import { forget, HANDOFF, plainHost } from "./state.ts";

/** Someone's standing in the org (spaces' `org.me`). */
const standing = (ctx: Context) =>
  ctx.call<{ role?: string | null; staff?: boolean }>("org.me", {}).catch(() => undefined);

/** The org's own owners and admins, in person: staff visiting it choose nothing for a partner. */
async function runsIt(ctx: Context) {
  if (!runsOrg((await standing(ctx))?.role)) {
    throw forbidden("Only the org's owners and admins do this.");
  }
}

/** The org as a partner, from its page. `ask` asks the directory about this org. */
const asPartner = (
  ask: <R = unknown>(action: string, input?: Record<string, unknown>) => Promise<R>,
  isPartner: () => Promise<boolean>,
): NonNullable<Feature["actions"]> => ({
  "partner.is": defineAction({
    description: "Whether this org is a partner, for those who run it and platform staff",
    record: false,
    allow: people,
    run: async (ctx) => {
      const me = await standing(ctx);
      return (me?.staff === true || runsOrg(me?.role)) &&
        await isPartner();
    },
  }),
  "partner.mine": defineAction({
    description: "The org as a partner: its link, plugins, counts and earnings, for who runs it",
    record: false,
    allow: people,
    run: async (ctx) => {
      if ((await standing(ctx))?.staff !== true) await runsIt(ctx);
      return await ask("partner.standing");
    },
  }),
  "partner.choose": defineAction({
    description: "Chooses the plugin the orgs its link brings start with; null: the app's default",
    allow: inPerson,
    input: {
      type: "object",
      properties: { plugin: { type: ["string", "null"], maxLength: 64 } },
      required: ["plugin"],
      additionalProperties: false,
    },
    run: async (ctx, { plugin }: { plugin: string | null }) => {
      await runsIt(ctx);
      return await ask("partner.choose", { plugin });
    },
  }),
  "partner.payee": defineAction({
    description: "The payout provider's page where the partner says how it's paid",
    // Its answer is a link that works once, for whoever has it. Who asked, and for where, is kept.
    private: ["url"],
    allow: inPerson,
    input: {
      type: "object",
      properties: {
        country: { type: "string", pattern: "^[A-Za-z]{2}$" },
        kind: { enum: ["individual", "company"] },
      },
      additionalProperties: false,
    },
    run: async (ctx, input: { country?: string; kind?: string }) => {
      await runsIt(ctx);
      const me = await ctx.db.collection("person").findOne({ _id: personOf(ctx.actor)! });
      return await ask("partner.payee", {
        ...input,
        ...(typeof me?.email === "string" ? { email: me.email } : {}),
        back: "/org?tab=partner",
      });
    },
  }),
});

/** What an org's runtime is given of the directory: `dir`, the directory's runtime, and the org. */
export function directoryMember(
  dir: Pick<Runtime, "call" | "query" | "describe">,
  org: Pick<OrgInfo, "id" | "name" | "kind">,
): Feature {
  const resources = dir.describe().resources;
  const hosts = resources.hosts as HostsSettings | undefined;
  const base = baseOf(org.id);
  const ask = <R = unknown>(action: string, input: Record<string, unknown> = {}) =>
    dir.call<R>(action, { org: org.id, ...input });
  return defineFeature({
    name: "directory-member",
    // Its `/enter` starts identity's session, and sets identity's cookie.
    requires: ["identity"],
    routes: { [HANDOFF]: enterRoute(resources, org) },
    actions: asPartner(ask, () => dir.query<boolean>("partner.has", { org: org.id })),
    resources: {
      org: { id: org.id, name: org.name, kind: org.kind, base },
      cookies: { names: { session: sessionOf(org.id) }, suffix: `_${org.id}` },
      ...(hosts ? { hosts } : {}),
      directory: {
        invite: (invite: { email: string; role: string; by: string; from?: string }) =>
          ask("invite.send", invite).then(() => {}),
        invites: () => ask<{ invites: unknown[] }>("invite.org").then((r) => r.invites),
        cancel: (email: string) => ask("invite.cancel", { email }).then(() => {}),
        leave: (person: string) => ask("org.leave", { person }).then(() => {}),
        rename: (name: string) =>
          ask("org.rename", { name }).then(() => forget(resources, { org: org.id })),
        /**
         * Makes a host the org's: its requests are its routes' by host (a
         * preview's), or, with a `target`, the front sends them there (an
         * app's service). Refused for the app's own hosts, and another org's.
         */
        claimHost: async (host: string, claim: { target?: string } = {}) => {
          const name = plainHost(host);
          if (ownHost(hosts, name)) throw forbidden(`${name} is the app's own`);
          await ask("host.claim", {
            host: name,
            ...(claim.target ? { target: claim.target } : {}),
          });
          forget(resources, { host: name });
        },
        /** The host is no longer the org's. */
        releaseHost: async (host: string) => {
          const name = plainHost(host);
          await ask("host.release", { host: name });
          forget(resources, { host: name });
        },
        /**
         * Makes a name the org's: a host's first label, on every domain
         * (`shop` for `shop.pairz.app` and `shop.copilotz.app`), its requests
         * its routes' by host; one across the whole app. Refused when it's
         * another org's.
         */
        claimName: async (name: string, claim: { preview?: string } = {}) => {
          await ask("host.claim", {
            host: `${name}.*`,
            ...(claim.preview ? { preview: claim.preview } : {}),
          });
          forget(resources, { name });
        },
        /** The name is no longer the org's. */
        releaseName: async (name: string) => {
          await ask("host.release", { host: `${name}.*` });
          forget(resources, { name });
        },
        /** Whether the org may claim a name: nobody's, or its own already. */
        nameFree: (name: string) =>
          ask<{ free: boolean }>("host.free", { host: `${name}.*` }).then((r) => r.free),
        /**
         * The partner whose link brought this org (its name, title, default plugin, approved
         * plugins and terms), or null. Asked of the directory each time, never kept, so a
         * payment goes by the terms as they stand. Its terms are for the app's own code: an
         * Action that answers people leaves them out.
         */
        partner: (): Promise<OrgPartner | null> =>
          dir.query<OrgInfo | null>("org.info", { org: org.id }).then((o) => o?.partner ?? null),
        /**
         * Whether an exact version of a plugin is approved, to set prices: asked each time, since
         * an approval may be taken back.
         */
        pluginApproved: ({ plugin, version, hash }: ExactPlugin) =>
          dir.query<boolean>("pluginVersion.approved", { plugin, version, hash }),
        /**
         * The MCP registry's servers with these words, from the directory's copy of its list,
         * where the app keeps one.
         */
        ...(settingsOf({ resources }).mcpRegistry
          ? {
            mcpServers: (words: string) => dir.call("mcpListing.search", { words }),
            /** Which of these servers the registry took down. */
            mcpGone: (names: string[]) => dir.call<string[]>("mcpListing.gone", { names }),
          }
          : {}),
        /** A gift code's credits, for this org. */
        claimCode: (code: string, person: string) =>
          ask<{ id: string; amount: number; expires?: string; note?: string }>("code.claim", {
            code,
            person,
          }),
      },
    },
  });
}
