/**
 * "Can change things · asks first": a connected app's tool that may change
 * something (its server doesn't say it only reads) runs once its person says
 * yes, asked as chat asks for everything: once, for this conversation, always,
 * or no. A yes is for one tool of one integration, where it was; a call cut
 * short after its yes runs again without asking twice; and where no turn waits
 * (an outside assistant), it says what it waits for.
 */
import { assert, assertEquals, assertMatch, assertStringIncludes } from "@std/assert";
import { type Actor, defineAction, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import { env, tempFile, test } from "../../../testing/mod.ts";
import { type Approval, runTool } from "../../chat/mod.ts";
import type { McpIntegration } from "../contract.ts";
import { ana, type App, appWith, bob, closing } from "./fixtures/app.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
/** Each store, and how to open it again. */
const stores: Record<string, () => () => Store | Promise<Store>> = {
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
        const schema = `asks_${crypto.randomUUID().slice(0, 8)}`;
        return () => postgresStore({ url: POSTGRES, schema });
      },
    }
    : {}),
};

const note = (text: string) => `call plain_note ${JSON.stringify({ text })}`;
/** The one thing waiting. */
const only = async (app: App): Promise<Approval> => {
  const waiting = await app.pending();
  assertEquals(waiting.length, 1, JSON.stringify(waiting));
  return waiting[0];
};
const last = async (app: App, thread: string) => (await app.history(thread)).at(-1)!.text ?? "";

for (const [kind, store] of Object.entries(stores)) {
  test(`${kind}: a tool that may change something asks its person first; one that only reads doesn't`, async () => {
    await closing(async () => {
      const app = await appWith(await store()());
      await app.install("plain");
      assertEquals((await app.say('call plain_echo {"text":"hi"}')).answer, "heard: hi");
      assertEquals(await app.pending(), []);

      const { thread } = await app.say(note("one"));
      assertEquals(app.plain.notes, [], "it ran without asking");
      const asked = await only(app);
      assertEquals(asked.answers, ["once", "thread", "always", "deny"]);
      assertEquals([asked.agent, asked.for, asked.thread], ["north", "ana", thread]);
      assertEquals([asked.text, asked.detail], ["use note in plain", 'note {"text":"one"}']);
      await app.answer(asked, "once");
      assertEquals(app.plain.notes, ["one"]);
      assertEquals(await last(app, thread), "heard: noted (1)");

      // Once was for that call: the next one asks, and a no keeps it from running.
      await app.say(note("two"), { thread });
      await app.answer(await only(app), "deny");
      assertEquals(app.plain.notes, ["one"]);
      assertMatch(await last(app, thread), /^heard: No: .* said no to use note in plain/);
      // A reply in words isn't a yes either.
      const { thread: other } = await app.say(note("three"));
      await app.say("sure, go on", { thread: other });
      assertEquals(app.plain.notes, ["one"]);
    });
  });

  test(`${kind}: a yes for a conversation holds there; always, for that tool of that app and that agent`, async () => {
    await closing(async () => {
      const app = await appWith(await store()(), {
        agents: { east: {} },
        answers: { erase: { changes: true, run: () => ({ text: "erased" }) } },
      });
      const { server } = await app.install("plain");
      const { thread } = await app.say(note("one"));
      await app.answer(await only(app), "thread");
      await app.say(note("two"), { thread });
      assertEquals(app.plain.notes, ["one", "two"]);
      assertEquals(await app.pending(), []);
      // Elsewhere it asks again.
      const { thread: other } = await app.say(note("three"));
      await app.answer(await only(app), "always");
      await app.say(note("four"));
      assertEquals(app.plain.notes, ["one", "two", "three", "four"]);
      assertEquals(await app.pending(), []);

      // Another tool, another agent, another person: each its own yes.
      await app.say("call plain_erase", { thread: other });
      await app.answer(await only(app), "deny");
      await app.say(note("five"), { to: "east" });
      await app.answer(await only(app), "deny");
      await app.say(note("six"), { actor: bob });
      assertEquals(await app.pending(), []);
      const [bobs] = await app.pending(bob);
      assertEquals(bobs.for, "bob");
      await app.answer(bobs, "deny", bob);
      assertEquals(app.plain.notes.length, 4);
      assert(!app.plain.calls.some((c) => c.tool === "erase"));

      // Taken back, it asks again.
      const [always] = (await app.rt.query<{ _id: string; thread?: string }[]>(
        "grant.mine",
        {},
        { actor: ana },
      )).filter((g) => !g.thread);
      await app.rt.call("chat.forgetGrant", { grant: always._id }, { actor: ana });
      await app.say(note("seven"));
      await app.answer(await only(app), "always");

      // Moved to another address, what was let goes, and what waits is told no.
      const { thread: waiting } = await app.say("call plain_erase");
      await only(app);
      await app.rt.call("mcp.edit", { server, url: "http://localhost:9561/mcp" }, { actor: ana });
      await app.rt.idle();
      assertEquals(await app.pending(), []);
      assertMatch(await last(app, waiting), /^heard: Not run|^heard: No/);
      const before = app.plain.notes.length;
      await app.say(note("eight"));
      assertEquals(app.plain.notes.length, before, "a yes followed it to another address");
      assertEquals((await app.pending()).length, 1);
      // Uninstalled, likewise.
      await app.rt.call("mcp.remove", { server }, { actor: ana });
      await app.rt.idle();
      assertEquals(await app.pending(), []);
    });
  });

  test(`${kind}: a call cut short after its yes runs again as itself, and asks nothing twice`, async () => {
    await closing(async () => {
      const open = store();
      const running = Promise.withResolvers<void>();
      let hangs = true;
      const answers = {
        pay: {
          changes: true as const,
          run: () => {
            running.resolve();
            return hangs ? new Promise<never>(() => {}) : { text: "paid" };
          },
        },
      };
      const first = await appWith(await open(), { answers });
      await first.install("plain");
      const { thread } = await first.say('call plain_pay {"to":"cy"}');
      const asked = await only(first);
      await first.rt.call("chat.approve", { approval: asked._id, answer: "once" }, { actor: ana });
      // It's paying when its runtime closes: the next one runs that call again.
      await running.promise;
      await first.rt.close({ drain: 0 });
      hangs = false;
      const next = await appWith(await open(), { answers });
      await next.rt.idle();
      assertEquals(await next.pending(), []);
      assertEquals(await last(next, thread), "heard: paid");
      // That yes is spent all the same.
      await next.say('call plain_pay {"to":"cy"}', { thread });
      assertEquals((await next.pending()).length, 1);
    });
  });
}

test("run_code asks nobody: what needs a yes fails there, unless it's let already", async () => {
  await closing(async () => {
    const app = await appWith(memoryStore(), {
      resources: { chat: { toolSearch: { above: 1 } } },
    });
    await app.install("plain");
    const code = 'code return await tools.plain_note({ text: "hi" });';
    const { answer } = await app.say(code);
    assertStringIncludes(answer, "call_tool");
    assertEquals([app.plain.notes, await app.pending()], [[], []]);
    await app.say('call call_tool {"name":"plain_note","arguments":{"text":"one"}}');
    await app.answer(await only(app), "always");
    await app.say(code);
    assertEquals(app.plain.notes, ["one", "hi"]);
  });
});

test("where no turn waits (an outside assistant), it says what it waits for; who calls it themselves isn't asked", async () => {
  await closing(async () => {
    // A tool run as chat runs it, by whoever calls.
    const probe = defineFeature({
      name: "probe",
      actions: {
        "probe.tool": defineAction({
          input: { type: "object" },
          allow: () => true,
          run: async (ctx, at: { name: string; input: unknown; thread: string }) =>
            (await runTool(ctx, at.name, at.input, {
              agent: "north",
              thread: at.thread,
              trigger: "m",
              callId: crypto.randomUUID(),
            })).output,
        }),
      },
    });
    const app = await appWith(memoryStore(), { more: [probe] });
    await app.install("plain");
    const { thread } = await app.say("hello");
    const run = (actor: Actor, text: string) =>
      app.rt.call<string>("probe.tool", { name: "plain_note", input: { text }, thread }, {
        actor: { ...actor, in: app.launch },
      });
    assertEquals(await run(ana, "mine"), "noted (1)");
    // With Ana's key, it's someone else working for her.
    const assistant = { ...ana, key: "k1" };
    await app.rt.call("member.set", {
      space: app.launch,
      member: { kind: "key", id: "k1" },
      role: "editor",
    });
    const waits = await run(assistant, "theirs");
    assertMatch(waits, /^Waiting for ana's yes to use note in plain: note {"text":"theirs"}/);
    assertEquals(await run(assistant, "theirs"), waits);
    assertEquals(app.plain.notes, ["mine"]);
    // One request, however often it's asked; a yes once is for those arguments, once.
    await app.answer(await only(app), "once");
    assertMatch(await run(assistant, "other"), /^Waiting for/);
    assertEquals(await run(assistant, "theirs"), "noted (2)");
    assertMatch(await run(assistant, "theirs"), /^Waiting for/);
    assertEquals(app.plain.notes, ["mine", "theirs"]);
  });
});

test("what a person lets shows on the integration, for them alone", async () => {
  await closing(async () => {
    const app = await appWith(memoryStore());
    const { server } = await app.install("plain");
    await app.say(note("one"));
    await app.answer(await only(app), "thread");
    await app.say(note("two"));
    await app.answer(await only(app), "always");
    const allowed = async (actor: Actor) => {
      const { integrations } = await app.rt.call<{ integrations: McpIntegration[] }>(
        "mcp.here",
        { space: app.launch },
        { actor },
      );
      return integrations.find((row) => row.server === server)?.allowed
        ?.map((a) => [a.agent, a.tool, a.for]);
    };
    assertEquals(await allowed(ana), [["north", "note", "always"], ["north", "note", "thread"]]);
    assertEquals(await allowed(bob), undefined);
  });
});
