/**
 * Variables of several spaces, or all of them: who reads, makes, changes and takes one off; what
 * runs in each space is given, and never a Personal one's what it doesn't name; a name once in
 * each space, two made at once too, saying where; nothing for guests; no secret kept in the
 * clear anywhere; and what rc.134 kept goes on, and back.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Doc,
  type Runtime,
  type Store,
  unshape,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models from "../../models/mod.ts";
import { chat } from "../../chat/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { computers, type EnvVar } from "../mod.ts";
import { seal } from "../lib/seal.ts";
import { tempFile, test } from "../../../testing/mod.ts";

const KEY = "a long secret that seals the app's secrets at rest";
const SECRET = "sk-live-0123456789abcdef";
const AT = "2026-12-28T10:00:00.000Z";

const app = defineFeature({
  name: "app",
  resources: {
    shared: { thread: {}, message: {} },
    computers: { approve: [], key: KEY },
    agents: { lead: { instructions: "I lead.", model: "fake/echo", default: true } },
  },
  actions: {
    "t.put": defineAction({
      input: { type: "object" },
      run: async (ctx, { docs }: { docs: [string, Doc][] }) => {
        for (const [c, d] of docs) await ctx.as().db.collection(c).insertOne(d);
      },
    }),
    "t.find": defineAction({
      input: { type: "object" },
      run: (ctx, { c }: { c: string }) => ctx.as().db.collection(c).find({}),
    }),
  },
});

const features = [models, chat, spaces, identity, contacts, computers, app];
const person = (id: string): Actor => ({ kind: "person", id });
/** An agent at work for someone, in a space. */
const agent = (who: string, at: string) =>
  ({ kind: "agent", id: "lead", for: person(who), in: at }) as unknown as Actor;

const member = (space: string, who: string, role: string): [string, Doc] => [
  "member",
  { _id: `${space}|${who}`, space, member: who, role },
];
const space = (id: string, name: string, more: Doc | Record<string, unknown> = {}) =>
  ["space", { _id: id, name, kind: "shared", ...more }] as [string, Doc];

/**
 * Alpha, Beta and HR. Own runs the org; Al manages Alpha and Beta, Bob edits Alpha, Nia is in the
 * org and in no space, Gia is a guest in Alpha; Bob and Gia have a Personal space.
 */
async function start(store: Store = memoryStore()) {
  const rt = await createRuntime({ store, features });
  await rt.call("t.put", {
    docs: [
      space("alpha", "Alpha"),
      space("beta", "Beta"),
      space("hr", "HR"),
      space("personal:bob", "Bob", { kind: "personal", owner: "bob" }),
      space("personal:gia", "Gia", { kind: "personal", owner: "gia" }),
      member("*", "person:own", "owner"),
      ...["al", "bob", "nia"].map((who) => member("*", `person:${who}`, "member")),
      member("*", "person:gia", "guest"),
      member("alpha", "person:al", "manager"),
      member("beta", "person:al", "manager"),
      member("alpha", "person:bob", "editor"),
      member("alpha", "person:gia", "editor"),
      member("personal:bob", "person:bob", "manager"),
      member("personal:gia", "person:gia", "manager"),
    ],
  });
  return rt;
}

type At = string | string[];
const as = (rt: Runtime, actor: Actor | string) => {
  const who = { actor: typeof actor === "string" ? person(actor) : actor };
  return {
    set: (at: At, name: string, more: Record<string, unknown> = { value: "1" }) =>
      rt.call<EnvVar>("env.set", { in: at, name, ...more }, who),
    unset: (at: At, name: string) =>
      rt.call<{ removed: boolean }>("env.unset", { in: at, name }, who),
    seen: (id: string, at: string[]) => rt.call("seen.set", { on: "envVar", id, in: at }, who),
    here: async (at: string) =>
      (await rt.query<EnvVar[]>("envVar.here", { in: at }, who)).map((v) => v.name),
  };
};
const given = (rt: Runtime, at: string) =>
  rt.call<Record<string, string>>("env.values", { in: at });
const refusal = (call: Promise<unknown>) => call.then(() => "done", (e) => String(e.message));

for (
  const [name, store] of Object.entries({
    memory: () => memoryStore(),
    sqlite: async () => await sqliteStore({ path: await tempFile() }),
  })
) {
  test(`${name}: all spaces' variables: what runs in each is given them, and who reads and changes them`, async () => {
    const rt = await start(await store());
    try {
      const own = as(rt, "own");
      const all = await own.set("*", "API_KEY", { value: SECRET, secret: true });
      await own.set("*", "REGION", { value: "eu" });
      await as(rt, "al").set("alpha", "ALPHAS", { value: "a" });
      await as(rt, "al").set(["beta", "alpha"], "BOTH", { value: "b" });
      await as(rt, "bob").set("personal:bob", "MINE", { value: "m" });

      const org = { API_KEY: SECRET, REGION: "eu" };
      assertEquals(await given(rt, "alpha"), { ...org, ALPHAS: "a", BOTH: "b" });
      assertEquals(await given(rt, "beta"), { ...org, BOTH: "b" });
      assertEquals(await given(rt, "hr"), org);
      // A new one has what all spaces have; someone's own space, only its own.
      await rt.call("t.put", { docs: [space("new", "New")] });
      assertEquals(await given(rt, "new"), org);
      assertEquals(await given(rt, "personal:bob"), { MINE: "m" });
      assertEquals(await given(rt, "personal:gia"), {});
      // Where several spaces see what's there, only what each of them has.
      await rt.call("t.put", {
        docs: [["thread", { _id: "two", in: ["alpha", "beta"], channel: true, at: AT }]],
      });
      assertEquals(await given(rt, "thread:two"), { ...org, BOTH: "b" });
      assertEquals(await given(rt, "*"), org);

      const everyone: [string | Actor, string, string[]][] = [
        ["own", "*", ["ALPHAS", "API_KEY", "BOTH", "REGION"]],
        ["bob", "*", ["ALPHAS", "API_KEY", "BOTH", "REGION"]],
        ["bob", "alpha", ["ALPHAS", "API_KEY", "BOTH", "REGION"]],
        ["bob", "personal:bob", ["MINE"]],
        ["bob", "beta", ["API_KEY", "BOTH", "REGION"]],
        ["nia", "*", ["API_KEY", "REGION"]],
        // A guest: what their space has, and nothing all spaces do.
        ["gia", "alpha", ["ALPHAS", "BOTH"]],
        ["gia", "*", ["ALPHAS", "BOTH"]],
        ["cy", "*", []],
        ["cy", "alpha", []],
        [agent("bob", "alpha"), "alpha", ["ALPHAS", "API_KEY", "BOTH", "REGION"]],
        [agent("gia", "alpha"), "alpha", ["ALPHAS", "BOTH"]],
        [agent("nia", "*"), "*", ["API_KEY", "REGION"]],
      ];
      for (const [who, at, names] of everyone) {
        assertEquals(await as(rt, who).here(at), names, `${JSON.stringify(who)} at ${at}`);
      }

      // Made, changed and taken away by who manages all that have it.
      const owners = "Only the org's owners and admins change what all spaces";
      for (const who of ["al", "bob", "nia", "gia", "cy", agent("own", "alpha")]) {
        assertStringIncludes(await refusal(as(rt, who).set("*", "NEW")), owners);
        assertStringIncludes(await refusal(as(rt, who).unset("*", "REGION")), owners);
      }
      assertStringIncludes(
        await refusal(as(rt, "bob").set(["alpha", "beta"], "BOTH")),
        "Only those who manage every space that has this variable",
      );
      assertStringIncludes(await refusal(as(rt, "al").set(["alpha", "hr"], "X")), "every space");
      await as(rt, "al").set(["alpha", "beta"], "BOTH", { value: "c" });
      assertEquals((await given(rt, "beta")).BOTH, "c");
      // Changed without its value, a secret keeps it.
      assertEquals((await own.set("*", "API_KEY", { computers: false }))._id, all._id);
      assertEquals((await given(rt, "hr")).API_KEY, SECRET);
      assertEquals(await own.unset("*", "REGION"), { removed: true });
      assertEquals(await own.unset("alpha", "API_KEY"), { removed: false }, "not Alpha's own");

      // What's kept, and what was done, never say the secret.
      for (const c of ["envVar", "sys.log", "sys.events", "sys.jobs", "sys.calls"]) {
        const docs = await rt.call("t.find", { c }).catch(() => []);
        assert(!JSON.stringify(docs).includes(SECRET), c);
      }
    } finally {
      await rt.close();
    }
  });
}

test("a name is there once in each space: refused, saying where, unless it's left out", async () => {
  const rt = await start();
  try {
    const [own, al] = [as(rt, "own"), as(rt, "al")];
    await own.set("hr", "TOKEN", { value: "hr's" });
    assertEquals(
      await refusal(own.set("*", "TOKEN")),
      "HR has TOKEN already. Leave it out of this one, or remove that one.",
    );
    const { _id } = await own.set(["*", "-hr"], "TOKEN", { value: "all's" });
    assertEquals(await given(rt, "hr"), { TOKEN: "hr's" });
    assertEquals(await given(rt, "alpha"), { TOKEN: "all's" });
    assertStringIncludes(await refusal(own.seen(_id, ["*"])), "HR has TOKEN already");
    await own.set("*", "ONE");
    assertEquals(
      await refusal(own.set(["*", "-hr"], "ONE")),
      "All spaces have ONE already: change that one.",
    );
    await own.unset("*", "ONE");

    // To give Alpha its own, whoever manages it leaves it out of all spaces' first.
    assertEquals(
      await refusal(al.set("alpha", "TOKEN", { value: "alpha's" })),
      "Alpha has TOKEN already, with other spaces. To give Alpha its own, leave it out of that one first.",
    );
    await al.seen(_id, ["*", "-hr", "-alpha"]);
    await al.set("alpha", "TOKEN", { value: "alpha's" });
    assertEquals(await given(rt, "alpha"), { TOKEN: "alpha's" });
    assertEquals(await given(rt, "beta"), { TOKEN: "all's" });
    // Someone's own space isn't among all of them: its TOKEN is no clash, and theirs to keep.
    await as(rt, "bob").set("personal:bob", "TOKEN", { value: "bob's" });
    await own.set("*", "OTHER");
    await as(rt, "bob").set("personal:bob", "OTHER", { value: "bob's" });
    assertEquals(await given(rt, "personal:bob"), { TOKEN: "bob's", OTHER: "bob's" });

    // Never a guest's, nor for spaces that aren't there, nor someone's own space among others.
    const guests = "it can't be opened to guests";
    assertStringIncludes(await refusal(own.seen(_id, ["*", "*guests"])), guests);
    assertStringIncludes(await refusal(own.set(["*", "*guests"], "OPEN")), guests);
    assertStringIncludes(await refusal(own.set(["alpha", "none"], "X")), "isn't there");
    assertStringIncludes(await refusal(own.set(["alpha", "personal:bob"], "X")), "one person's");
    assertStringIncludes(await refusal(al.seen(_id, ["*"])), "Only the org's owners and admins");

    // An app's own goes with the app, in its space, whatever its space's says.
    const its = await own.set("alpha", "TOKEN", { app: "p1", value: "app's" });
    assertStringIncludes(await refusal(own.seen(its._id, ["*"])), "stays with it");
    assertStringIncludes(
      await refusal(own.set("*", "X", { app: "p1", value: "1" })),
      "in its space",
    );
    assertEquals(await rt.call("env.values", { in: "alpha", app: "p1" }), {
      TOKEN: "app's",
      OTHER: "1",
    });

    // Two at once: one of them.
    for (const pair of [["*", "beta"], ["beta", ["alpha", "beta"]], ["*", "*"]] as [At, At][]) {
      const name = `RACE_${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
      await Promise.all(pair.map((at) => refusal(own.set(at, name))));
      const kept = (await rt.call<EnvVar[]>("t.find", { c: "envVar" })).filter((v) =>
        v.name === name
      );
      assertEquals(kept.length, 1, pair.join(" and "));
    }
  } finally {
    await rt.close();
  }
});

test("what rc.134 kept goes on: each in the one space it had, its secrets open; and back", async () => {
  const store = memoryStore();
  await (await start(store)).close();
  const _id = "alpha||API_KEY";
  const before = [
    { _id, name: "API_KEY", secret: true, sealed: await seal(KEY, _id, SECRET), hint: "••••cdef" },
    { _id: "alpha|p1|PORT", name: "PORT", app: "p1", secret: false, value: "80" },
  ].map((v) => ({ ...v, space: "alpha", computers: true, by: "al", at: AT }));
  let { epoch } = await store.open();
  await store.transaction(epoch, async (tx) => {
    await tx.insert("envVar", before);
    await tx.delete("sys.upgrades", { _id: "envVar.seen" }, { many: true });
  });
  const rt = await createRuntime({ store, features });
  assertEquals(await as(rt, "bob").here("alpha"), ["API_KEY"]);
  assertEquals(await given(rt, "alpha"), { API_KEY: SECRET });
  assertEquals(await rt.call("env.values", { in: "alpha", app: "p1" }), {
    API_KEY: SECRET,
    PORT: "80",
  });
  // Given to more, it's the same secret, still open.
  await as(rt, "al").seen(_id, ["alpha", "beta"]);
  assertEquals(await given(rt, "beta"), { API_KEY: SECRET });
  await rt.close();

  ({ epoch } = await store.open());
  await unshape(store, epoch, computers.reshapes!);
  const back = (await store.find("envVar", {})).toSorted((a, b) => a._id.localeCompare(b._id));
  assertEquals(back, before.toSorted((a, b) => a._id.localeCompare(b._id)));
});
