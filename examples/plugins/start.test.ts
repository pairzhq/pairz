/**
 * What an org starts with, on every store: the app's default plugin, made of
 * agents the app has in code, which every space has from the first; an org
 * from before given the same plugin as it is, the agents it took off still
 * off, and nothing else of it changed; an install cut short that goes on; and,
 * with the directory, a partner's plugin in the orgs its link brings.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Feature,
  manualClock,
  type Runtime,
  type Store,
} from "../../runtime/mod.ts";
import { chat } from "../../features/chat/mod.ts";
import { contacts } from "../../features/contacts/mod.ts";
import { devSignIn } from "../../features/dev-sign-in/mod.ts";
import { identity } from "../../features/identity/mod.ts";
import { type LlmAdapter, models } from "../../features/models/mod.ts";
import { routines } from "../../features/routines/mod.ts";
import { skills } from "../../features/skills/mod.ts";
import { spaces } from "../../features/spaces/mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { postgresStore } from "../../stores/sql/postgres/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { env, tempFile, temporary, test, testClient } from "../../testing/mod.ts";
import { listen } from "../../hosts/web/node/mod.ts";
import {
  type Install,
  type Listed,
  pluginOf,
  plugins,
  type Shown,
  type Started,
} from "../../packages/plugins/mod.ts";
import { team } from "../../packages/team/mod.ts";
import { browser, served } from "../../packages/directory/features/directory/tests/orgs-served.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
/** A store that's opened again with what it had, each time it's asked for; the `last` time, it goes. */
const stores: Record<string, () => (last?: boolean) => Store | Promise<Store>> = {
  memory: () => {
    const store = memoryStore();
    return () => store;
  },
  sqlite: () => {
    const path = tempFile(".sqlite");
    return () => sqliteStore({ path });
  },
  ...(POSTGRES
    ? {
      postgres: () => {
        const schema = `p_${crypto.randomUUID().slice(0, 8)}`;
        return (last) => {
          const store = postgresStore({ url: POSTGRES, schema });
          return last ? temporary(store) : store;
        };
      },
    }
    : {}),
};

const ana: Actor = { kind: "person", id: "ana" };
const bob: Actor = { kind: "person", id: "bob" };

/** Each agent answers with its name and the prompt it was sent. */
let prompts: string[] = [];
const says: LlmAdapter = {
  async *generate({ instructions }) {
    prompts.push(instructions ?? "");
    yield { type: "text", text: (instructions ?? "").split("\n")[0] };
  },
};

const folder = (manifest: Record<string, unknown>, files: Record<string, string> = {}) =>
  pluginOf({
    "plugin.json": JSON.stringify({ format: 1, version: "1.0.0", where: ["org"], ...manifest }),
    ...files,
  });

/** The app's own team, as a plugin: agents it has in code. */
const crew = folder({
  name: "crew",
  title: "Crew",
  description: "Leads, builds and checks.",
  where: ["org", "space"],
  uses: ["zoe", "abe", "kit"],
  answers: "zoe",
  start: "Tell {{agent.zoe}} what you want done.",
});
/** A partner's, for the whole org: one of the app's agents. */
const solo = folder({ name: "solo", title: "Solo", uses: ["kit"], answers: "kit" });
/** A partner's, for a space: an agent of its own. */
const garden = folder({
  name: "garden",
  title: "Garden",
  where: ["space"],
  agents: ["fern"],
  answers: "fern",
  start: "Tell {{agent.fern}} what you grow.",
  routines: [{
    name: "Watering",
    schedule: { kind: "weekly", days: [1], time: "09:00", timezone: "UTC" },
    agent: "fern",
    text: "Say what to water.",
  }],
}, { "agents/fern.md": "---\nname: Fern\ndescription: Knows plants.\n---\n\nI garden." });

const agent = (name: string, more: Record<string, unknown> = {}) => ({
  name,
  instructions: `I am ${name}.`,
  description: `Ask ${name}.`,
  model: "s/one",
  tools: ["send_message"],
  ...more,
});

/** The app, at a release: its three agents its defaults, or a plugin's. */
const appOf = (byPlugin: boolean, more: Partial<Feature> = {}) =>
  defineFeature({
    name: "app",
    ...more,
    adapters: { llm: { s: says } },
    resources: {
      shared: { thread: {}, message: {} },
      provider: { s: { adapter: "s" } },
      agents: Object.fromEntries(
        [["zoe", "Zoe"], ["abe", "Abe"], ["kit", "Kit"]].map((
          [id, name],
        ) => [id, agent(name, { default: !byPlugin })]),
      ),
      ...(byPlugin ? { plugins: { crew, solo, garden }, pluginDefaults: { org: "crew" } } : {}),
      ...more.resources,
    },
  });
const base = [models, chat, spaces, identity, contacts, skills, routines, team];
/** The release before plugins, and the one that makes the app's team one. */
const BEFORE = [...base, appOf(false)];
const AFTER = [...base, plugins, appOf(true, { upgrades: ["plugin.adopt"] })];

const reading = defineFeature({
  name: "reading",
  actions: {
    "test.all": {
      input: { type: "object", properties: { collection: { type: "string" } } },
      record: false,
      run: (ctx, { collection }: { collection: string }) => ctx.db.collection(collection).find({}),
    },
  },
});
type Row = Record<string, unknown> & { _id: string };
const all = (rt: Runtime, collection: string) => rt.call<Row[]>("test.all", { collection });

const open = async (store: Store | Promise<Store>, features: Feature[], later = 0) =>
  await createRuntime({
    store: await store,
    features: [...features, reading],
    ...(later ? { clock: manualClock(Date.now() + later) } : {}),
  });

const spaceOf = async (rt: Runtime, by: Actor, name = "Launch") =>
  (await rt.call<{ space: string }>("space.create", { name }, { actor: by })).space;
const personal = async (rt: Runtime, by: Actor) =>
  (await rt.call<{ space: string }>("space.personal", {}, { actor: by })).space;
const roster = (rt: Runtime, space: string) =>
  rt.call<{ agents: string[]; default?: string }>("space.roster", { space });
const record = async (rt: Runtime) =>
  (await all(rt, "pluginInstall") as unknown as Install[]).map((
    { _id, state, team, space, by },
  ) => ({ _id, state, team, space, by }));
const until = async (done: () => Promise<boolean>) => {
  for (let i = 0; i < 200 && !await done(); i++) await new Promise((r) => setTimeout(r, 25));
  assert(await done(), "it never came");
};
const started = (rt: Runtime, by: Actor, place?: string) =>
  rt.query<Started>("pluginStart.mine", place ? { in: place } : {}, { actor: by });

const EVERYONE = { agents: ["abe", "kit", "zoe"], default: "zoe" };
const TEAM = [{ agent: "zoe" }, { agent: "abe" }, { agent: "kit" }];

/** These features, where a space nobody works in is there before the plugin's record. */
const early = (features: Feature[]) =>
  features.map((feature): Feature => {
    const start = feature.actions?.["plugin.start"];
    return !start ? feature : {
      ...feature,
      actions: {
        ...feature.actions,
        "plugin.start": {
          ...start,
          run: async (ctx, input) => {
            const all = ctx.db.collection("space");
            if (!await all.findOne({ _id: "early" })) {
              await all.insertOne({ _id: "early", name: "Early", kind: "shared" });
            }
            return await start.run(ctx, input);
          },
        },
      },
    };
  });

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: a new org starts with the app's default plugin, once; its team is everywhere`, async () => {
    const store = make();
    let rt = await open(store(), AFTER);
    try {
      await until(async () => (await record(rt))[0]?.state === "installed");
      assertEquals(await record(rt), [
        { _id: "crew@org", state: "installed", team: TEAM, space: "*", by: "system" },
      ]);
      await rt.call("org.join", { person: "ana", role: "owner" });
      await rt.call("org.join", { person: "bob" });
      const mine = await personal(rt, ana);
      const launch = await spaceOf(rt, bob);
      assertEquals([await roster(rt, mine), await roster(rt, launch)], [EVERYONE, EVERYONE]);

      // Anyone's told who came with it and what to do first.
      const told = await started(rt, bob, launch);
      assertEquals(told.plugins, [{
        plugin: "crew",
        title: "Crew",
        description: "Leads, builds and checks.",
        state: "installed",
        agents: [["zoe", "Zoe"], ["abe", "Abe"], ["kit", "Kit"]].map(([id, name]) => ({
          id,
          name,
          description: `Ask ${name}.`,
        })),
        start: "Tell zoe what you want done.",
      }]);
      assertEquals(told.others, [{ plugin: "garden", title: "Garden" }]);
      // The space says it's the org's, and it isn't installed there again.
      const { plugins: list } = await rt.call<{ plugins: Listed[] }>("plugin.list", {
        space: launch,
      }, { actor: bob });
      assertEquals(
        list.map((one) => [one.plugin, one.state, one.everywhere]),
        [["crew", "installed", true], ["garden", "offered", undefined]],
      );
      const shown = await rt.call<Shown>("plugin.get", { plugin: "crew", space: launch }, {
        actor: bob,
      });
      assertEquals([shown.state, shown.everywhere, shown.answers], [
        "installed",
        true,
        { id: "zoe", name: "Zoe" },
      ]);
      const twice = await rt.call("plugin.install", { plugin: "crew", space: launch }, {
        actor: bob,
      }).catch((error) => error as Error);
      assertStringIncludes((twice as Error).message, "installed for the whole org already");
    } finally {
      await rt.close();
    }
    // Opened again: nothing more.
    rt = await open(store(true), AFTER);
    try {
      await rt.idle();
      assertEquals((await record(rt)).length, 1);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: who runs the org takes a plugin's agent off its team and back, on the record`, async () => {
    const rt = await open(make()(true), AFTER);
    try {
      await until(async () => (await record(rt))[0]?.state === "installed");
      await rt.call("org.join", { person: "ana", role: "owner" });
      await rt.call("org.join", { person: "bob" });
      const launch = await spaceOf(rt, ana);
      const refused = await rt.call("agent.delete", { agent: "abe" }, { actor: bob })
        .catch((error) => (error as { code?: string }).code);
      assertEquals(refused, "forbidden");
      const alone = await rt.call("plugin.team", { agent: "abe", off: true }, { actor: ana })
        .catch((error) => (error as { code?: string }).code);
      assertEquals(alone, "forbidden", "only through the team's own Actions");

      await rt.call("agent.delete", { agent: "zoe" }, { actor: ana });
      assertEquals((await record(rt))[0].team, [{ agent: "zoe", off: true }, ...TEAM.slice(1)]);
      assertEquals(await all(rt, "agent"), [], "said in one place");
      const later = await spaceOf(rt, bob, "Later");
      for (const space of [launch, later]) {
        assertEquals(await roster(rt, space), { agents: ["abe", "kit"], default: "abe" });
      }
      type TeamPage = { agents: { id: string; kind: string; off?: true }[] };
      const page = async () =>
        (await rt.query<TeamPage>("agent.team", {}, { actor: bob })).agents
          .map(({ id, kind, off }) => [id, kind, off ?? false]);
      assertEquals(await page(), [
        ["zoe", "app", true],
        ["abe", "app", false],
        ["kit", "app", false],
      ]);
      assertEquals((await started(rt, bob)).plugins[0].agents.map((a) => a.id), ["abe", "kit"]);

      await rt.call("agent.restore", { agent: "zoe" }, { actor: ana });
      assertEquals((await record(rt))[0].team, TEAM);
      assertEquals((await roster(rt, launch)).agents, EVERYONE.agents);
      assertEquals(await roster(rt, await spaceOf(rt, bob, "Latest")), EVERYONE);
      // The org's own version of it goes, and it works where it did.
      await rt.call("agent.update", { agent: "abe", description: "Ours." }, { actor: ana });
      await rt.call("agent.reset", { agent: "abe" }, { actor: ana });
      await rt.idle();
      assertEquals((await roster(rt, launch)).agents, EVERYONE.agents);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: an org from before keeps the same agents, and has the plugin without those it took off`, async () => {
    const store = make();
    let rt = await open(store(), BEFORE);
    let launch: string, mine: string, thread: string;
    const seen = async () => ({
      spaces: await all(rt, "space"),
      members: await all(rt, "member"),
      threads: await all(rt, "thread"),
      messages: await all(rt, "message"),
    });
    let was: Awaited<ReturnType<typeof seen>>;
    try {
      await rt.call("org.join", { person: "ana", role: "owner" });
      mine = await personal(rt, ana);
      launch = await spaceOf(rt, ana);
      thread = (await rt.call<{ thread: string }>("chat.send", { in: launch, text: "@abe hi" }, {
        actor: ana,
      })).thread;
      await rt.idle();
      await rt.call("agent.update", { agent: "abe", description: "Ours." }, { actor: ana });
      await rt.call("agent.delete", { agent: "kit" }, { actor: ana });
      was = await seen();
    } finally {
      await rt.close();
    }

    rt = await open(store(), AFTER);
    try {
      await rt.idle();
      const team = [...TEAM.slice(0, 2), { agent: "kit", off: true }];
      assertEquals(await record(rt), [
        { _id: "crew@org", state: "installed", team, space: "*", by: "system" },
      ]);
      assertEquals(await seen(), was, "not a space, a member, a chat or a message changed");
      const kept = await all(rt, "agent");
      assertEquals(
        kept.map((doc) => [doc._id, doc.description, doc.off]).sort(),
        [["abe", "Ours.", undefined], ["kit", "Ask Kit.", undefined]],
      );
      const now = { agents: ["abe", "zoe"], default: "zoe" };
      assertEquals([await roster(rt, launch), await roster(rt, mine)], [now, now]);
      assertEquals(await roster(rt, await spaceOf(rt, ana, "New")), now);
      // Abe answers in the chat it was in, as the org has it.
      prompts = [];
      await rt.call("chat.send", { thread, text: "@abe again" }, { actor: ana });
      await rt.idle();
      assertStringIncludes(prompts.at(-1)!, "You are Abe, called abe");
      // Off the team, it's nobody to ask in the chat it spoke in, either.
      await rt.call("agent.delete", { agent: "abe" }, { actor: ana });
      prompts = [];
      await rt.call("chat.send", { thread, text: "@zoe and you?" }, { actor: ana });
      await rt.idle();
      assertStringIncludes(prompts.at(-1)!, "You are Zoe, called zoe");
      assert(!prompts.at(-1)!.includes("called abe"), prompts.at(-1));
      await rt.call("agent.restore", { agent: "abe" }, { actor: ana });
      await rt.call("agent.restore", { agent: "kit" }, { actor: ana });
      assertEquals(await roster(rt, launch), EVERYONE);
    } finally {
      await rt.close();
    }
    // The upgrade ran once.
    rt = await open(store(true), AFTER);
    try {
      assertEquals((await record(rt))[0].team, TEAM);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: one it took off stays off while the app still brings its agents by itself`, async () => {
    const store = make();
    let rt = await open(store(), BEFORE);
    await rt.call("org.join", { person: "ana", role: "owner" });
    await rt.call("agent.delete", { agent: "kit" }, { actor: ana });
    await rt.close();
    const both = appOf(false, {
      upgrades: ["plugin.adopt"],
      resources: { plugins: { crew }, pluginDefaults: { org: "crew" } },
    });
    rt = await open(store(true), [...base, plugins, both]);
    try {
      await rt.idle();
      assertEquals((await record(rt))[0].team!.filter((one) => one.off), [{
        agent: "kit",
        off: true,
      }]);
      assertEquals((await roster(rt, await spaceOf(rt, ana))).agents, ["abe", "zoe"]);
      await rt.call("agent.restore", { agent: "kit" }, { actor: ana });
      assertEquals(await roster(rt, await spaceOf(rt, ana, "Next")), EVERYONE);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: an org from before gets no default by accident`, async () => {
    const store = make();
    let rt = await open(store(), BEFORE);
    await rt.call("org.join", { person: "ana", role: "owner" });
    const launch = await spaceOf(rt, ana);
    await rt.close();
    // The app adds plugins, and a default, without giving it to those it has.
    rt = await open(store(true), [...base, plugins, appOf(true)]);
    try {
      await rt.idle();
      await spaceOf(rt, ana, "New");
      await rt.idle();
      assertEquals(await record(rt), []);
      assertEquals(await roster(rt, launch), EVERYONE);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: a start cut short goes on as the org opens again, with what it chose`, async () => {
    // Stops at each member seated, of the spaces there are by then.
    for (const at of [1, 2, 3]) {
      const store = make();
      let seen = 0;
      const stopping = AFTER.map((feature): Feature =>
        feature.name !== "spaces" ? feature : {
          ...feature,
          actions: {
            ...feature.actions,
            "member.set": {
              ...feature.actions!["member.set"],
              run: async (ctx, input) => {
                if (++seen >= at) throw new Error("the power went");
                return await feature.actions!["member.set"].run(ctx, input);
              },
            },
          },
        }
      );
      let rt = await open(store(), early(stopping));
      await until(async () => seen >= at);
      await until(async () => !!(await all(rt, "pluginInstall"))[0]?.problem);
      assertEquals((await record(rt))[0].state, "installing");
      await rt.close();
      // Another default meanwhile: it goes on with the one it chose.
      rt = await open(store(true), [
        ...AFTER,
        defineFeature({ name: "later", resources: { pluginDefaults: { org: "solo" } } }),
      ], 60_000);
      try {
        await until(async () => (await record(rt))[0]?.state === "installed");
        assertEquals((await record(rt)).map((one) => one._id), ["crew@org"]);
        assertEquals(await roster(rt, "early"), EVERYONE);
      } finally {
        await rt.close();
      }
    }
  });
}

/** An app of many orgs, with partners: Lee's plugin for the whole org, Kay's for a space. */
async function withPartners() {
  const app = await served({
    resources: { directory: { partners: { terms: { percent: 10 } } } },
    features: () => [models, chat, skills, routines, team, plugins, appOf(true), reading],
  });
  const partner = async (name: string, plugin: string, version?: string) => {
    const { org } = await app.dir.call<{ org: string }>("org.create", { name, by: name });
    await app.dir.call("partner.create", {
      partner: name,
      org,
      title: `${name}'s studio`,
      plugin,
      plugins: [{ name: plugin, ...(version ? { version } : {}) }],
    });
  };
  await partner("lee", "solo", "1.0.0");
  await partner("kay", "garden");
  await partner("old", "solo", "0.9.0");
  await partner("odd", "elsewhere");
  return app;
}

/** An org as someone in it finds it, once what it starts with is there: who's in their Personal space. */
async function opened(app: Awaited<ReturnType<typeof withPartners>>, org: string, who: string) {
  const rt = (await app.orgs.get(org))!;
  const actor: Actor = { kind: "person", id: who };
  const mine = await personal(rt, actor);
  await until(async () => !!(await all(rt, "pluginStart"))[0]?.done);
  await rt.idle();
  return {
    rt,
    actor,
    mine,
    team: await roster(rt, mine),
    plugins: (await record(rt)).map((one) => one._id),
  };
}

test("a new person and a new team org from a partner's link both open with that partner's plugin", async () => {
  const app = await withPartners();
  try {
    const browsing = browser(app.dir);
    await browsing.page("/join/lee");
    const personalOrg = (await browsing.signIn("ana@example.com"))!;
    const teamOrg = (await (await browsing.send("POST", "/orgs", { name: "Acme" })).json()).org.id;
    for (const org of [personalOrg, teamOrg]) {
      const { rt, actor, mine, team, plugins } = await opened(app, org, "ana@example.com");
      assertEquals(plugins, ["solo@org"]);
      assertEquals(team, { agents: ["kit"], default: "kit" });
      const told = await started(rt, actor, mine);
      assertEquals(told.plugins.map((one) => [one.plugin, one.from, one.agents.map((a) => a.id)]), [
        ["solo", "lee's studio", ["kit"]],
      ]);
      assert(!JSON.stringify(told).includes("percent"), "never the partner's terms");
      // The app's own is offered beside it, to add later.
      assertEquals(told.others.map((one) => one.plugin), ["crew", "garden"]);
      // Kit answers, and no prompt names an agent who isn't there.
      prompts = [];
      const { thread } = await rt.call<{ thread: string }>("chat.send", { in: mine, text: "Hi" }, {
        actor,
      });
      await rt.idle();
      const said = await rt.query<{ from: string }[]>("message.history", { thread }, { actor });
      assertEquals(said.map((m) => m.from), ["ana@example.com", "kit"]);
      assert(prompts.length > 0);
      for (const prompt of prompts) assert(!/zoe|abe\b/i.test(prompt), prompt);
    }
  } finally {
    await app.close();
  }
});

test("a partner's plugin for a space goes in the first one, whose person has its agent answer them", async () => {
  const app = await withPartners();
  try {
    const browsing = browser(app.dir);
    await browsing.page("/join/kay");
    const org = (await browsing.signIn("ana@example.com"))!;
    const { rt, actor, mine, team, plugins } = await opened(app, org, "ana@example.com");
    // It's only for a space, so the app's own team comes beside it, for every other.
    assertEquals(plugins, ["crew@org", `garden@${mine}`]);
    assertEquals(team, { agents: ["abe", "kit", "zoe", "fern"], default: "fern" });
    assertEquals((await record(rt)).map(({ by }) => by), ["system", "person:ana@example.com"]);
    // Its routine is hers, and on: nobody was there to say whether it should be.
    const [routine] = await all(rt, "routine");
    assertEquals([routine.by, !!routine.paused], ["ana@example.com", false]);
    const told = await started(rt, actor, mine);
    assertEquals(told.plugins.map((one) => [one.plugin, one.from, one.start]), [
      ["garden", "kay's studio", "Tell fern what you grow."],
      ["crew", undefined, "Tell zoe what you want done."],
    ]);
    // Someone else in the org doesn't read her Personal space, so isn't told of it.
    await rt.call("org.join", { person: "bob" });
    assertEquals((await started(rt, bob)).plugins.map((one) => one.plugin), ["crew"]);
    // Another space, his or hers, has someone to answer too.
    assertEquals(await roster(rt, await personal(rt, bob)), EVERYONE);
    const next = await spaceOf(rt, actor);
    assertEquals(await roster(rt, next), EVERYONE);
    // One given a plugin has its agent answer.
    await rt.call("plugin.install", { plugin: "garden", space: next, answers: true }, { actor });
    assertEquals((await roster(rt, next)).default, "fern-2");
    const { thread } = await rt.call<{ thread: string }>("chat.send", { in: next, text: "Hi" }, {
      actor,
    });
    await rt.idle();
    const said = await rt.query<{ from: string }[]>("message.history", { thread }, { actor });
    assertEquals(said.map((m) => m.from), ["ana@example.com", "fern-2"]);
  } finally {
    await app.close();
  }
});

test("with no partner, an unknown link, or a plugin not approved for them, it's the app's; an invitation changes nothing", async () => {
  const app = await withPartners();
  try {
    // Nobody's link; another version than the one approved; one the app doesn't offer.
    for (const link of [undefined, "nobody", "old", "odd"]) {
      const browsing = browser(app.dir);
      if (link) await browsing.page(`/join/${link}`);
      const who = `${link ?? "none"}@example.com`;
      const org = (await browsing.signIn(who))!;
      const { plugins, team } = await opened(app, org, who);
      assertEquals([plugins, team], [["crew@org"], EVERYONE], `${link}`);
    }
    // Invited to an org, with a partner's link followed: the org is as it was.
    const { org } = await app.dir.call<{ org: string }>("org.create", { name: "Acme", by: "z" });
    const before = await opened(app, org, "z");
    const email = "bob@example.com";
    await app.dir.call("invite.send", { org, email, role: "member", by: "z" });
    const bobs = browser(app.dir);
    await bobs.signIn(email);
    await bobs.page("/join/lee");
    const { invites } = await (await bobs.send("GET", "/orgs")).json();
    await bobs.send("POST", "/orgs/invites/answer", { invite: invites[0].id, accept: true });
    const after = await opened(app, org, email);
    assertEquals([after.plugins, after.team], [before.plugins, EVERYONE]);
  } finally {
    await app.close();
  }
});

test("a space started with a plugin has the agent it says answer its new chats", async () => {
  const rt = await open(memoryStore(), [
    ...base,
    plugins,
    appOf(false, {
      resources: { plugins: { garden } },
    }),
  ]);
  try {
    const space = await spaceOf(rt, ana);
    assertEquals(await roster(rt, space), EVERYONE);
    await rt.call("plugin.install", { plugin: "garden", space, answers: true }, { actor: ana });
    assertEquals((await roster(rt, space)).default, "fern");
    // From the Toolbox, who answers stays as it was.
    const other = await spaceOf(rt, ana, "Other");
    await rt.call("plugin.install", { plugin: "garden", space: other }, { actor: ana });
    assertEquals((await roster(rt, other)).default, "zoe");
    // Only those who run the org install for all of it, and only what the whole org takes.
    const of = (promise: Promise<unknown>) =>
      promise.then(() => "done", (error) => (error as { code?: string }).code);
    assertEquals(
      await of(rt.call("plugin.install", { plugin: "garden", space: "*" }, { actor: ana })),
      "forbidden",
    );
    await rt.call("org.join", { person: "ana", role: "owner" });
    assertEquals(
      await of(rt.call("plugin.install", { plugin: "garden", space: "*" }, { actor: ana })),
      "not_found",
    );
  } finally {
    await rt.close();
  }
});

test("a default the app doesn't offer stops it from starting", async () => {
  const wrong = defineFeature({
    name: "wrong",
    resources: { pluginDefaults: { org: "nothing" } },
  });
  const error = await open(memoryStore(), [...base, plugins, appOf(true), wrong])
    .then(() => undefined, (e: Error) => e);
  assertStringIncludes(error!.message, 'pluginDefaults.org is "nothing"');
});

test("the page never waits for it, and shows it arrive", async () => {
  // Its agents join the space there is only once they're let.
  let goOn = () => {};
  const held = new Promise<void>((resolve) => goOn = resolve);
  const { "member.set": seat } = spaces.actions!;
  const slow = [...base, plugins, appOf(true)].map((feature): Feature =>
    feature.name !== "spaces" ? feature : {
      ...feature,
      actions: {
        ...feature.actions,
        "member.set": {
          ...seat,
          run: async (ctx, input) => (await held, await seat.run(ctx, input)),
        },
      },
    }
  );
  const rt = await createRuntime({
    store: memoryStore(),
    features: [...early(slow), devSignIn, reading],
    testMode: true,
  });
  const server = await listen(rt.fetch);
  const front = defineFeature({
    name: "front",
    views: {
      began: (_, ctx) => ctx.db.collection("pluginStart").query<Started>("mine", {}).value,
    },
  });
  const page = testClient(server.url.href, { features: [front] });
  try {
    await page.signIn({ name: "Ana" });
    const { space } = await page.call<{ space: string }>("space.personal", {});
    const shown = page.observe<Started | undefined>("began");
    await shown.until((now) => now?.plugins[0]?.state === "installing");
    goOn();
    const now = await shown.until((now) => now?.plugins[0]?.state === "installed");
    assertEquals(now!.plugins[0].agents.map((one) => one.id), ["zoe", "abe", "kit"]);
    assertEquals(await roster(rt, space), EVERYONE);
    // What it started with is asked, never read as it's kept.
    const refused = await page.fetch("/api/collections/pluginStart");
    assert(refused.status >= 400, String(refused.status));
  } finally {
    await page.close();
    await server.shutdown();
    await rt.close();
  }
});
