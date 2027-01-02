/**
 * Who sees a skill (its list, `in`): spaces of theirs, several or all, guests only when it's
 * marked; its files go with it; a name is used once in a space; and what rc.134 kept, one space or
 * the org's for each, is read the same by everyone as it was, and goes back.
 */
import { assertEquals, assertStringIncludes } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Doc,
  type Runtime,
  type Store,
  unshape,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter } from "../../models/mod.ts";
import { chat, type Prompt } from "../../chat/mod.ts";
import { type ShownSkill, skills } from "../mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { join } from "../../spaces/tests/join.ts";
import { tempFile, test } from "../../../testing/mod.ts";

const person = (id: string): Actor => ({ kind: "person", id });
const [ana, bea, bob, gil, cy] = ["ana", "bea", "bob", "gil", "cy"].map(person);
const silent: LlmAdapter = {
  async *generate() {
    yield await Promise.resolve({ type: "text" as const, text: "ok" });
  },
};
const any = { allow: () => true, record: false, input: { type: "object" as const } };
const app = defineFeature({
  name: "app",
  resources: {
    provider: { s: { adapter: "s" } },
    agents: { lead: { instructions: "I lead.", model: "s/one", default: true } },
  },
  adapters: { llm: { s: silent } },
  actions: {
    // What someone reads of what the skills feature keeps.
    "t.read": {
      ...any,
      run: async (ctx, { of }: { of: string }) =>
        (await ctx.db.collection(of).find({})).map(({ _id }) => _id).sort(),
    },
  },
});
const open = (store: Store, before = false) =>
  createRuntime({
    store,
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      before ? { ...skills, reshapes: {} } : skills,
      app,
    ],
  });

/** Alpha and Beta, which ana's org has; bea runs Alpha, bob is in it, and gil is its guest. */
async function org(rt: Runtime) {
  for (const [who, role] of [["ana", "owner"], ["bea", "member"], ["bob", "member"]]) {
    await rt.call("org.join", { person: who, role });
  }
  await rt.call("org.join", { person: "gil", role: "guest" });
  const made = async (name: string) =>
    (await rt.call<{ space: string }>("space.create", { name }, { actor: ana })).space;
  const [alpha, beta] = [await made("Alpha"), await made("Beta")];
  await join(rt, alpha, bea, "manager", ana);
  await join(rt, alpha, bob, "editor", ana);
  await join(rt, alpha, gil, "editor", ana);
  return { alpha, beta };
}
const code = (promise: Promise<unknown>) =>
  promise.then(() => "done", (error) => `${error.code}: ${error.message}`);
const made = async (rt: Runtime, place: string, name: string, actor = ana) =>
  (await rt.call<{ skill: string }>("skill.create", {
    in: place,
    name,
    description: `About ${name}.`,
    instructions: `Do ${name}.`,
    files: [{ path: "more.md", text: name }],
  }, { actor })).skill;
const names = async (rt: Runtime, place: string, actor: Actor) =>
  (await rt.query<ShownSkill[]>("skill.list", { in: place }, { actor })).map((s) => s.name);
const reads = (rt: Runtime, of: string, actor: Actor) =>
  rt.call<string[]>("t.read", { of }, { actor });
const north = (who: Actor, at: string, more = {}): Actor => ({
  kind: "agent",
  id: "lead",
  for: who,
  in: at,
  ...more,
});

test("a skill of several spaces, or of all: who reads it, changes it and says who sees it", async () => {
  const rt = await open(memoryStore());
  try {
    const { alpha, beta } = await org(rt);
    const [weekly, house, secret] = [
      await made(rt, alpha, "weekly", bea),
      await made(rt, "*", "house"),
      await made(rt, beta, "secret"),
    ];
    assertEquals(await names(rt, alpha, bob), ["house", "weekly"]);
    assertEquals(await names(rt, alpha, gil), ["weekly"]);
    assertEquals(await names(rt, "*", ana), ["house", "secret", "weekly"]);
    assertEquals(await names(rt, "*", bob), ["house", "weekly"]);

    // Who may not: bob in Alpha, and bea what all spaces see, or Beta, which isn't hers.
    const see = (id: string, list: string[], actor: Actor) =>
      rt.call("seen.set", { on: "skill", id, in: list }, { actor });
    const refusals = [
      await code(made(rt, alpha, "mine", bob)),
      await code(made(rt, "*", "mine", bea)),
      await code(rt.call("skill.update", { skill: house, name: "x" }, { actor: bea })),
      await code(see(weekly, [alpha, beta], bea)),
      await code(see(weekly, ["*"], bea)),
      await code(see(weekly, [beta], bob)),
      await code(see(secret, [alpha], bea)),
    ].map((said) => said.split(":")[0]);
    assertEquals(refusals, [...Array(6).fill("forbidden"), "not_found"]);

    // Shown to Beta too: one skill, its files with it, which now takes managing both to change.
    await see(weekly, [alpha, beta], ana);
    assertEquals(await names(rt, beta, ana), ["house", "secret", "weekly"]);
    const file = `${weekly}:more.md`;
    for (const actor of [bob, gil, north(ana, beta), north(bob, alpha)]) {
      assertEquals(
        (await reads(rt, "skillFile", actor)).includes(file),
        true,
        JSON.stringify(actor),
      );
    }
    for (const actor of [cy, { kind: "contact", id: "c" }, { kind: "public", id: "" }]) {
      assertEquals(await reads(rt, "skillFile", actor), [], JSON.stringify(actor));
      assertEquals(await reads(rt, "skill", actor), []);
    }
    assertEquals(
      (await code(rt.call("skill.delete", { skill: weekly }, { actor: bea }))).split(":")[0],
      "forbidden",
    );
    await rt.call("skill.update", {
      skill: weekly,
      instructions: "Twice.",
      files: [{ path: "new.md", text: "n" }],
    }, { actor: ana });
    assertEquals(
      (await rt.query<{ text: string }>("skill.read", { skill: weekly, file: "new.md" }, {
        actor: bob,
      })).text,
      "n",
    );

    // A name once in a space: refused as it's made, renamed or shown there, saying where.
    assertEquals(
      await code(made(rt, "*", "weekly")),
      'invalid: There\'s already a skill called "weekly" in Alpha, Beta: pick another name.',
    );
    assertEquals(
      await code(made(rt, alpha, "house", bea)),
      'invalid: There\'s already a skill called "house" here: pick another name.',
    );
    assertEquals(
      await code(made(rt, "*", "house")),
      'invalid: All spaces have a skill called "house" already: pick another name.',
    );
    const own = await made(rt, beta, "other");
    await rt.call("skill.update", { skill: own, name: "local" }, { actor: ana });
    await made(rt, alpha, "local", bea);
    assertEquals(
      await code(see(own, ["*"], ana)),
      'invalid: There\'s already a skill called "local" in Alpha: pick another name.',
    );
    // All but Alpha, which has its own.
    await see(own, ["*", `-${alpha}`], ana);
    assertEquals(await names(rt, alpha, ana), ["house", "local", "weekly"]);

    // Bea takes Alpha off what all spaces see, and can't put it back.
    await see(house, ["*", "-", `-${alpha}`], bea);
    assertEquals(await names(rt, alpha, bob), ["local", "weekly"]);
    assertEquals((await code(see(house, ["*"], bea))).split(":")[0], "not_found");
    // For guests too: its agents have it for them.
    await see(house, ["*", "*guests"], ana);
    assertEquals(await names(rt, alpha, gil), ["house", "local", "weekly"]);
    assertEquals(
      (await reads(rt, "skillFile", north(gil, alpha))).includes(`${house}:more.md`),
      true,
    );
    // An agent from outside has only what names where it works.
    assertEquals(
      (await reads(rt, "skill", north(bob, alpha, { outside: { integrations: [] } }))).includes(
        house,
      ),
      false,
    );
  } finally {
    await rt.close();
  }
});

for (
  const [store, make] of Object.entries({
    memory: () => {
      const kept = memoryStore();
      return () => kept;
    },
    sqlite: () => {
      const path = tempFile(".sqlite");
      return () => sqliteStore({ path });
    },
  })
) {
  test(`${store}: what rc.134 kept goes on as it was, for everyone, and back`, async () => {
    const opened = make();
    let rt = await open(await opened(), true);
    const { alpha, beta } = await org(rt);
    await rt.call("space.personal", {}, { actor: bob });
    await rt.close();
    const at = "2026-12-28T10:00:00.000Z";
    const skill = (_id: string, place: string) => ({
      _id,
      in: place,
      name: `${_id}-skill`,
      description: `About ${_id}.`,
      size: 3,
      files: [{ path: "more.md", size: 1 }],
      by: "person:ana",
      at,
    });
    const file = (one: string, place: string, path: string, text: string) => ({
      _id: `${one}:${path}`,
      skill: one,
      in: place,
      path,
      text,
    });
    const places = { a: alpha, b: beta, o: "*", p: "personal:bob" };
    const was: Record<string, Doc[]> = {
      skill: Object.entries(places).map(([id, place]) => skill(id, place)),
      skillFile: Object.entries(places).flatMap(([id, place]) => [
        file(id, place, "SKILL.md", `Do ${id}.`),
        file(id, place, "more.md", "m"),
      ]),
    };
    let kept = await opened();
    let { epoch } = await kept.open();
    await kept.transaction(epoch, async (tx) => {
      for (const [collection, docs] of Object.entries(was)) await tx.insert(collection, docs);
    });
    await kept.close();

    rt = await open(await opened());
    const ids = (all: string[]) => [...new Set(all.map((id) => id.split(":")[0]))].join("");
    // Each, with its files, for who read it: a guest the org's too.
    for (
      const [actor, sees] of [
        [ana, "abop"],
        [bob, "aop"],
        [gil, "ao"],
        [cy, ""],
        [north(ana, alpha), "ao"],
        [north(gil, alpha), "ao"],
        [north(bob, alpha), "aop"],
        [north(bob, "personal:bob"), "aop"],
        [{ kind: "contact", id: "c" }, ""],
      ] as [Actor, string][]
    ) {
      for (const each of ["skill", "skillFile"]) {
        assertEquals(ids(await reads(rt, each, actor)), sees, `${each} ${JSON.stringify(actor)}`);
      }
    }
    // The prompt of a chat of one space: the same words as before, and its own alone.
    const { thread } = await rt.call<{ thread: string }>("chat.send", { text: "hi", in: alpha }, {
      actor: bob,
    });
    await rt.idle();
    const prompt = await rt.query<Prompt>("thread.prompt", { thread, agent: "lead" }, {
      actor: bob,
    });
    const listed = prompt.system.find((part) => part.includes("Skills you have:"))!;
    assertStringIncludes(
      listed,
      "Skills you have:\n- a-skill: About a.\n- o-skill: About o.\n",
    );
    assertEquals(listed.includes("p-skill"), false);
    await rt.close();

    kept = await opened();
    ({ epoch } = await kept.open());
    await unshape(kept, epoch, skills.reshapes!);
    for (const [collection, docs] of Object.entries(was)) {
      assertEquals(
        await kept.find(collection, {}, { sort: { _id: 1 } }),
        docs.sort((a, b) => a._id < b._id ? -1 : 1),
      );
    }
    await kept.close();
  });
}
