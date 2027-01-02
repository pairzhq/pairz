/**
 * Agents people make, as members of spaces: a space's managers make them
 * where they belong, and others add the ones they've met. One agent works in
 * several spaces, changed only by who manage the space it belongs to; removed,
 * it leaves every space it worked in.
 */
import { assert, assertEquals } from "@std/assert";
import { type Actor, createRuntime, defineFeature, type Runtime } from "pairz";
import { memoryStore } from "pairz/stores/memory";
import models, { type LlmAdapter } from "pairz/features/models";
import { type Agent, chat, type Message } from "pairz/features/chat";
import { team } from "../features/team/mod.ts";
import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
import { join } from "./join.ts";
import { test } from "pairz/testing";

const ana: Actor = { kind: "person", id: "ana" };
const bob: Actor = { kind: "person", id: "bob" };
const cy: Actor = { kind: "person", id: "cy" };
const refused = (promise: Promise<unknown>) =>
  promise.then(() => "done", (error) => (error as { code?: string }).code ?? "failed");

/** Each agent answers with the first line of its instructions. */
const says: LlmAdapter = {
  async *generate({ instructions }) {
    yield { type: "text", text: (instructions ?? "").split("\n")[0] };
  },
};

type Here = { here: string[]; default: string[]; agents: Record<string, Agent> };

const start = async () => {
  const app = defineFeature({
    name: "app",
    resources: {
      shared: { thread: {}, message: {} },
      provider: { s: { adapter: "s" } },
      agents: {
        lead: { instructions: "I lead.", model: "s/one", default: true },
        scout: { instructions: "I scout.", model: "s/one", description: "Finds things" },
      },
    },
    adapters: { llm: { s: says } },
  });
  return await createRuntime({
    store: memoryStore(),
    features: [models, chat, spaces, identity, contacts, team, app],
  });
};

/** What answers `text` sent by `actor` in `space` (a new chat), by whom. */
async function ask(rt: Runtime, actor: Actor, space: string, text: string) {
  const { thread } = await rt.call<{ thread: string }>("chat.send", { text, in: space }, { actor });
  await rt.idle();
  const history = await rt.query<Message[]>("message.history", { thread }, { actor });
  return history.filter((m) => m.from !== actor.id).map((m) => `${m.from}: ${m.text}`);
}

/** Where an agent works from now on. */
const list = (rt: Runtime, agent: string, spaces: string[], by: Actor) =>
  rt.call("seen.set", { on: "agent", id: agent, in: spaces }, { actor: by });

test("what an agent is made with: the models an agent talks with", async () => {
  const rt = await start();
  try {
    const options = await rt.query<{ models: string[] }>("agent.options", {}, { actor: ana });
    assertEquals(options.models, ["s/one"]);
  } finally {
    await rt.close();
  }
});

test("managers make agents where they manage, and have them in every space of theirs", async () => {
  const rt = await start();
  try {
    const space = async (name: string, by: Actor) =>
      (await rt.call<{ space: string }>("space.create", { name }, { actor: by })).space;
    const launch = await space("Launch", ana);
    await join(rt, launch, bob, "editor", ana);

    // An editor can't make one in Launch; its manager can, and it works there.
    const make = (actor: Actor) =>
      rt.call<{ agent: string }>("agent.create", {
        in: launch,
        name: "Maya",
        description: "Writes launch copy",
        instructions: "I write.",
      }, { actor });
    assertEquals(await refused(make(bob)), "forbidden");
    const { agent } = await make(ana);
    assertEquals(agent, "maya");
    assertEquals((await make(ana)).agent, "maya-2", "another Maya is called apart");
    assertEquals(await ask(rt, bob, launch, "@maya draft it"), ["maya: I write."]);
    const seen = await rt.query<Here>("thread.agents", { in: launch }, { actor: bob });
    assertEquals(seen.here.sort(), ["lead", "maya", "maya-2"]);
    assertEquals([seen.agents.maya.name, seen.agents.maya.description], [
      "Maya",
      "Writes launch copy",
    ]);

    // Only Launch's managers change it.
    assertEquals(
      await refused(
        rt.call("agent.update", { agent, instructions: "I don't." }, { actor: bob }),
      ),
      "forbidden",
    );
    await rt.call("agent.update", { agent, instructions: "I write well." }, { actor: ana });
    assertEquals(await ask(rt, bob, launch, "@maya again"), ["maya: I write well."]);

    // Bob met Maya in Launch, which isn't his to manage: he has it in his own space once he is a
    // manager there too. The app's Scout, he has at once. Cy never met Maya.
    const bobs = await space("Bob's", bob);
    assertEquals(await refused(list(rt, agent, [launch, bobs], bob)), "forbidden");
    await list(rt, "scout", [bobs], bob);
    await rt.call("member.set", {
      space: launch,
      member: { kind: "person", id: "bob" },
      role: "manager",
    }, { actor: ana });
    await list(rt, agent, [launch, bobs], bob);
    assertEquals(await ask(rt, bob, bobs, "@maya hi"), ["maya: I write well."]);
    // Now it takes both spaces' managers to change it.
    assertEquals(
      await refused(rt.call("agent.update", { agent, icon: "✍️" }, { actor: ana })),
      "forbidden",
    );
    const cys = await space("Cy's", cy);
    assertEquals(await refused(list(rt, agent, [cys], cy)), "not_found");
    const strange = await rt.query<Here>("thread.agents", { in: cys, names: [agent] }, {
      actor: cy,
    });
    assert(!strange.agents[agent], "Cy doesn't see Maya");
    // Whom each has met, to add: the app's agents, and Maya for Bob, not for Cy.
    const known = (actor: Actor) =>
      rt.query<Record<string, Agent>>("agent.known", {}, { actor }).then((k) => Object.keys(k));
    assertEquals((await known(bob)).sort(), ["lead", "maya", "maya-2", "scout"]);
    assertEquals((await known(cy)).sort(), ["lead", "scout"]);

    // Removed, it leaves every space it worked in.
    await rt.call("space.agent", { space: bobs, agent }, { actor: bob });
    await rt.call("agent.delete", { agent }, { actor: bob });
    await rt.idle();
    assertEquals((await rt.query<Here>("thread.agents", { in: bobs }, { actor: bob })).default, [
      "lead",
    ]);
    assertEquals(await refused(ask(rt, bob, launch, "@maya hi")), "done");
    assertEquals((await rt.query<Here>("thread.agents", { in: launch }, { actor: ana })).here, [
      "lead",
      "maya-2",
    ]);
  } finally {
    await rt.close();
  }
});
