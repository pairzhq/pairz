# @pairz/plugins

Things that go together (a skill, agents, a board, routines, what using them costs), installed in a
space in one step, for [Pairz](https://github.com/pairzhq/pairz): one feature beside its `chat` and
`spaces`.

```sh
npm install @pairz/plugins pairz          # Node 24+, Bun
deno add jsr:@pairz/plugins jsr:@pairz/pairz
```

It goes with Pairz at the same version (they're released together): `@pairz/plugins@x.y.z` with
`pairz@x.y.z`.

```ts
import { plugins } from "@pairz/plugins";
import { readPlugin } from "@pairz/plugins/folder";

const reviews = await readPlugin(new URL("./plugins/reviews/", import.meta.url));

const app = defineFeature({ name: "app", resources: { plugins: { reviews } } });
const runtime = await createRuntime({
  store,
  features: [models, chat, ...access, skills, routines, team, boards, plugins, app],
});
```

```ts
// In the browser, beside the web shell's and spaces' front ends:
import { pluginsWeb } from "@pairz/plugins/web";
```

| Import                    | What it has                                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `@pairz/plugins`          | `plugins`, and all the contract has                                                                                          |
| `@pairz/plugins/folder`   | `readPlugin(folder)`: a plugin from a folder on this machine                                                                 |
| `@pairz/plugins/web`      | `pluginsWeb` (a space's Toolbox → Plugins, the org's page, starting a new space with one, the welcome's step), `pluginsPtBr` |
| `@pairz/plugins/contract` | `pluginOf`, `check`, `appOf`, `MANIFEST`, and its shapes (`Plugin`, `Install`…)                                              |

A plugin is a folder of text, so making one takes no code, and an app writes none for any one of
them. [Plugins](https://github.com/pairzhq/pairz/blob/main/docs/guides/plugins.md) has the format;
[examples/plugins](https://github.com/pairzhq/pairz/tree/main/examples/plugins) has a whole one, and
an app that offers it.

- **What a plugin may bring follows what the app has:** agents with `@pairz/team`, boards with
  `@pairz/work`, skills, routines and integrations with Pairz's features. One that needs what isn't
  there says so, and isn't installed.
- **`plugin.install`** `{ plugin, space, running? }`, for those who manage the space. It makes each
  part with the Action that person would call by hand, so a plugin never does more than they could.
  Everything wrong with it is said together, before anything is made. One that stops halfway goes on
  when it's run again, and makes no part twice. Routines arrive paused, unless `running`.
- **`plugin.update`** `{ plugin, space, confirm?, take? }` brings one to the version the app offers
  now. What nobody changed is replaced; what someone did stays, and `take` swaps it for the plugin's
  own. A version that reaches or charges more is refused (`needs_confirm`) until `confirm` names it.
- **`plugin.remove`** `{ plugin, space, discard? }` takes away what it added, prices first. Boards,
  cards, documents and chats stay, and so does an agent or a skill someone changed, unless `discard`
  names it. Installed again, it finds its boards.
- **In `*`, for the whole org,** by its owners and admins: its skills and integrations are kept
  once, and its agents, with the app's it `uses`, work in every space and join new ones. Each space
  then turns it on for a board, routines and prices of its own, and `plugin.update` and
  `plugin.remove` in `*` cover them all.
- **What a new org starts with:** `pluginDefaults: { org: "reviews" }` names it, a partner's link
  says another, and it's installed by itself as the org first opens. `plugin.adopt`, in an app's
  `upgrades`, gives the orgs from before an app's own agents as a plugin.
- **From outside:** with `pluginImports: {}` in its resources, an app lets those who manage a space
  bring a plugin, a skill or an MCP server from GitHub or the MCP registry (`plugin.import`). It
  waits until an owner or admin of the org has read that exact copy and approved it
  (`plugin.approve`), and is then installed like any other. It never has prices, and its agents
  reach only its own servers, by the tools somebody named.
  [How it works](https://github.com/pairzhq/pairz/blob/main/docs/guides/plugins.md#from-outside).
- **`plugin.list`** `{ space }` and **`plugin.get`** `{ plugin, space }`, for whoever reads the
  space: what there is, what each adds, reaches and charges, and where it stands there.
- **Prices** are rules the usage feature keeps (`priceRule`) and the runtime applies as each event
  is saved: a card finished takes $5, an agent's AI is free. Only an install writes them. A plugin
  the app doesn't offer itself may have them only when the platform approved that exact version
  (`resources.directory.pluginApproved`). A board's column or field that a price reads isn't taken
  off without asking, where the app has boards.
- **The record,** in the collection `pluginInstall`: the version, a hash of its files, who installed
  it, what they said yes to, and each part's id and hash. It's read where its space is read, and
  only these Actions write it.

Its front end's words are `plugins.<key>`: see
[WORDS.md](https://github.com/pairzhq/pairz/blob/main/packages/plugins/WORDS.md).
