/**
 * Who sees what, by its list (`in`, lib/seen.ts): every kind of reader, over things seen by one
 * space, several, all, all but one, and guests too: what each reads, works on, makes, takes away,
 * and may show to others; and what's part of a thing with it. Ana's Alpha and Beta are squads, and
 * HR is left out of one thing.
 */
import { assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Doc,
  type Filter,
  type Runtime,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import { identity } from "../../identity/mod.ts";
import { spaces } from "../mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";
import { placed } from "./placed.ts";

/** What's here, by who sees it. */
const LISTS: Record<string, string[]> = {
  alpha: ["alpha"],
  beta: ["beta"],
  both: ["alpha", "beta"],
  org: ["*"],
  noHr: ["*", "-", "-hr"],
  orgAlpha: ["*", "alpha"],
  open: ["*", "*guests"],
  hr: ["hr"],
  bobs: ["personal:bob"],
};

type In = { c: string; id?: string; f?: Filter; d?: Doc; set?: Record<string, unknown> };
const any = { input: { type: "object" as const }, allow: () => true };
const list = {
  schema: {
    type: "object" as const,
    properties: { in: { type: "array" as const, items: { type: "string" as const } } },
  },
  indexes: [["in"]],
};
const app = defineFeature({
  name: "app",
  collections: { thing: list, gear: list, note: { schema: { type: "object" } } },
  actions: {
    "t.put": defineAction({
      ...any,
      allow: undefined,
      run: async (ctx, { docs }: { docs: [string, Doc][] }) => {
        for (const [c, d] of docs) {
          await ctx.as().db.collection(c).replaceOne({ _id: d._id }, d, { upsert: true });
        }
      },
    }),
    "t.find": defineAction({
      ...any,
      run: async (ctx, { c, f }: In) =>
        (await ctx.db.collection(c).find(f ?? {})).map((d) => d._id).sort(),
    }),
    "t.set": defineAction({
      ...any,
      run: async (ctx, { c, id, set }: In) =>
        (await ctx.db.collection(c).updateOne({ _id: id! }, { $set: set! })).matchedCount,
    }),
    "t.delete": defineAction({
      ...any,
      run: async (ctx, { c, id }: In) =>
        (await ctx.db.collection(c).deleteOne({ _id: id! })).deletedCount,
    }),
    "t.insert": defineAction({
      ...any,
      run: async (ctx, { c, d }: In) => {
        await ctx.db.collection(c).insertOne(d!);
        return 1;
      },
    }),
  },
  resources: {
    shared: {
      thing: { list: true },
      gear: { list: true, write: "manage" },
      note: { part: "thing" },
    },
  },
});

const person = (id: string): Actor => ({ kind: "person", id });
const north = (id: string, at: string): Actor => ({
  kind: "agent",
  id: "north",
  for: person(id),
  in: at,
});
const member = (space: string, who: string, role: string): [string, Doc] => [
  "member",
  { _id: `${space}|${who}`, space, member: who, role },
];

const notePlace = (id: string) =>
  LISTS[id].length === 1 ? LISTS[id][0] : id === "open" ? "*guests" : `thing:${id}`;
const things = (): [string, Doc][] =>
  Object.entries(LISTS).flatMap(([id, list]): [string, Doc][] => [
    ["thing", { _id: id, in: list, n: 0 }],
    ["gear", { _id: id, in: list, n: 0 }],
    ["note", { _id: `n-${id}`, in: notePlace(id), thing: id }],
  ]);

async function start(store: Store): Promise<Runtime> {
  const runtime = await createRuntime({ store, features: [identity, spaces, placed, app] });
  await runtime.call("t.put", {
    docs: [
      ...["alpha", "beta", "hr"].map((id): [string, Doc] => [
        "space",
        { _id: id, name: id, kind: "shared" },
      ]),
      ["space", { _id: "personal:bob", name: "Personal", kind: "personal", owner: "bob" }],
      ["space", { _id: "personal:own", name: "Personal", kind: "personal", owner: "own" }],
      member("*", "person:own", "owner"),
      ...["bob", "al", "dee", "hal", "nia"].map((p) => member("*", `person:${p}`, "member")),
      member("*", "person:gus", "guest"),
      member("personal:bob", "person:bob", "manager"),
      member("personal:own", "person:own", "manager"),
      member("alpha", "person:bob", "editor"),
      member("alpha", "person:al", "manager"),
      member("alpha", "person:dee", "manager"),
      member("beta", "person:dee", "manager"),
      member("hr", "person:hal", "manager"),
      ["agent", { _id: "north", name: "North", in: ["alpha", "beta", "hr", "personal:bob"] }],
      ["agent", {
        _id: "south",
        name: "South",
        in: ["alpha", "beta", "hr", "personal:bob", "personal:own"],
      }],
      ...things(),
    ],
  });
  return runtime;
}

/** Each reader: what they see; work on; manage; and take away (of things anyone writes). */
const READERS: [string, Actor, {
  sees: string;
  works: string;
  manages: string;
  deletes: string;
}][] = [
  ["who runs the org", person("own"), {
    sees: "alpha beta bobs both hr noHr open org orgAlpha",
    works: "alpha beta bobs both hr noHr open org orgAlpha",
    manages: "alpha beta bobs both hr noHr open org orgAlpha",
    deletes: "alpha beta bobs both hr noHr open org orgAlpha",
  }],
  ["Alpha's admin", person("al"), {
    sees: "alpha both noHr open org orgAlpha",
    works: "alpha both noHr open org orgAlpha",
    manages: "alpha",
    deletes: "alpha",
  }],
  ["a member of Alpha", person("bob"), {
    sees: "alpha bobs both noHr open org orgAlpha",
    works: "alpha bobs both noHr open org orgAlpha",
    manages: "bobs",
    deletes: "alpha bobs",
  }],
  ["an admin of Alpha and Beta", person("dee"), {
    sees: "alpha beta both noHr open org orgAlpha",
    works: "alpha beta both noHr open org orgAlpha",
    manages: "alpha beta both",
    deletes: "alpha beta both",
  }],
  ["HR's admin", person("hal"), {
    sees: "hr open org orgAlpha",
    works: "hr open org orgAlpha",
    manages: "hr",
    deletes: "hr",
  }],
  ["a member in no space", person("nia"), {
    sees: "noHr open org orgAlpha",
    works: "noHr open org orgAlpha",
    manages: "",
    deletes: "",
  }],
  ["the public", { kind: "public", id: "public" }, {
    sees: "",
    works: "",
    manages: "",
    deletes: "",
  }],
  ["a contact", { kind: "contact", id: "c1" }, { sees: "", works: "", manages: "", deletes: "" }],
  ["North in Alpha, for Bob", north("bob", "alpha"), {
    sees: "alpha bobs both noHr open org orgAlpha",
    works: "alpha both orgAlpha",
    manages: "",
    deletes: "alpha",
  }],
  ["North in Alpha, for who runs the org", north("own", "alpha"), {
    sees: "alpha both noHr open org orgAlpha",
    works: "alpha both orgAlpha",
    manages: "",
    deletes: "alpha",
  }],
  ["North in HR, for its admin", north("hal", "hr"), {
    sees: "hr open org orgAlpha",
    works: "hr",
    manages: "",
    deletes: "hr",
  }],
  ["North in Bob's Personal space", north("bob", "personal:bob"), {
    sees: "alpha bobs both noHr open org orgAlpha",
    works: "alpha bobs both noHr open org orgAlpha",
    manages: "",
    deletes: "alpha bobs",
  }],
  ["South in the Personal space of who runs the org", {
    ...north("own", "personal:own"),
    id: "south",
  }, {
    sees: "alpha beta bobs both hr noHr open org orgAlpha",
    works: "alpha beta bobs both hr noHr open org orgAlpha",
    manages: "",
    deletes: "alpha beta bobs both hr",
  }],
  ["North in an org channel, for Bob", north("bob", "*"), {
    sees: "bobs open org orgAlpha",
    works: "open org orgAlpha",
    manages: "",
    deletes: "",
  }],
  ["North in an org channel, for who runs the org", north("own", "*"), {
    sees: "open org orgAlpha",
    works: "open org orgAlpha",
    manages: "",
    deletes: "open org",
  }],
  ["North where guests are too, for Bob", north("bob", "*guests"), {
    sees: "bobs open",
    works: "open",
    manages: "",
    deletes: "",
  }],
  ["North in a channel of Alpha and Beta, for Bob", north("bob", "thing:both"), {
    sees: "bobs both noHr open org orgAlpha",
    works: "both noHr open org orgAlpha",
    manages: "",
    deletes: "",
  }],
  ["North in a channel of Alpha and Beta, for who manages both", north("dee", "thing:both"), {
    sees: "both noHr open org orgAlpha",
    works: "both noHr open org orgAlpha",
    manages: "",
    deletes: "both",
  }],
];

const stores: [string, () => Promise<Store>][] = [
  ["memory", () => Promise.resolve(memoryStore())],
  ["SQLite", async () => await sqliteStore({ path: await tempFile() })],
  [
    "PGlite",
    async () => await postgresStore({ url: ":memory:" }),
  ],
];

for (const [name, store] of stores) {
  test(`seen by: what each reader sees, works on, manages and takes away (${name})`, async () => {
    const runtime = await start(await store());
    for (const [who, actor, want] of READERS) {
      const call = <R>(action: string, input: In) =>
        runtime.call<R>(action, input, { actor }).catch((error) => {
          if (["forbidden", "needs_approval"].includes(error.code)) return 0 as R;
          throw error;
        });
      const sees = await call<string[]>("t.find", { c: "thing" });
      assertEquals(sees.join(" "), want.sees, `${who} sees`);
      assertEquals(
        (await call<string[]>("t.find", { c: "note" })).join(" "),
        want.sees.split(" ").filter(Boolean).map((id) => `n-${id}`).join(" "),
        `${who} sees what's part of them`,
      );
      const did = { works: [] as string[], manages: [] as string[], deletes: [] as string[] };
      for (const id of Object.keys(LISTS).sort()) {
        if (
          (await call<string[]>("t.find", { c: "note", f: { thing: id } })).length !==
            (sees.includes(id) ? 1 : 0)
        ) throw new Error(`${who}: what's part of "${id}", asked by it`);
        const n = Math.random();
        if (await call("t.set", { c: "thing", id, set: { n } })) did.works.push(id);
        if (await call("t.set", { c: "gear", id, set: { n } })) did.manages.push(id);
        // Nobody shows something to who isn't on its list by a plain write.
        for (const to of [[...LISTS[id], "beta"], ["*"], ["*", "*guests"]]) {
          const may = want.deletes.split(" ").includes(id) &&
            (who === "who runs the org" || (to.includes("beta") && !to.includes("*") &&
              (who.includes("Alpha and Beta") || who.startsWith("South"))));
          if (may || to.join() === LISTS[id].join()) continue;
          if (!await call("t.set", { c: "thing", id, set: { in: to } })) continue;
          if (!(who.includes("org channel, for who runs") && LISTS[id].includes("*"))) {
            throw new Error(`${who} showed "${id}" to ${to}`);
          }
          await runtime.call("t.put", { docs: things() });
        }
        if (await call("t.delete", { c: "thing", id })) {
          did.deletes.push(id);
          await runtime.call("t.put", { docs: things() });
        }
      }
      assertEquals(did.works.join(" "), want.works, `${who} works on`);
      assertEquals(did.manages.join(" "), want.manages, `${who} manages`);
      assertEquals(did.deletes.join(" "), want.deletes, `${who} takes away`);
    }
    await runtime.close();
  });
}

test("seen by: guests see what names a space of theirs, and what's open to them", async () => {
  const runtime = await start(memoryStore());
  await runtime.call("t.put", { docs: [member("alpha", "person:gus", "editor")] });
  const sees = async (actor: Actor, c = "thing") =>
    (await runtime.call<string[]>("t.find", { c }, { actor })).join(" ");
  assertEquals(await sees(person("gus")), "alpha both open orgAlpha");
  // They read what's open to guests, and work on what names their space.
  const set = (id: string) =>
    runtime.call<number>("t.set", { c: "thing", id, set: { n: 1 } }, { actor: person("gus") });
  assertEquals([await set("open"), await set("orgAlpha"), await set("org")], [0, 1, 0]);
  // Left out of what all spaces see, a space's guests don't see it, unless another of theirs does.
  const out = { _id: "noAlpha", in: ["*", "*guests", "-", "-alpha"] };
  await runtime.call("t.put", { docs: [["thing", out]] });
  const noAlpha = async () => (await sees(person("gus"))).split(" ").includes("noAlpha");
  assertEquals(await noAlpha(), false);
  await runtime.call("t.put", { docs: [member("beta", "person:gus", "viewer")] });
  assertEquals(await noAlpha(), true);
  await runtime.call("t.put", { docs: [["thing", { ...out, in: ["hr"] }]] });
  // Guests read what North says in Alpha: what isn't theirs to read, it doesn't bring up. What it
  // works with (`manage`) is as ever.
  assertEquals(await sees(north("bob", "alpha")), "alpha bobs both open orgAlpha");
  assertEquals(
    await sees(north("bob", "alpha"), "gear"),
    "alpha bobs both noHr open org orgAlpha",
  );
  assertEquals(await sees(north("gus", "alpha"), "gear"), "alpha both open orgAlpha");
  await runtime.close();
});

test("seen by: who's in the org is for those with a role there, not for someone in a space alone", async () => {
  const runtime = await start(memoryStore());
  await runtime.call("t.put", { docs: [member("beta", "person:rae", "viewer")] });
  const people = (who: string, f: Filter) =>
    runtime.call<string[]>("t.find", { c: "member", f }, { actor: person(who) });
  for (const f of [{}, { space: "*" }]) {
    assertEquals((await people("rae", f)).filter((id) => id.startsWith("*|")), []);
    assertEquals((await people("nia", f)).filter((id) => id.startsWith("*|")).length, 7);
  }
  assertEquals((await people("rae", {})).every((id) => id.startsWith("beta|")), true);
  await runtime.close();
});

test("seen.set: who may say who sees something, and what it keeps", async () => {
  const runtime = await start(memoryStore());
  const set = (who: Actor, id: string, list: string[], on = "thing") =>
    runtime.call<{ in: string[] }>("seen.set", { on, id, in: list }, { actor: who })
      .then((r) => r.in, (error) => error.code);
  // A member shows Alpha's to Alpha only; who's in both, to both; the org's admins to all.
  assertEquals(await set(person("bob"), "alpha", ["alpha", "beta"]), "forbidden");
  assertEquals(await set(person("bob"), "alpha", ["*"]), "forbidden");
  assertEquals(await set(person("dee"), "alpha", ["beta", "alpha"]), ["alpha", "beta"]);
  assertEquals(await set(person("own"), "alpha", ["*", "-hr", "*guests"]), [
    "*",
    "*guests",
    "-",
    "-hr",
  ]);
  // Alpha's admin takes Alpha off what others see too, and nothing else.
  assertEquals(await set(person("al"), "both", ["beta"]), ["beta"]);
  assertEquals(await set(person("al"), "org", ["*", "-alpha"]), ["*", "-", "-alpha"]);
  assertEquals(await set(person("al"), "noHr", ["*", "-alpha"]), "forbidden");
  assertEquals(await set(person("bob"), "orgAlpha", ["*", "-alpha"]), "forbidden");
  // What only its managers change, they alone show.
  assertEquals(await set(person("bob"), "both", ["beta"], "gear"), "forbidden");
  assertEquals(await set(person("dee"), "alpha", ["alpha", "beta"], "gear"), ["alpha", "beta"]);
  // Nobody, nowhere, and a Personal space beside others, aren't lists.
  assertEquals(await set(person("own"), "beta", []), "invalid");
  assertEquals(await set(person("own"), "beta", ["nowhere"]), "invalid");
  assertEquals(await set(person("own"), "beta", ["beta", "personal:bob"]), "invalid");
  // What they can't see isn't there.
  assertEquals(await set(person("bob"), "hr", ["alpha"]), "not_found");
  await assertRejects(() => runtime.call("seen.set", { on: "note", id: "n-alpha", in: ["beta"] }));
  // An agent shows nothing further without its person's yes.
  assertEquals(await set(north("dee", "alpha"), "orgAlpha", ["alpha"]), "forbidden");
  // With it, it does what they could, from where it works; and nothing they couldn't.
  const yes = (who: string, to: string) => ({ ...north(who, "alpha"), approved: [to] });
  await runtime.call("t.put", { docs: things() });
  assertEquals(await set(north("dee", "alpha"), "alpha", ["alpha", "beta"]), "needs_approval");
  assertEquals(await set(yes("dee", "alpha beta"), "alpha", ["alpha", "beta"]), ["alpha", "beta"]);
  await runtime.call("t.put", { docs: things() });
  assertEquals(await set(yes("bob", "alpha beta"), "alpha", ["alpha", "beta"]), "forbidden");
  assertEquals(await set(yes("dee", "*"), "alpha", ["*"]), "forbidden");
  assertEquals(await set(yes("own", "*"), "alpha", ["*"]), ["*"]);
  await runtime.call("t.put", { docs: things() });
  assertEquals(
    await set(yes("dee", "alpha beta"), "alpha", ["alpha", "beta"], "gear"),
    "forbidden",
  );
  await runtime.close();
});

test("space.create: an id that says something else in a list or a place is no space's", async () => {
  const runtime = await start(memoryStore());
  for (const id of ["thread:both", "personal:al", "*", "*guests", "-hr"]) {
    await assertRejects(
      () => runtime.call("space.create", { id, name: "Mine" }, { actor: person("bob") }),
      Error,
      "can't be a space's id",
    );
  }
  await runtime.close();
});

test("seen by: an agent from outside has what names its spaces, and nothing only all spaces see", async () => {
  const runtime = await start(memoryStore());
  const reads = (at: string) =>
    runtime.call<string[]>("t.find", { c: "thing" }, {
      actor: { ...north("dee", at), outside: { integrations: [] } },
    });
  assertEquals(await reads("alpha"), ["alpha", "both", "orgAlpha"]);
  assertEquals(await reads("thing:both"), ["both", "orgAlpha"]);
  await runtime.close();
});
