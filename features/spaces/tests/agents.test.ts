/**
 * Where agents work: where their list says. A new space has the org's agents
 * at once, the first answering its new chats; its managers bring others in,
 * choose who answers, and take them out. And who answers in every kind of
 * place: a space, one an agent was taken out of, a Personal space, what
 * several spaces see, and what all do, to members, guests and contacts.
 * (Agents people make are `@pairz/team`'s, tested there.)
 */
import { assertEquals } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Runtime,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models, { type LlmAdapter } from "../../models/mod.ts";
import { type Agent, chat, type Message } from "../../chat/mod.ts";
import { spaces } from "../mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { test } from "../../../testing/mod.ts";
import { leaves, placed, works } from "./placed.ts";

const ana: Actor = { kind: "person", id: "ana" };
const bob: Actor = { kind: "person", id: "bob" };
const refused = (promise: Promise<unknown>) =>
  promise.then(() => "done", (error) => (error as { code?: string }).code ?? "failed");

/** Each agent answers with the first line of its instructions. */
const says: LlmAdapter = {
  async *generate({ instructions }) {
    yield { type: "text", text: (instructions ?? "").split("\n")[0] };
  },
};

type Here = { here: string[]; default: string[]; agents: Record<string, Agent> };

const start = async (more: Record<string, unknown> = {}) => {
  const app = defineFeature({
    name: "app",
    // What several spaces see, as a channel of theirs is.
    collections: { room: { schema: { type: "object" } } },
    actions: {
      "app.agent": defineAction({
        input: { type: "object" },
        run: (ctx, { agent }: { agent: string }) =>
          ctx.as().db.collection("agent").findOne({ _id: agent }),
      }),
      "app.room": defineAction({
        input: { type: "object" },
        run: (ctx, { id, in: list }: { id: string; in: string[] }) =>
          ctx.as().db.collection("room").insertOne({ _id: id, in: list }),
      }),
    },
    resources: {
      ...more,
      shared: { thread: {}, message: {}, room: { list: true } },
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
    features: [models, chat, spaces, placed, identity, contacts, app],
  });
};

/** What answers `text` sent by `actor` in `space` (a new chat), by whom. */
async function ask(rt: Runtime, actor: Actor, space: string, text: string) {
  const { thread } = await rt.call<{ thread: string }>("chat.send", { text, in: space }, { actor });
  await rt.idle();
  const history = await rt.query<Message[]>("message.history", { thread }, { actor });
  return history.filter((m) => m.from !== actor.id).map((m) => `${m.from}: ${m.text}`);
}

const add = (rt: Runtime, space: string, agent: string, by: Actor) => works(rt, agent, space, by);

/** Where the document says an agent works, if it has one. */
const kept = async (rt: Runtime, agent: string) =>
  (await rt.call<{ in: string[] } | null>("app.agent", { agent }))?.in;

test("a new space has the app's default agents; only who works there answers", async () => {
  const rt = await start();
  try {
    const { space: launch } = await rt.call<{ space: string }>("space.create", {
      name: "Launch",
    }, { actor: ana });
    const here = await rt.query<Here>("thread.agents", { in: launch }, { actor: ana });
    assertEquals([here.here, here.default], [["lead"], ["lead"]]);
    assertEquals(await ask(rt, ana, launch, "hello"), ["lead: I lead."]);
    // Scout doesn't work here: naming it is refused, until Ana adds it.
    assertEquals(await refused(ask(rt, ana, launch, "@scout look")), "not_here");
    await add(rt, launch, "scout", ana);
    assertEquals(await ask(rt, ana, launch, "@scout look"), ["scout: I scout."]);
    // She has Scout answer new chats here.
    await rt.call("space.agent", { space: launch, agent: "scout" }, { actor: ana });
    assertEquals(await ask(rt, ana, launch, "hello"), ["scout: I scout."]);
    // Out of Launch, it answers there no more, and Lead answers new chats again.
    await leaves(rt, "scout", launch, ana);
    assertEquals(await ask(rt, ana, launch, "hello"), ["lead: I lead."]);
    assertEquals(await refused(ask(rt, ana, launch, "@scout look")), "not_here");
    // A Personal space has them too.
    const { space: mine } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    assertEquals(await ask(rt, ana, mine, "hello"), ["lead: I lead."]);
  } finally {
    await rt.close();
  }
});

test("the document an agent keeps says only what differs, and putting it back is its manager's", async () => {
  const rt = await start();
  try {
    const space = async (name: string, actor: Actor) =>
      (await rt.call<{ space: string }>("space.create", { name }, { actor })).space;
    const [launch, hr] = [await space("Launch", ana), await space("HR", bob)];
    const here = async (at: string, actor: Actor) =>
      (await rt.query<Here>("thread.agents", { in: at }, { actor })).here;
    // Nobody said anything: nothing is kept.
    assertEquals(await kept(rt, "lead"), undefined);
    // Bob manages HR: he takes Lead out of it, which changes HR alone, and brings it back.
    await leaves(rt, "lead", hr, bob);
    assertEquals(await kept(rt, "lead"), ["*", "*guests", "-", `-${hr}`]);
    assertEquals([await here(hr, bob), await here(launch, ana)], [[], ["lead"]]);
    await works(rt, "lead", hr, bob);
    assertEquals(await kept(rt, "lead"), ["*", "*guests"]);
    // Not out of Launch, nor of them all, which he doesn't manage.
    assertEquals(await refused(leaves(rt, "lead", launch, bob)), "forbidden");
    assertEquals(
      await refused(
        rt.call("seen.set", { on: "agent", id: "lead", in: [hr] }, { actor: bob }),
      ),
      "forbidden",
    );
    // Scout, one the app declares: each brings it into their own space, and out again.
    await works(rt, "scout", launch, ana);
    await works(rt, "scout", hr, bob);
    assertEquals(await here(hr, bob), ["lead", "scout"]);
    await leaves(rt, "scout", hr, bob);
    await leaves(rt, "scout", launch, ana);
    assertEquals(await kept(rt, "scout"), []);
    // An agent that works nowhere reaches nothing; no one is asked to write a document directly.
    assertEquals(await here(launch, ana), ["lead"]);
  } finally {
    await rt.close();
  }
});

test("who answers in every kind of place, and by default", async () => {
  const rt = await start();
  try {
    for (const [id, role] of [["ana", "owner"], ["bob", "member"], ["gus", "guest"]]) {
      await rt.call("org.join", { person: id, role });
    }
    const gus: Actor = { kind: "person", id: "gus" };
    for (const id of ["alpha", "beta", "hr"]) {
      await rt.call("space.create", { id, name: id }, { actor: ana });
    }
    for (const [space, who] of [["alpha", bob], ["alpha", gus]] as const) {
      await rt.call("member.set", { space, member: who, role: "editor" });
    }
    const { space: mine } = await rt.call<{ space: string }>("space.personal", {}, { actor: bob });
    // Who each place has, with who answers by default, to whoever asks.
    const at = async (space: string, actor: Actor) => {
      const team = await rt.query<Here>("thread.agents", { in: space }, { actor });
      return `${team.here.join(" ")}${team.default.length ? ` (${team.default})` : ""}`;
    };
    // A channel of Alpha and Beta, one of all spaces, and one of all but HR.
    await rt.call("app.room", { id: "both", in: ["alpha", "beta"] });
    await rt.call("app.room", { id: "noHr", in: ["*", "-", "-hr"] });
    const places = ["alpha", "beta", "hr", mine, "room:both", "*", "room:noHr"];
    const all = (actor: Actor) => Promise.all(places.map((place) => at(place, actor)));
    assertEquals(new Set(await all(ana)), new Set(["lead (lead)"]));
    // Bob is in Alpha alone: he reads what it sees.
    assertEquals(await all(bob), [
      "lead (lead)",
      "",
      "",
      "lead (lead)",
      "lead (lead)",
      "lead (lead)",
      "lead (lead)",
    ]);
    // Scout in Alpha and Beta: theirs, and the channel's they share. Not the org's.
    await works(rt, "scout", "alpha", ana);
    assertEquals(await at("room:both", ana), "lead (lead)", "Beta doesn't have it");
    await works(rt, "scout", "beta", ana);
    assertEquals(await all(ana), [
      "lead scout (lead)",
      "lead scout (lead)",
      "lead (lead)",
      "lead (lead)",
      "lead scout (lead)",
      "lead (lead)",
      "lead (lead)",
    ]);
    // Out of HR, Lead no longer answers where all spaces read; out of Bob's own, it's only his.
    await leaves(rt, "lead", mine, bob);
    assertEquals([await at(mine, bob), await at("*", bob)], ["", "lead (lead)"]);
    await leaves(rt, "lead", "hr", ana);
    assertEquals([await at("*", bob), await at("room:noHr", bob)], ["", "lead (lead)"]);
    await works(rt, "lead", "hr", ana);
    // The org's default: where several spaces see it, and in spaces that chose nobody.
    await rt.call("seen.set", { on: "agent", id: "scout", in: ["*"] }, { actor: ana });
    await rt.call("space.agent", { space: "*", agent: "scout" }, { actor: ana });
    await rt.call("space.agent", { space: "beta", agent: "lead" }, { actor: ana });
    assertEquals(
      [
        await at("*", ana),
        await at("room:both", ana),
        await at("alpha", ana),
        await at("beta", ana),
      ],
      ["lead scout (scout)", "lead scout (scout)", "lead scout (scout)", "lead scout (lead)"],
    );
    assertEquals(
      await refused(rt.call("space.agent", { space: "*", agent: null }, { actor: bob })),
      "forbidden",
    );
    // A guest meets only the agents open to guests, wherever they are, and nobody in the org's.
    assertEquals([await at("alpha", gus), await at("*", gus)], ["lead (lead)", ""]);
    await rt.call("seen.set", { on: "agent", id: "scout", in: ["*", "*guests"] }, { actor: ana });
    assertEquals(await at("alpha", gus), "lead scout (scout)");
    // No agent, then the org's again.
    await rt.call("space.agent", { space: "alpha", agent: null }, { actor: ana });
    assertEquals(await at("alpha", ana), "lead scout");
    await rt.call("space.agent", { space: "alpha" }, { actor: ana });
    assertEquals(await at("alpha", ana), "lead scout (scout)");
    // Its people: a space's, or everyone in the org but its guests.
    const people = async (space: string) =>
      (await rt.call<{ people: string[] }>("space.roster", { space })).people;
    assertEquals([await people("alpha"), await people("*"), await people("room:both")], [
      ["ana", "bob", "gus"],
      ["ana", "bob"],
      ["ana", "bob", "gus"],
    ]);
  } finally {
    await rt.close();
  }
});

test("the app's own space has the agents it declares there, and those that name it", async () => {
  const rt = await start({ spaces: { line: { name: "Line", agents: ["scout"] } } });
  try {
    await rt.call("org.join", { person: "ana", role: "owner" });
    await rt.call("space.keep", { id: "line" });
    const at = async () =>
      (await rt.query<Here>("thread.agents", { in: "line" }, { actor: ana })).here;
    assertEquals(await at(), ["scout"]);
    await rt.call("seen.set", { on: "agent", id: "lead", in: ["*", "*guests", "line"] }, {
      actor: ana,
    });
    assertEquals(await at(), ["lead", "scout"]);
    assertEquals(
      await refused(
        rt.call("seen.set", { on: "agent", id: "scout", in: ["*"] }, { actor: ana }),
      ),
      "forbidden",
    );
  } finally {
    await rt.close();
  }
});
