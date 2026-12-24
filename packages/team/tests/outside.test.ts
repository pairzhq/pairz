/**
 * An agent from outside, made in a space (`agent.create`, `outside`), and the
 * integrations an agent may use: said as it's made, changed by who manages
 * where it belongs; the mark never comes off, and one made like it has it too.
 */
import { assertEquals, assertMatch, assertRejects } from "@std/assert";
import { type Actor, createRuntime, defineFeature } from "pairz";
import { memoryStore } from "pairz/stores/memory";
import models from "pairz/features/models";
import { type Agent, chat, tool } from "pairz/features/chat";
import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
import { team } from "../features/team/mod.ts";
import { join } from "./join.ts";
import { test } from "pairz/testing";

const ana: Actor = { kind: "person", id: "ana" };
const bob: Actor = { kind: "person", id: "bob" };

test("an agent from outside: for one space, for good, with none of the tools that aren't for one", async () => {
  const rt = await createRuntime({
    store: memoryStore(),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      team,
      defineFeature({
        name: "app",
        resources: {
          shared: { thread: {}, message: {} },
          agents: {
            lead: { instructions: "I lead.", model: "fake/echo", default: true, tools: ["look"] },
            visitor: {
              instructions: "I visit.",
              model: "fake/echo",
              outside: true,
              integrations: ["i1"],
            },
          },
          tools: {
            look: tool({ description: "Looks.", run: () => "seen" }),
            shell: tool({ description: "Runs.", outside: false, run: () => "ran" }),
          },
        },
      }),
    ],
  });
  try {
    await rt.call("org.join", { person: "ana", role: "owner" });
    const { space } = await rt.call<{ space: string }>("space.create", { name: "Launch" }, {
      actor: ana,
    });
    await join(rt, space, bob, "editor", ana);
    const make = (more: Record<string, unknown>) =>
      rt.call<{ agent: string }>("agent.create", { in: space, name: "Mole", ...more }, {
        actor: ana,
      });
    const update = (agent: string, more: Record<string, unknown>, actor = ana) =>
      rt.call("agent.update", { agent, ...more }, { actor });
    const is = async (agent: string) => {
      const known = await rt.query<Record<string, Agent>>("agent.known", {}, { actor: ana });
      return [known[agent].outside ?? false, known[agent].integrations ?? null];
    };
    const refused = async (work: Promise<unknown>, why: RegExp) =>
      assertMatch((await assertRejects(() => work, Error)).message, why);

    const { agent } = await make({ outside: true, integrations: ["i1"], tools: ["look"] });
    assertEquals(await is(agent), [true, ["i1"]]);
    // Tools that aren't for one, neither as it's made nor later.
    await refused(make({ outside: true, tools: ["look", "shell"] }), /can't have "shell"/);
    await refused(update(agent, { tools: ["shell"] }), /can't have "shell"/);
    // One space: never the whole org's, nor anyone's Personal one.
    await refused(make({ outside: true, in: "*" }), /one space/);
    const { space: personal } = await rt.call<{ space: string }>("space.personal", {}, {
      actor: ana,
    });
    const seat = (id: string, where: string) =>
      rt.call("member.set", {
        space: where,
        member: { kind: "agent", id },
        role: "editor",
      }, { actor: ana });
    await refused(seat(agent, personal), /Personal space/);
    await refused(seat("visitor", personal), /Personal space/);
    await seat(agent, space);

    // Its list changes, by who manages where it belongs; the mark doesn't.
    await update(agent, { integrations: ["i1", "i2"] });
    assertEquals(await is(agent), [true, ["i1", "i2"]]);
    await refused(update(agent, { integrations: [] }, bob), /change it/);
    await refused(update(agent, { outside: false }), /outside/);
    await update(agent, { integrations: null });
    assertEquals(await is(agent), [true, null]);

    // One made like one from outside is from there too, with its list.
    const { agent: copy } = await make({ from: "visitor" });
    assertEquals(await is(copy), [true, ["i1"]]);

    // Any agent may carry a list, and the org's version of one of the app's too.
    const { agent: own } = await make({ name: "Maya", tools: ["shell"] });
    assertEquals(await is(own), [false, null]);
    await update(own, { integrations: [] });
    assertEquals(await is(own), [false, []]);
    await update("lead", { integrations: ["i2"] });
    assertEquals(await is("lead"), [false, ["i2"]]);
  } finally {
    await rt.close();
  }
});
