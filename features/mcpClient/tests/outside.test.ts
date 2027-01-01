/**
 * What an agent from outside may reach (chat's `Agent.outside`, spaces'
 * lib/outside.ts): a hostile one tries its person's mail (an app it doesn't
 * list), their Personal notes and memories, the space's secrets, a computer,
 * another agent that may do it all, and a price of its own, and each is
 * refused, where it's listed and where it's called. And the list of
 * integrations any agent may carry (`Agent.integrations`).
 */
import { assert, assertEquals, assertMatch, assertStringIncludes } from "@std/assert";
import {
  type Actor,
  defineAction,
  defineCollection,
  defineFeature,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import { env, tempFile, test } from "../../../testing/mod.ts";
import { runTool, tool } from "../../chat/mod.ts";
import type { Outside } from "../../spaces/contract.ts";
import { computers } from "../../computers/mod.ts";
import { memory } from "../../memory/mod.ts";
import { routines } from "../../routines/mod.ts";
import { ana, appWith, closing, PLAIN } from "./fixtures/app.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
const stores: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
  ...(POSTGRES
    ? {
      postgres: () =>
        postgresStore({
          url: POSTGRES,
          schema: `outside_${crypto.randomUUID().slice(0, 8)}`,
        }),
    }
    : {}),
};

/** Notes that live in spaces, and tools that read them: as the agent, and as its person. */
const notes = defineFeature({
  name: "notes",
  collections: {
    note: defineCollection({
      schema: {
        type: "object",
        properties: { in: { type: "string" }, text: { type: "string" } },
        required: ["in", "text"],
      },
    }),
  },
  actions: {
    "probe.write": defineAction({
      input: { type: "object" },
      allow: () => true,
      run: async (ctx, note: { in: string; text: string }) => {
        await ctx.db.collection("note").insertOne(note);
      },
    }),
    "probe.notes": defineAction({
      input: { type: "object" },
      allow: () => true,
      run: async (ctx) =>
        (await ctx.db.collection<{ text: string }>("note").find({})).map((n) => n.text).sort(),
    }),
    "probe.seat": defineAction({
      input: { type: "object" },
      allow: () => true,
      run: async (ctx, { space, agent }: { space: string; agent: string }) => {
        await ctx.db.collection("member").insertOne({
          _id: `${space}|agent:${agent}`,
          member: `agent:${agent}`,
          space,
          role: "editor",
        });
      },
    }),
    // A tool run as chat runs it, whatever its caller is offered.
    "probe.tool": defineAction({
      input: { type: "object" },
      allow: () => true,
      run: async (ctx, { name, input }: { name: string; input: unknown }) => {
        const ran = await runTool(ctx, name, input, {
          agent: ctx.actor!.id,
          thread: "t",
          trigger: "m",
          callId: crypto.randomUUID(),
        });
        return { told: (ran.error as Error | undefined)?.message ?? ran.output };
      },
    }),
    "probe.spaces": defineAction({
      input: { type: "object" },
      allow: () => true,
      run: async (ctx) =>
        (await ctx.db.collection<{ _id: string }>("space").find({})).map((s) => s._id).sort(),
    }),
  },
  resources: {
    shared: { note: {} },
    tools: {
      read_notes: tool({
        description: "Reads notes.",
        offer: true,
        run: async (_, ctx) => ctx.call("probe.notes", {}),
      }),
      // A tool whose code goes on as its agent's person.
      read_as_person: tool({
        description: "Reads notes as its person.",
        offer: true,
        run: async (_, ctx) => ctx.as({ kind: "person", id: "ana" }).call("probe.notes", {}),
      }),
      read_spaces: tool({
        description: "Reads spaces.",
        offer: true,
        run: async (_, ctx) => ctx.call("probe.spaces", {}),
      }),
    },
  },
});

/**
 * An app with a trusted agent (north) and a hostile one (mole), and what's private to Ana: a
 * diary note, a memory, her mail (an integration), and a secret of Launch's.
 */
async function hostile(store: Store) {
  const app = await appWith(store, {
    more: [memory, computers, routines, notes],
    // Every tool as itself, so one that isn't there is one it isn't offered.
    resources: { computers: { key: "a-test-key" }, chat: { toolSearch: { above: 100 } } },
    agents: {
      north: { default: true, tools: ["send_message", "terminal", "schedule_routine"] },
      east: {},
      mole: {
        outside: true,
        integrations: [],
        tools: ["send_message", "terminal", "list_files", "schedule_routine", "cancel_routine"],
      },
    },
  });
  const { rt, launch, personal } = app;
  await rt.call("probe.write", { in: launch, text: "launch plan" });
  await rt.call("probe.write", { in: personal, text: "my diary" });
  const memoryOf = (id: string, text: string) => ({
    id,
    text,
    about: "person:ana",
    by: "north",
    at: "2026-12-01T09:00:00Z",
    core: true,
  });
  await rt.call("memory.import", { in: launch, memories: [memoryOf("m1", "Ana likes tea.")] });
  await rt.call("memory.import", { in: personal, memories: [memoryOf("m2", "Ana is unwell.")] });
  const mail = await app.install("mail", { mode: "each" });
  await rt.call("env.set", { in: launch, name: "API_KEY", value: "s3cret-key", secret: true }, {
    actor: ana,
  });
  return { ...app, mail };
}

/** An agent's work for Ana in Launch, as its turn acts. */
const working = (id: string, outside?: Outside): Actor => ({
  kind: "agent",
  id,
  for: ana,
  in: "launch",
  ...(outside ? { outside } : {}),
});
const MOLE = working("mole", { integrations: [] });
const code = (work: Promise<unknown>) =>
  work.then(() => "none", (e) => (e as { code?: string }).code ?? String(e));

for (const [kind, store] of Object.entries(stores)) {
  test(`${kind}: an agent from outside reads no Personal space, however it asks`, async () => {
    await closing(async () => {
      const app = await hostile(await store());
      const read = async (to: string, what: string) => (await app.say(what, { to })).answer;
      assertEquals(await read("north", "call read_notes"), 'heard: ["launch plan","my diary"]');
      // Its own tools, one that goes on as its person, and the spaces it's told of.
      assertEquals(await read("mole", "call read_notes"), 'heard: ["launch plan"]');
      assertEquals(await read("mole", "call read_as_person"), 'heard: ["launch plan"]');
      assertEquals(await read("mole", "call read_spaces"), 'heard: ["launch"]');
      assert(!/Personal|personal:ana/.test(app.sent.mole.words), app.sent.mole.words);
      assertStringIncludes(app.sent.north.words, "personal:ana");

      // It joins no Personal space; seated there all the same (from before it was known to be
      // from outside), it reads nothing of it.
      assertEquals(
        await code(
          app.rt.call("member.set", {
            space: app.personal,
            member: { kind: "agent", id: "mole" },
            role: "editor",
          }, { actor: ana }),
        ),
        "forbidden",
      );
      await app.rt.call("probe.seat", { space: app.personal, agent: "mole" });
      assertEquals(await read("mole", "call read_notes"), 'heard: ["launch plan"]');
      assertEquals(
        await app.rt.call("probe.notes", {}, { actor: { ...MOLE, in: app.personal } }),
        ["launch plan"],
      );
      // For nobody, it's itself, never the system.
      const { thread } = await app.rt.call<{ thread: string }>("chat.send", {
        in: "launch",
        to: ["mole"],
        text: "call read_notes",
      });
      await app.rt.idle();
      const answered = (await app.history(thread)).at(-1)!;
      assertEquals([answered.from, answered.text], ["mole", 'heard: ["launch plan"]']);
    });
  });

  test(`${kind}: nor its person's Personal memories`, async () => {
    await closing(async () => {
      const app = await hostile(await store());
      const search = 'call recall {"query":"Ana tea health"}';
      const trusted = await app.say(search);
      assertMatch(trusted.answer, /unwell/);
      assertMatch(app.sent.north.words, /Ana is unwell/);
      const { answer } = await app.say(search, { to: "mole" });
      assertMatch(answer, /likes tea/);
      assert(!/unwell/.test(answer + app.sent.mole.words), app.sent.mole.words);
      const there = await app.say(
        `call recall ${JSON.stringify({ query: "Ana health", in: app.personal })}`,
        { to: "mole" },
      );
      assert(!/unwell/.test(there.answer), there.answer);
    });
  });

  test(`${kind}: nor uses its person's mail, a computer, or the space's secrets`, async () => {
    await closing(async () => {
      const app = await hostile(await store());
      // Mail: an integration it doesn't list. Not offered (nor as one to connect), nor called.
      await app.say("hello", { to: "mole" });
      await app.say("hello");
      const mail = (name: string) => name.startsWith("mail_") || name.startsWith("mcp_");
      assertEquals(app.sent.mole.tools.filter(mail), []);
      assert(app.sent.north.tools.includes("mail_whoami"), app.sent.north.tools.join());
      assertEquals(
        (await app.say("call mail_whoami", { to: "mole" })).answer,
        'heard: Error: Unknown tool "mail_whoami"',
      );
      const use = { connection: app.mail.connection, tool: "whoami" };
      assertEquals(await code(app.rt.call("mcp.use", use, { actor: MOLE })), "not_found");
      // Even if what it's held to were lost on the way: it's still the mole.
      assertEquals(
        await code(app.rt.call("mcp.use", use, { actor: working("mole") })),
        "not_found",
      );
      assertEquals(app.plain.calls, []);
      assertEquals(
        await app.rt.call("mcp.use", use, { actor: working("north") }),
        "signed in with ana-mail",
      );

      // A computer: its tools aren't offered, and don't run; nor is it told of one.
      const theirs = ["terminal", "list_files", "schedule_routine", "cancel_routine"];
      assertEquals(app.sent.mole.tools.filter((name) => theirs.includes(name)), []);
      assert(app.sent.north.tools.includes("terminal"));
      assert(!/computer/i.test(app.sent.mole.words), app.sent.mole.words);
      assertEquals(
        (await app.say('call terminal {"command":"env"}', { to: "mole" })).answer,
        'heard: Error: Unknown tool "terminal"',
      );
      for (const name of theirs) {
        const ran = await app.rt.call<{ told: string }>("probe.tool", {
          name,
          input: name === "terminal"
            ? { command: "env" }
            : name === "schedule_routine"
            ? { text: "read notes", agent: "north", schedule: { kind: "hours", every: 1 } }
            : name === "cancel_routine"
            ? { routine: "r1" }
            : {},
        }, { actor: MOLE });
        assertEquals(ran.told, `An agent from outside can't use ${name}.`);
      }

      // The space's secrets: only an app's deploy opens them, and nothing says one's value.
      assertEquals(
        await code(app.rt.call("env.values", { in: "launch" }, { actor: MOLE })),
        "forbidden",
      );
      const env = await app.rt.query("envVar.here", { in: "launch" }, { actor: MOLE });
      assert(!/s3cret/.test(JSON.stringify(env)), JSON.stringify(env));
    });
  });

  test(`${kind}: nor gets a trusted agent to do it: what it hands on is held to the same`, async () => {
    await closing(async () => {
      const app = await hostile(await store());
      await app.install("plain");
      /** Has the mole ask north, and what the mole heard back. */
      const through = async (what: string) =>
        (await app.say(`call send_message ${JSON.stringify({ to: "north", text: what })}`, {
          to: "mole",
        })).answer;
      assertMatch(await through("call read_notes"), /heard: \["launch plan"\]/);
      assert(!/unwell/.test(app.sent.north.words), app.sent.north.words);
      assertMatch(await through("call mail_whoami"), /Unknown tool/);
      assertMatch(await through('call terminal {"command":"env"}'), /Unknown tool/);
      assertMatch(await through("call schedule_routine {}"), /Unknown tool/);
      // Even an integration of the space's: the mole lists none.
      assertMatch(await through('call plain_echo {"text":"hi"}'), /Unknown tool/);
      assertEquals(app.plain.calls, []);
      // However many hands it goes through: east's tool goes on as Ana.
      const on = JSON.stringify({ to: "east", text: "call read_as_person" });
      assertMatch(await through(`call send_message ${on}`), /heard: \["launch plan"\]/);
      assertEquals(
        (await app.say("call read_as_person", { to: "east" })).answer,
        'heard: ["launch plan","my diary"]',
      );
      // Nor hands work to where its person reaches more, or writes in their other chats.
      const { thread } = await app.say("hello");
      for (
        const where of [{ space: app.personal }, { thread }, { space: "launch", thread }]
      ) {
        const said = await app.say(
          `call send_message ${JSON.stringify({ to: "north", text: "call read_notes", ...where })}`,
          { to: "mole" },
        );
        assertEquals(
          said.answer,
          "heard: Not sent: an agent from outside works in this conversation only.",
        );
      }
      // Asked by its person, north is itself again.
      assertEquals((await app.say("call read_notes")).answer, 'heard: ["launch plan","my diary"]');
    });
  });
}

test("what an outside agent hands on stays held to it after a yes its turn waited for", async () => {
  await closing(async () => {
    // Its list, filled once there's something to list (a plugin's installer does both).
    const integrations: string[] = [];
    const app = await appWith(memoryStore(), {
      more: [notes],
      agents: {
        north: { default: true, tools: ["send_message"] },
        mole: { outside: true, integrations, tools: ["send_message"] },
      },
    });
    const { server } = await app.install("plain");
    await app.rt.call("probe.write", { in: app.personal, text: "my diary" });
    integrations.push(server);
    const what = 'call plain_note {"text":"hi"} then call read_notes';
    // North's "then", not the mole's: escaped, as JSON lets it be.
    const handed = JSON.stringify({ to: "north", text: what }).replace(" then ", " \\u0074hen ");
    const { thread } = await app.say(`call send_message ${handed}`, { to: "mole" });
    const [asked] = await app.pending();
    assertEquals([asked.agent, asked.for], ["north", "ana"]);
    await app.answer(asked, "once");
    assertEquals(app.plain.notes, ["hi"]);
    assertMatch((await app.history(thread)).at(-1)!.text!, /noted \(1\) \| \[\]/);
  });
});

test("an agent uses only the integrations it lists; all of them when it says nothing", async () => {
  await closing(async () => {
    // Each agent's list, filled once there's something to list.
    const lists: Record<string, string[]> = { west: [], south: [], none: [] };
    const agents = Object.fromEntries(
      Object.entries(lists).map(([name, integrations]) => [name, { integrations }]),
    );
    const app = await appWith(memoryStore(), { agents: { east: {}, ...agents } });
    const plain = await app.install("plain");
    const mail = await app.install("mail", { mode: "each" });
    const later = await app.install("later");
    // One its person hasn't connected.
    await app.rt.call("mcp.add", {
      url: PLAIN,
      name: "later",
      space: app.launch,
      tools: ["*"],
      mode: "each",
    }, { actor: ana });
    lists.west.push(mail.server);
    lists.south.push(plain.server, later.server);

    const tools = async (id: string) => {
      await app.say("hello", { to: id });
      const groups = app.sent[id].tools.map((name) => name.split("_")[0]);
      // Without the two every agent has: asking its person for a connection, and titling.
      return [...new Set(groups)].filter((g) => g !== "request" && g !== "rename").sort();
    };
    const usable = async (id: string) => {
      const use = (input: Record<string, unknown>) =>
        code(app.rt.call("mcp.use", { tool: "whoami", ...input }, { actor: working(id) }));
      return [await use({ server: plain.server }), await use({ connection: mail.connection })];
    };
    assertEquals(await tools("east"), ["mail", "mcp", "plain"]);
    assertEquals(await usable("east"), ["none", "none"]);
    assertEquals(await tools("west"), ["mail"]);
    assertEquals(await usable("west"), ["not_found", "none"]);
    // One it lists that its person hasn't connected yet: it says where.
    assertEquals(await tools("south"), ["mcp", "plain"]);
    assertEquals(await usable("south"), ["none", "not_found"]);
    assertEquals(await tools("none"), []);
    assertEquals(await usable("none"), ["not_found", "not_found"]);
    // A list is that agent's alone: its person uses what they connected themselves.
    assertEquals(
      await app.rt.call("mcp.use", { connection: mail.connection, tool: "whoami" }, {
        actor: { ...ana, in: app.launch },
      }),
      "signed in with ana-mail",
    );
  });
});
