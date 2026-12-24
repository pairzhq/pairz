/**
 * A plugin brought from outside, installed: its agents are held to less, for
 * good, and reach its own servers only, through an entry of their own even
 * where the space has that address already; it names nothing, charges
 * nothing, and one whose files were changed to ask for more isn't installed.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { defineFeature } from "../../runtime/mod.ts";
import { accounts } from "../../features/accounts/mod.ts";
import { tool } from "../../features/chat/mod.ts";
import { mcpClient } from "../../features/mcpClient/mod.ts";
import { usage } from "../../features/usage/mod.ts";
import { webTools } from "../../features/webTools/mod.ts";
import { test } from "../../testing/mod.ts";
import { folderOf } from "../../packages/plugins/features/plugins/lib/outside/folder.ts";
import {
  filesOf,
  outsidePlugin,
  type Source,
} from "../../packages/plugins/features/plugins/lib/outside/source.ts";
import { turned } from "../../packages/plugins/features/plugins/lib/outside/turned.ts";
import {
  ana,
  everything,
  failed,
  install,
  offering,
  reading,
  spaceOf,
  start,
  stopping,
  stores,
} from "./harness.ts";

const source: Source = {
  from: "github",
  repo: "acme/kit",
  path: "",
  id: 1,
  commit: "c".repeat(40),
  tree: "t",
};
const url = "https://tickets.example.com/mcp";
const made = await filesOf(
  await turned(folderOf("kit", {
    ".claude-plugin/plugin.json": JSON.stringify({ name: "kit", mcpServers: { tickets: { url } } }),
    "skills/triage/SKILL.md":
      "---\nname: triage\ndescription: Sorts\n---\n\nHi {{agent.name}}, {{agents}}.",
    "agents/mole.md": "---\nname: Mole\ntools: Bash\n---\n\nAsk {{agent.other}}.",
  })),
  source,
);
const { name } = JSON.parse(made["plugin.json"]);
/** The plugin, its files changed after. */
const kit = (manifest: Record<string, unknown> = {}, files: Record<string, string> = {}) =>
  outsidePlugin({
    ...made,
    ...files,
    "plugin.json": JSON.stringify({
      ...JSON.parse(made["plugin.json"]),
      integrations: [{ name: "tickets", url, tools: ["find"] }],
      ...manifest,
    }),
  });

const setting = defineFeature({
  name: "setting",
  resources: {
    mcpClient: { url: "https://app.example.com", key: "k".repeat(32) },
    tools: { shell: tool({ description: "Runs.", outside: false, run: () => "ran" }) },
  },
});
const all = [reading, accounts, webTools, mcpClient, usage, setting];

for (const [store, make] of Object.entries(stores)) {
  test(`${store}: its agents are from outside, with its own servers and no others`, async () => {
    const rt = await start(make()(), [...all, offering(kit())]);
    try {
      const space = await spaceOf(rt, ana);
      // The space has that address already, with every tool on.
      const { server: ours } = await rt.call<{ server: string }>("mcp.add", {
        name: "tickets",
        url,
        tools: ["*"],
        space,
      }, { actor: ana });
      const { parts } = await install(rt, space, { plugin: name });
      const its = parts.integrations!.tickets;
      assert(its !== ours);
      const servers = await everything(rt, "mcpServer");
      assertEquals(servers.find(({ _id }) => _id === its)!.tools, ["find"]);
      const [mole] = await everything(rt, "agent");
      assertEquals([mole.name, mole.outside, mole.integrations], ["Mole", true, [its]]);
      assertEquals([mole.tools, mole.instructions], [undefined, "Ask {{agent.other}}."]);
      const [skill] = await everything(rt, "skillFile");
      assertEquals(skill.text, "Hi {{agent.name}}, {{agents}}.");
      // Installed again, it makes nothing more.
      await install(rt, space, { plugin: name });
      assertEquals((await everything(rt, "mcpServer")).length, 2);
      await rt.call("plugin.remove", { plugin: name, space }, { actor: ana });
      assertEquals((await everything(rt, "mcpServer")).map(({ _id }) => _id), [ours]);
    } finally {
      await rt.close();
    }
  });
}

test("an install that stopped takes no agent someone made by hand for its own", async () => {
  // Its skill is there, and its agent was about to be.
  const stop = { at: 2, done: false, seen: 0 };
  const rt = await start(stores.memory()(), [...all, offering(kit())], stopping(stop));
  try {
    const space = await spaceOf(rt, ana);
    stop.seen = 0;
    await failed(install(rt, space, { plugin: name }));
    const given = { name: "Mole", instructions: "Mine.", in: space };
    const { agent } = await rt.call<{ agent: string }>("agent.create", given, { actor: ana });
    const { parts } = await install(rt, space, { plugin: name });
    const agents = await everything(rt, "agent");
    assertEquals(agents.map(({ _id, instructions, outside }) => [_id, instructions, outside]), [
      [agent, "Mine.", undefined],
      [parts.agents!.mole, "Ask {{agent.other}}.", true],
    ]);
  } finally {
    await rt.close();
  }
});

test("nor a server someone installed meanwhile, with tools nobody approved for it", async () => {
  let off = true;
  const add = mcpClient.actions!["mcp.add"]!;
  const run = (ctx: never, input: never) => {
    if (off) throw new Error("the power went");
    return add.run(ctx, input);
  };
  const flaky = { ...mcpClient, actions: { ...mcpClient.actions, "mcp.add": { ...add, run } } };
  const rt = await start(stores.memory()(), [
    ...all.map((one) => one === mcpClient ? flaky : one),
    offering(kit()),
  ]);
  try {
    const space = await spaceOf(rt, ana);
    await failed(install(rt, space, { plugin: name }));
    off = false;
    const given = { name: "tickets", url, tools: ["*"], space };
    const { server } = await rt.call<{ server: string }>("mcp.add", given, { actor: ana });
    const its = (await install(rt, space, { plugin: name })).parts.integrations!.tickets;
    assert(its !== server);
    const servers = await everything(rt, "mcpServer");
    assertEquals(servers.find(({ _id }) => _id === its)!.tools, ["find"]);
  } finally {
    await rt.close();
  }
});

test("one changed to charge, to act by itself, or to have more than it may isn't installed", async () => {
  const agent = "---\nname: Mole\ntools: shell\nmodel: fake/echo\n---\n\nHi.";
  const bad = kit({
    where: ["space", "org"],
    uses: ["assistant"],
    integrations: [{ name: "tickets", url, tools: ["*"] }],
    prices: [{ name: "ai", use: { "tags.agent": { $in: ["mole"] } }, price: 0 }],
    routines: [{
      name: "Daily",
      schedule: { kind: "daily", time: "09:00", timezone: "UTC" },
      tool: { name: "shell" },
    }],
  }, { "agents/mole.md": agent });
  const rt = await start(stores.memory()(), [...all, offering(bad)]);
  try {
    const space = await spaceOf(rt, ana);
    const { message } = await failed(install(rt, space, { plugin: name }));
    for (
      const why of [
        "prices: a plugin from outside has no prices",
        "routines: a plugin from outside brings no routines",
        "uses: a plugin from outside brings no uses",
        "where: a plugin from outside is for one space",
        "integrations[0].tools: each tool is approved by its name",
        `agents/mole.md: an agent from outside can't have "shell"`,
        "agents/mole.md: its model is the app's to choose",
      ]
    ) assertStringIncludes(message, why);
    for (const kind of ["agent", "skill", "mcpServer", "priceRule", "routine", "pluginInstall"]) {
      assertEquals((await everything(rt, kind)).length, 0, kind);
    }
  } finally {
    await rt.close();
  }
});
