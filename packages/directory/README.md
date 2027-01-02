# @pairz/directory

Many orgs behind one address, for [Pairz](https://github.com/pairzhq/pairz): who signs in, which
orgs each belongs to, invitations to orgs by email, where each org lives, the hosts orgs claimed,
partners whose links bring people, and platform staff. An app that serves one org doesn't need it.

```sh
npm install @pairz/directory pairz          # Node 24+, Bun
deno add jsr:@pairz/directory jsr:@pairz/pairz
```

It goes with Pairz at the same version (they're released together): `@pairz/directory@x.y.z` with
`pairz@x.y.z`.

The directory is a runtime of its own, in front of every org's: its `fetch` is the app's. It answers
what's its own (signing in, `/orgs`, its REST API for staff's console) and hands everything else,
sockets included, to the org's runtime, each opened when first used and closed when idle:

```ts
import { createRuntime, defineFeature, runtimes } from "pairz";
import { googleSignIn } from "pairz/features/google-sign-in";
import { identity } from "pairz/features/identity";
import { directory, directoryMember } from "@pairz/directory";

const dir = await createRuntime({
  store,
  features: [
    identity,
    googleSignIn,
    directory,
    defineFeature({
      name: "d",
      resources: { directory: { staff: ["you@example.com"], orgs, lobby } },
    }),
  ],
});
const orgs = runtimes(async (id, upgrading) => {
  const org = await dir.query("org.info", { org: id });
  return org &&
    await createRuntime({
      store: storeOf(org),
      features: [...app, directoryMember(dir, org)],
      upgrading, // Says why on the page people wait at, when a new release moves what's stored.
    });
});
Deno.serve(dir.fetch);
```

With `mcpRegistry: {}` among its settings, it keeps a copy of the MCP registry's list, read again
each hour, for the orgs' people to search as they bring a server from outside (`@pairz/plugins`).

In the browser, `directoryWeb` fills the web shell's `orgs` slot: the org switcher at the top of the
sidebar (on the rail, the sidebar folded, the org's face under the app's mark), going between orgs
and staff's console (`/console`). The org's page (`/org`) is spaces' (`spacesWeb`); an org that's a
partner has Partner in its Settings there. Without it, the shell has no switcher:

```ts
import { directoryWeb } from "@pairz/directory/web";

await web({ features: [webShell, chatWeb, spacesWeb, directoryWeb], root });
```

| Import                      | What it has                                                                                                                       |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `@pairz/directory`          | `directory`, and `directoryMember(dir, org)`, what each org's runtime gets of it                                                  |
| `@pairz/directory/web`      | `directoryWeb`, and the browser half: `useOrgs`, `enterOrg`, `createOrg`, `refreshOrgs`, `consoleOrgs`…                           |
| `@pairz/directory/contract` | what other features use of it, with no React and nothing of the web: `directoryMember`, `DirectorySettings`, `OrgInfo`, `OrgDoc`… |

Another feature's front end takes the browser half from `@pairz/directory/web`, and its server code
the rest from `@pairz/directory/contract`, which loads none of the browser's. Through 1.0.0-rc.97,
`@pairz/directory/contract` was the browser half;
[`themes-to-features.ts`](https://raw.githubusercontent.com/pairzhq/pairz/v1.0.0-rc.98/scripts/themes-to-features.ts)
moves an app's imports of it.

Its collections are `org`, `membership`, `invite`, `staff`, `orgHost`, `creditCode`, `partner`,
`partnerPayout`, `closedOrg` and `pluginVersion`; its cookies, `dir` (`__Host-dir`), `org`,
`s_<org>` and `partner`. The roles in an org (owner, admin, member, guest) are the spaces feature's,
in each org. Its front end's words keep the keys they had in the web shell (`shell.<key>`): see
[WORDS.md](https://github.com/pairzhq/pairz/blob/main/packages/directory/WORDS.md).

Through 1.0.0-rc.32 this was `directory` in `pairz/plugins/access`, its browser half in
`pairz/plugins/access/web`, and the switcher was the web shell's own. Its names (collections,
Actions, events, Views, routes, resources) are the same, so an app's data stays as it is: only its
imports change, and the page adds `directoryWeb`. See
[design/features.md](https://github.com/pairzhq/pairz/blob/main/design/features.md) and
[design/tenancy.md](https://github.com/pairzhq/pairz/blob/main/design/tenancy.md).

Staff's console (`/console`) calls the directory's Actions over its REST API, as the staff member
signed in (`org.list`, `org.suspend`, `org.rename`, `org.place`, `org.delete`, `code.list`,
`code.create`, `code.revoke`, `partner.list`, `partner.create`, `partner.change`, `partner.end`,
`payout.list`, `payout.approve`, `payout.check`, `payout.settle`, `pluginVersion.list`,
`pluginVersion.approve`, `pluginVersion.withdraw`); only an org's rows, as SQL, download from a
route (`GET /console/orgs/<id>/export`). Through 1.0.0-rc.97, `/console/orgs…` and `/console/codes…`
were routes that called those Actions as the system.

**Partners.** Staff make an org a partner, with a link, `/join/<name>`. The orgs made by whoever
follows it are that partner's for good, and each org's runtime can ask which partner brought it and
what it starts with. See
[Partners and their links](https://github.com/pairzhq/pairz/blob/main/docs/guides/many-orgs.md#partners-and-their-links).

**Paying partners.** With the app's settings (`directory.payouts`) and a way to add up what orgs
paid (`operations.shares`), the console's Payouts tab shows what each month pays each partner. Staff
approve the exact amounts, and each is paid once. A partner's own org gets a Partner tab: its link,
its customers counted, and what it earned. See
[Paying partners](https://github.com/pairzhq/pairz/blob/main/docs/guides/many-orgs.md#paying-partners).

**Plugin versions that may set prices.** Staff approve one exact version of a plugin at a time, by
the hash of its content. An org's runtime asks
`resources.directory.pluginApproved({ plugin,
version, hash })` before it takes a plugin's prices.
See
[Approving a plugin's prices](https://github.com/pairzhq/pairz/blob/main/docs/guides/many-orgs.md#approving-a-plugins-prices).

A limit: `org.place` and `org.delete` close the org's runtime, and forget what's cached of it, in
the process that runs them, so run the directory's executors in-process (not remote executors) when
staff move or delete orgs.
