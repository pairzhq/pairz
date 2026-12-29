/**
 * A conversation's default responder, who answers what names nobody: its own
 * choice (an agent, or none), else what it hangs from, else its space's. The
 * space's holds in the conversations already there, a choice of one's own
 * outlives it, and `thread.agents` tells a page what `chat.send` does.
 */
import { assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import type { Actor, Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";
import type { Team } from "../contract.ts";
import { subthreadOf } from "../lib/chat-of.ts";
import { ana, archiveKit, bob, carla, eve, type Kit } from "./archive-kit.ts";

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
};

/** The shop, its channel #plan with a first exchange, and what these tests do there. */
async function shop(store: string, fn: (k: Kit, on: ReturnType<typeof acts>) => Promise<void>) {
  await archiveKit(async (k) => {
    await fn(k, acts(k));
  }, { store: stores[store] });
}

function acts(k: Kit) {
  const call = (name: string, input: Record<string, unknown>, actor: Actor = ana) =>
    k.runtime.call(name, input, { actor });
  return {
    call,
    channel: async (title: string) =>
      (await k.runtime.call<{ thread: string }>("chat.open", {
        in: k.shop,
        title,
        channel: true,
      }, { actor: ana })).thread,
    /** The space's default responder, set. */
    space: (agent: string | null) => call("space.agent", { space: k.shop, agent }),
    /** A thread's own, set (an agent, none), or unset. */
    own: (thread: string, agents?: string[]) =>
      call("chat.answering", { thread, ...(agents ? { agents } : {}) }),
    /** Who answers `text` in `thread`, asked as Bob; checked against what a page is told. */
    async answers(thread: string, text = "and now?"): Promise<string[]> {
      const team = await k.runtime.query<Team>("thread.agents", { in: k.shop, thread }, {
        actor: bob,
      });
      await k.send({ thread, text }, bob);
      const asked = (await k.messages(thread)).filter((m) => m.from === bob.id).at(-1)!;
      const answered = (await k.messages(thread)).filter((m) =>
        m.replyTo === asked._id && !m.private
      );
      assertEquals(answered.map((m) => m.from), asked.to, "whom it's to answers");
      if (!text.includes("@")) assertEquals(team.default, asked.to, "as its page says");
      return asked.to;
    },
  };
}

for (const store of Object.keys(stores)) {
  test(`${store}: the space's default responder answers in every channel and thread there`, () =>
    shop(store, async (k, on) => {
      const plan = await on.channel("plan");
      assertEquals(await on.answers(plan), ["lead"]);
      const [asked, answer] = await k.messages(plan);
      const under = await k.send({ under: asked._id, text: "by the way" }, bob);
      const withLead = await k.send({ under: answer._id, text: "you said" }, bob);
      // Another one chosen: what's there already follows, but the thread under what Lead said.
      await on.space("scout");
      assertEquals(await on.answers(plan), ["scout"]);
      assertEquals(await on.answers(under), ["scout"]);
      assertEquals(await on.answers(withLead), ["lead"]);
      assertEquals(await on.answers(k.carlas), ["scout"]);
      // Nothing of it is kept on the thread: there's one place that says it.
      assertEquals([(await k.thread(plan))!.agents, (await k.thread(under))!.agents], [
        undefined,
        undefined,
      ]);
    }));

  test(`${store}: a channel's own responder stays whatever the space's is, until it's cleared`, () =>
    shop(store, async (k, on) => {
      const [plan, other] = [await on.channel("plan"), await on.channel("other")];
      await on.answers(plan);
      const [asked] = await k.messages(plan);
      const under = await k.send({ under: asked._id, text: "by the way" }, bob);
      await on.own(plan, ["scout"]);
      // Its threads follow it; the channel beside it follows the space.
      assertEquals(await on.answers(plan), ["scout"]);
      assertEquals(await on.answers(under), ["scout"]);
      assertEquals(await on.answers(other), ["lead"]);
      // A thread has its own too.
      await on.own(under, ["deep"]);
      assertEquals(await on.answers(under), ["deep"]);
      await on.space("deep");
      assertEquals([await on.answers(plan), await on.answers(other)], [["scout"], ["deep"]]);
      // Cleared: the thread is the channel's again, then both the space's.
      await on.own(under);
      assertEquals(await on.answers(under), ["scout"]);
      await on.own(plan);
      assertEquals([await on.answers(plan), await on.answers(under)], [["deep"], ["deep"]]);
    }));

  test(`${store}: no agent, for a space, a channel, a thread or a message; @naming one asks it`, () =>
    shop(store, async (k, on) => {
      const [plan, other] = [await on.channel("plan"), await on.channel("other")];
      // A message to nobody, where Lead answers.
      await k.send({ thread: plan, text: "thinking aloud", to: [] }, bob);
      assertEquals((await k.messages(plan)).map((m) => m.to), [[]]);
      const [asked] = await k.messages(plan);
      const under = await k.send({ under: asked._id, text: "by the way" }, bob);
      // A thread alone.
      await on.own(under, []);
      assertEquals([await on.answers(under), await on.answers(plan)], [[], ["lead"]]);
      assertEquals(await on.answers(under, "@scout your view?"), ["scout"]);
      await on.own(under);
      // A channel: its threads are quiet with it.
      await on.own(plan, []);
      assertEquals([await on.answers(plan), await on.answers(under)], [[], []]);
      assertEquals(await on.answers(plan, "@lead you there?"), ["lead"]);
      assertEquals(await on.answers(plan), []);
      assertEquals(await on.answers(other), ["lead"]);
      await on.own(plan);
      // The space: every channel but one with its own.
      await on.space(null);
      await on.own(other, ["scout"]);
      assertEquals([await on.answers(plan), await on.answers(under)], [[], []]);
      assertEquals(await on.answers(other), ["scout"]);
      assertEquals(await on.answers(plan, "@deep go on"), ["deep"]);
      const calls = { ...k.calls };
      await on.answers(plan);
      assertEquals(k.calls, calls, "no agent was woken");
      // Back to an agent: it answers everywhere again.
      await on.space("lead");
      assertEquals([await on.answers(plan), await on.answers(under)], [["lead"], ["lead"]]);
    }));

  test(`${store}: a default responder that no longer answers there is passed over`, () =>
    shop(store, async (k, on) => {
      const [plan, other] = [await on.channel("plan"), await on.channel("other")];
      await on.own(plan, ["scout"]);
      await on.space("scout");
      const leaves = (agent: string) =>
        on.call("member.remove", { space: k.shop, member: { kind: "agent", id: agent } });
      const joins = (agent: string) =>
        on.call("member.set", {
          space: k.shop,
          member: { kind: "agent", id: agent },
          role: "editor",
        });
      await leaves("scout");
      assertEquals([await on.answers(plan), await on.answers(other)], [["lead"], ["lead"]]);
      // Back, the channel that chose it has it again; the space has moved on.
      await joins("scout");
      assertEquals([await on.answers(plan), await on.answers(other)], [["scout"], ["lead"]]);
      // With no agent chosen for the space, one leaving brings no other in.
      await on.space(null);
      await leaves("deep");
      assertEquals(await on.answers(other), []);
      // Nobody left at all: nobody answers, and a message is still said.
      await on.space("lead");
      for (const agent of ["scout", "lead"]) await leaves(agent);
      assertEquals([await on.answers(plan), await on.answers(other)], [[], []]);
    }));
}

test("who chooses: those who write there, for themselves; an agent working there, or none", () =>
  shop("memory", async (k, on) => {
    const plan = await on.channel("plan");
    for (const actor of [eve, carla, { kind: "agent", id: "lead" }]) {
      await assertRejects(() => on.call("chat.answering", { thread: plan, agents: [] }, actor));
    }
    await assertRejects(
      () => on.own(plan, ["nobody"]),
      Error,
      "nobody doesn't answer in that space.",
    );
    await assertRejects(() => on.call("space.agent", { space: k.shop, agent: null }, bob));
    assertEquals((await k.thread(plan))!.agents, undefined);
    assertEquals(await on.answers(plan), ["lead"]);
  }));

test("a chat started naming an agent is with it; one started naming nobody follows its space", () =>
  shop("memory", async (k, on) => {
    const named = await k.send({ in: k.shop, text: "@scout hello" }, bob);
    const plain = await k.send({ in: k.shop, text: "hello" }, bob);
    await on.space("deep");
    assertEquals([await on.answers(named), await on.answers(plain)], [["scout"], ["deep"]]);
  }));

test("an agent handing work to a space where no agent answers says whom it's to, or isn't sent", () =>
  shop("memory", async (k, on) => {
    await on.space(null);
    const mine = await k.send({ in: k.personal, text: `hand ${k.shop}: hello` }, ana);
    const said = JSON.stringify((await k.messages(mine)).flatMap((m) => m.toolCalls ?? []));
    assertStringIncludes(said, "no agent answers there unless it's named");
    assertStringIncludes(said, "You can message: ");
  }));
