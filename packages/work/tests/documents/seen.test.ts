/**
 * Who sees a document (its list, spaces' `Seen`), for every kind of reader: one of Alpha's, one of
 * Alpha and Beta, one all spaces see, one all but HR do, and one guests see too: who reads each,
 * its versions and who has it open, changes it, deletes it, and makes one; agents, where they work;
 * and its history going with it as its list changes. And what a release before stored, opened.
 */
import assert from "node:assert/strict";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Doc,
  unshape,
  type ViewContext,
} from "pairz";
import { memoryStore } from "pairz/stores/memory";
import { models } from "pairz/features/models";
import { chat, type Tool, type ToolContext } from "pairz/features/chat";
import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { test } from "pairz/testing";
import { type Document, documents, type Listed, type Rights, type Saved } from "../../mod.ts";

const LISTS: Record<string, string[]> = {
  alpha: ["alpha"],
  both: ["alpha", "beta"],
  hr: ["hr"],
  noHr: ["*", "-", "-hr"],
  open: ["*", "*guests"],
  org: ["*"],
  bobs: ["personal:bob"],
};

const person = (id: string): Actor => ({ kind: "person", id });
const north = (id: string, at: string): Actor => ({
  kind: "agent",
  id: "north",
  for: person(id),
  in: at,
});

const app = defineFeature({
  name: "app",
  // A page's own read, which runs again as what it reads changes.
  views: {
    "t.titles": ({ in: at }: { in: string }, ctx: ViewContext) =>
      ctx.db.collection("document").query<Listed[]>("list", { in: at, limit: 50 }).value
        ?.map((doc) => doc.title).join(", "),
  },
  actions: {
    "t.put": defineAction({
      input: { type: "object" },
      run: async (ctx, { docs }: { docs: [string, Doc][] }) => {
        for (const [c, d] of docs) {
          await ctx.as().db.collection(c).replaceOne({ _id: d._id }, d, { upsert: true });
        }
      },
    }),
    "t.find": defineAction({
      input: { type: "object" },
      allow: () => true,
      run: async (ctx, { c, f }: { c: string; f?: Record<string, unknown> }) =>
        await ctx.db.collection(c).find(f ?? {}),
    }),
    "t.tool": defineAction({
      input: { type: "object" },
      allow: () => true,
      run: async (ctx, { tool, input }: { tool: string; input: Record<string, unknown> }) =>
        await (documents.resources!.tools as Record<string, Tool>)[tool].run(input, {
          ...ctx,
          agent: "north",
          thread: "t",
          trigger: "m",
        } as unknown as ToolContext),
    }),
  },
  resources: {
    shared: { thread: {}, message: {} },
    agents: { north: { instructions: "Hi.", model: "fake/echo", default: true } },
  },
});

const features = [models, chat, spaces, identity, documents, app];

/** Alpha, Beta and HR, and who's in each; and a document for each list, made by who runs the org. */
async function start() {
  const rt = await createRuntime({ store: memoryStore(), features });
  const member = (space: string, who: string, role: string): [string, Doc] => [
    "member",
    { _id: `${space}|${who}`, space, member: who, role },
  ];
  await rt.call("t.put", {
    docs: [
      ...["alpha", "beta", "hr"].map((id): [string, Doc] => [
        "space",
        { _id: id, name: id, kind: "shared" },
      ]),
      ["space", { _id: "personal:bob", name: "Personal", kind: "personal", owner: "bob" }],
      member("*", "person:own", "owner"),
      ...["bob", "al", "dee", "hal", "nia"].map((p) => member("*", `person:${p}`, "member")),
      member("*", "person:gus", "guest"),
      member("personal:bob", "person:bob", "manager"),
      member("alpha", "person:bob", "editor"),
      member("alpha", "person:al", "manager"),
      member("alpha", "person:gus", "editor"),
      member("alpha", "person:dee", "manager"),
      member("beta", "person:dee", "manager"),
      member("hr", "person:hal", "manager"),
    ],
  });
  const own = { actor: person("own") };
  const ids: Record<string, string> = {};
  for (const [name, list] of Object.entries(LISTS)) {
    const { document } = await rt.call<{ document: string }>("document.create", {
      in: list,
      title: `The ${name} one`,
      text: "As it was",
    }, own);
    ids[name] = document;
  }
  const named = Object.fromEntries(Object.entries(ids).map(([name, id]) => [id, name]));
  return { rt, ids, named };
}

type App = Awaited<ReturnType<typeof start>>;

const said = (ids: string[]) => ids.toSorted().join(" ");
/** What a call came to: its failure's code, when it's a refusal. */
const code = (call: Promise<unknown>): Promise<string> =>
  call.then(() => "ok", (e) => String((e as { code?: string }).code ?? e));

/** What someone sees, works on and takes away, by name. */
const PEOPLE: [string, string, { sees: string; works: string; whole: string }][] = [
  ["own", "who runs the org", {
    sees: "alpha bobs both hr noHr open org",
    works: "alpha bobs both hr noHr open org",
    whole: "alpha bobs both hr noHr open org",
  }],
  ["al", "Alpha's admin", {
    sees: "alpha both noHr open org",
    works: "alpha both noHr open org",
    whole: "alpha",
  }],
  ["bob", "a member of Alpha", {
    sees: "alpha bobs both noHr open org",
    works: "alpha bobs both noHr open org",
    whole: "alpha bobs",
  }],
  ["dee", "an admin of Alpha and Beta", {
    sees: "alpha both noHr open org",
    works: "alpha both noHr open org",
    whole: "alpha both",
  }],
  ["hal", "HR's admin", { sees: "hr open org", works: "hr open org", whole: "hr" }],
  ["nia", "a member in no space", {
    sees: "noHr open org",
    works: "noHr open org",
    whole: "",
  }],
  // Alpha is theirs too: an editor there, a guest in the org.
  ["gus", "a guest in Alpha", { sees: "alpha both open", works: "alpha both", whole: "alpha" }],
  ["out", "someone outside", { sees: "", works: "", whole: "" }],
];

test("who reads a document, its history and who has it open, changes it and deletes it", async () => {
  const { rt, ids, named } = await start();
  try {
    const all = Object.keys(ids);
    for (const [who, what, want] of PEOPLE) {
      const as = { actor: person(who) };
      const find = async (c: string, f = {}) => await rt.call<Doc[]>("t.find", { c, f }, as);
      const sees = want.sees.split(" ").filter(Boolean);
      assert.equal(said((await find("document")).map((d) => named[d._id])), want.sees, what);
      const versions = await find("documentVersion");
      assert.equal(
        said([...new Set(versions.map((v) => named[String(v.document)]))]),
        want.sees,
        what,
      );
      const works: string[] = [], whole: string[] = [], shown: string[] = [];
      for (const name of all) {
        const document = ids[name];
        const there = sees.includes(name);
        const history = await rt.query<Saved[]>("documentVersion.history", { document }, as);
        assert.equal(history.length > 0, there, `${what}: ${name}'s history`);
        const rights = await rt.query<Rights>("document.rights", { document }, as);
        const open = await rt.call<{ present: boolean }>("document.presence", {
          document,
          page: "p1",
          state: "open",
        }, as);
        assert.equal(open.present, there, `${what} opens ${name}`);
        if ((await find("documentPresence", { document })).length) shown.push(name);
        await rt.call("document.presence", { document, page: "p1", state: "gone" }, as);
        const now = await rt.call<Doc[]>("t.find", { c: "document", f: { _id: document } });
        const saved = await code(rt.call("document.save", {
          document,
          base: now[0].version,
          text: `${who} was here`,
        }, as));
        if (saved === "ok") works.push(name);
        else assert.equal(saved, there ? "forbidden" : "not_found", `${what} saves ${name}`);
        assert.equal(rights.write, saved === "ok", `${what}: offered to save ${name}`);
        if (rights.whole) whole.push(name);
        if (!rights.whole) {
          assert.equal(
            await code(rt.call("document.delete", { document }, as)),
            there ? "forbidden" : "not_found",
            `${what} deletes ${name}`,
          );
        }
      }
      assert.equal(said(shown), want.sees, `${what} says they're there`);
      assert.equal(said(works), want.works, `${what} works on`);
      assert.equal(said(whole), want.whole, `${what} may take away`);
      // What their pages list: the org's, all they see but Personal ones; Alpha's, what it sees.
      const lists = async (at: string) =>
        said((await rt.query<Listed[]>("document.list", { in: at }, as)).map((d) => named[d._id]));
      assert.equal(await lists("*"), said(sees.filter((name) => name !== "bobs")), what);
      assert.equal(
        await lists("alpha"),
        said(sees.filter((name) => !["hr", "bobs"].includes(name))),
        what,
      );
    }
    for (const who of ["al", "dee"]) {
      const name = who === "al" ? "alpha" : "both";
      assert.equal(
        await code(rt.call("document.delete", { document: ids[name] }, { actor: person(who) })),
        "ok",
      );
      const left = await rt.call<Doc[]>("t.find", {
        c: "documentVersion",
        f: { document: ids[name] },
      });
      assert.equal(left.length, 0);
    }
  } finally {
    await rt.close();
  }
});

/** A version put aside: no document's, seen by nobody asked here. */
const GONE = {
  document: "none",
  in: "nowhere",
  version: 1,
  title: "x",
  text: "",
  by: "system",
  at: "2026-01-01T00:00:00.000Z",
  kind: "save",
  added: 0,
  removed: 0,
};

test("who makes one: for a space, who writes there; for all of them, who runs the org", async () => {
  const { rt } = await start();
  try {
    const make = async (who: string, at: string | string[]) => {
      const made = rt.call<{ document: string }>("document.create", { in: at, title: "New" }, {
        actor: person(who),
      });
      return await made.then(() => "made", (e) => e.message);
    };
    assert.equal(await make("bob", "alpha"), "made");
    assert.equal(await make("own", "*"), "made");
    assert.match(await make("bob", "*"), /^Only the org's owners and admins make what all spaces/);
    assert.match(await make("gus", "*"), /^Only the org's owners and admins make what all spaces/);
    // For several at once, in one step, by who may in each.
    assert.equal(await make("dee", ["alpha", "beta"]), "made");
    assert.match(await make("bob", ["alpha", "beta"]), /^Only someone who may write in every/);
    assert.match(await make("bob", []), /^Say who sees it/);
    assert.match(await make("bob", "beta"), /^You can read what's in this space but not add to it/);
    // Put away, a space takes nothing new, whoever asks.
    await rt.call("space.archive", { space: "beta", archived: true }, { actor: person("own") });
    assert.match(await make("own", "beta"), /not add to it/);
    assert.match(await make("dee", "beta"), /not add to it/);
  } finally {
    await rt.close();
  }
});

/** What an agent's tool answers, or the code it fails with. */
const use = (rt: App["rt"], actor: Actor, tool: string, input: Record<string, unknown>) =>
  rt.call<string>("t.tool", { tool, input }, { actor }).catch((e) => `! ${e.code}`);

test("an agent's tools, in a space, in the org, in a channel of two spaces, and with a yes", async () => {
  const { rt, ids, named } = await start();
  try {
    await rt.call("t.put", { docs: [["member", { _id: "alpha|person:gus", ...OUT }]] });
    const lists = async (actor: Actor, input = {}) =>
      said(
        [...(await use(rt, actor, "list_documents", input)).matchAll(/ · id (\S+) · /g)]
          .map((m) => named[m[1]]),
      );
    assert.equal(await lists(north("bob", "alpha")), "alpha both noHr open org");
    assert.equal(await lists(north("bob", "alpha"), { in: "*" }), "alpha both noHr open org");
    assert.equal(await lists(north("hal", "hr")), "hr open org");
    assert.equal(await lists(north("bob", "*")), "open org");
    // Where two spaces' people are (a place that's a thing of its own): what they all see.
    const both = `document:${ids.both}`;
    assert.equal(await lists(north("bob", both)), "both noHr open org");
    assert.match(
      await use(rt, north("bob", "*"), "read_document", { document: ids.alpha }),
      /^No document/,
    );
    // It names one among those, by its title.
    assert.match(
      await use(rt, north("bob", both), "read_document", { document: "the ORG one" }),
      /^\[The org one\]/,
    );

    // What names where it is, it changes; what shows to more, its person says yes to first.
    const edit = (actor: Actor, name: string) =>
      use(rt, actor, "append_document", { document: ids[name], text: "More." });
    assert.match(await edit(north("bob", "alpha"), "both"), /^Saved \[The both one\]/);
    assert.equal(await edit(north("bob", "alpha"), "org"), "! needs_approval");
    const yes = { ...north("bob", "alpha"), approved: ["*"] };
    assert.match(await edit(yes, "org"), /^Saved \[The org one\]/);
    assert.match(await edit(north("bob", "*"), "org"), /^Saved \[The org one\]/);
    const [last] = await rt.query<Saved[]>("documentVersion.history", { document: ids.both }, {
      actor: person("dee"),
    });
    assert.deepEqual([last.by, last.for, last.version, last.in], [
      "agent:north",
      "person:bob",
      2,
      both,
    ]);

    // Made where it is: in the org, for who runs it; among two spaces' people, for who's in both.
    const write = (actor: Actor, title: string, input = {}) =>
      use(rt, actor, "write_document", { title, text: "x", ...input });
    const made = async (answer: string) => {
      const id = /\/document\/([\w-]+)/.exec(answer)?.[1];
      const [doc] = await rt.call<Document[]>("t.find", { c: "document", f: { _id: id } });
      return doc?.in;
    };
    assert.deepEqual(await made(await write(north("own", "*"), "Org's")), ["*"]);
    assert.equal(await write(north("bob", "*"), "Bob's"), "! forbidden");
    assert.deepEqual(await made(await write(north("dee", both), "Ours")), ["alpha", "beta"]);
    assert.equal(await write(north("bob", both), "Mine"), "! forbidden");
    // From Alpha, for all: with a yes, when its person runs the org.
    assert.equal(await write(north("own", "alpha"), "All", { in: "*" }), "! needs_approval");
    assert.deepEqual(
      await made(await write({ ...north("own", "alpha"), approved: ["*"] }, "All", { in: "*" })),
      ["*"],
    );
    assert.equal(await write(north("bob", "alpha"), "All of it", { in: "*" }), "! forbidden");
    // A title said twice is said, and only to who sees the other.
    assert.match(
      await write(north("bob", "alpha"), "the alpha one"),
      /^There's a document called that/,
    );
    assert.match(await write(north("hal", "hr"), "The alpha one"), /^Made/);
  } finally {
    await rt.close();
  }
});

/** A membership of nowhere. */
const OUT = { space: "nowhere", member: "person:gus", role: "viewer" };

test("its history goes with it as more spaces see it, and back, however long", async () => {
  const { rt, ids } = await start();
  try {
    const own = { actor: person("own") };
    const document = ids.alpha;
    const old = Array.from({ length: 450 }, (_, i): [string, Doc] => [
      "documentVersion",
      { ...GONE, _id: `${document}:${i + 2}`, document, in: "alpha", version: i + 2 },
    ]);
    await rt.call("t.put", { docs: old });
    const reads = async (who: string) =>
      (await rt.query<Saved[]>("documentVersion.history", { document }, { actor: person(who) }))
        .length;
    const set = async (list: string[]) => {
      await rt.call("seen.set", { on: "document", id: document, in: list }, own);
      // Its pages go one after another, each by the clock.
      for (let i = 0; i < 200 && (await places()).length > 1; i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    };
    const places = async () => [
      ...new Set(
        (await rt.call<Doc[]>("t.find", { c: "documentVersion", f: { document } }))
          .map((v) => v.in),
      ),
    ];
    assert.deepEqual([await reads("bob"), await reads("hal")], [451, 0]);
    await set(["alpha", "hr"]);
    assert.deepEqual(await places(), [`document:${document}`]);
    assert.deepEqual([await reads("bob"), await reads("hal"), await reads("nia")], [451, 451, 0]);
    await set(["hr"]);
    assert.deepEqual(await places(), ["hr"]);
    assert.deepEqual([await reads("bob"), await reads("hal")], [0, 451]);
    await set(["*"]);
    assert.deepEqual([await reads("nia"), await reads("gus")], [451, 0]);
    await set(["*", "*guests"]);
    assert.deepEqual([await reads("nia"), await reads("gus")], [451, 451]);
  } finally {
    await rt.close();
  }
});

test("who writes in one of its spaces takes it off there", async () => {
  const { rt, ids } = await start();
  try {
    await rt.call("seen.set", { on: "document", id: ids.both, in: ["beta"] }, {
      actor: person("al"),
    });
    const seen = async (who: string) =>
      (await rt.call<Doc[]>("t.find", { c: "document", f: { _id: ids.both } }, {
        actor: person(who),
      })).map((d) => d.in);
    assert.deepEqual([await seen("al"), await seen("dee")], [[], [["beta"]]]);
  } finally {
    await rt.close();
  }
});

test("a list's latest, those that say some words, and no more than asked", async () => {
  const { rt } = await start();
  try {
    const at = (i: number) => new Date(Date.UTC(2026, 0, 1, 0, i >> 1)).toISOString();
    await rt.call("t.put", {
      docs: Array.from({ length: 900 }, (_, i): [string, Doc] => ["document", {
        _id: `d${String(i).padStart(3, "0")}`,
        in: [i % 2 ? "alpha" : "beta"],
        title: i % 90 === 1 ? `Reunião ${i}` : `Plan ${i}`,
        text: i === 7 ? "The coração of it" : "Words",
        version: 1,
        size: 5,
        createdBy: "person:al",
        createdAt: at(i),
        savedBy: "person:al",
        savedAt: at(i),
      }]),
    });
    const list = async (asked: Record<string, unknown>, who = "al") =>
      await rt.query<Listed[]>("document.list", { in: "alpha", ...asked }, { actor: person(who) });
    assert.equal((await list({ limit: 3 })).length, 3);
    assert.deepEqual(
      (await list({ search: "reuniao" })).map((d) => d.title),
      Array.from({ length: 10 }, (_, i) => `Reunião ${1 + 90 * (9 - i)}`).filter((t) =>
        Number(t.split(" ")[1]) % 2
      ),
    );
    assert.deepEqual((await list({ search: " CORACAO of " })).map((d) => d._id), ["d007"]);
    assert.equal((await list({ search: "reuniao", limit: 2 })).length, 2);
    assert.deepEqual(await list({ search: "plan 4" }, "hal"), []);
  } finally {
    await rt.close();
  }
});

test("what rc.134 stored opens with each document's space as its list, and goes back", async () => {
  const store = memoryStore();
  const before = { ...documents, reshapes: {} };
  const rt = await createRuntime({
    store,
    features: [models, chat, spaces, identity, before, app],
  });
  const was: Doc = {
    _id: "d1",
    in: "alpha",
    title: "Plan",
    text: "x",
    version: 1,
    size: 1,
    createdBy: "person:bob",
    createdAt: "2026-12-01T10:00:00.000Z",
    savedBy: "person:bob",
    savedAt: "2026-12-01T10:00:00.000Z",
  };
  // As the release before wrote it: its schema took one space.
  await rt.call("t.put", { docs: [["space", { _id: "alpha", name: "Alpha", kind: "shared" }]] });
  await rt.close();
  let { epoch } = await store.open();
  await store.transaction(epoch, (tx) => tx.insert("document", [was]));
  const again = await createRuntime({ store, features });
  const [now] = await again.call<Doc[]>("t.find", { c: "document", f: { _id: "d1" } });
  assert.deepEqual(now, { ...was, in: ["alpha"] });
  await again.close();
  ({ epoch } = await store.open());
  await unshape(store, epoch, documents.reshapes!);
  assert.deepEqual(await store.find("document", { _id: "d1" }), [was]);
});

test("a page open on a space's documents, or the org's, changes as who sees one does", async () => {
  const { rt, ids } = await start();
  try {
    const open = (who: string, at: string) =>
      rt.observe<string>("t.titles", { in: at }, { actor: person(who) });
    const pages = {
      hr: open("hal", "hr"),
      beta: open("dee", "beta"),
      guest: open("gus", "alpha"),
      org: open("nia", "*"),
    };
    await Promise.all(Object.values(pages).map((page) => page.ready));
    const shows = async (title: string) => {
      await rt.idle();
      await new Promise((resolve) => setTimeout(resolve, 20));
      return Object.entries(pages).filter(([, page]) => JSON.stringify(page.get()).includes(title))
        .map(([name]) => name);
    };
    const set = (list: string[]) =>
      rt.call("seen.set", { on: "document", id: ids.alpha, in: list }, { actor: person("own") });
    assert.deepEqual(await shows("The alpha one"), ["guest"]);
    await set(["beta", "hr"]);
    assert.deepEqual(await shows("The alpha one"), ["hr", "beta"]);
    await set(["*", "-hr"]);
    assert.deepEqual(await shows("The alpha one"), ["beta", "org"]);
    await set(["*", "*guests"]);
    assert.deepEqual(await shows("The alpha one"), ["hr", "beta", "guest", "org"]);
    await rt.call("document.rename", { document: ids.alpha, title: "Renamed" }, {
      actor: person("own"),
    });
    assert.deepEqual(await shows("The alpha one"), []);
    assert.deepEqual(await shows("Renamed"), ["hr", "beta", "guest", "org"]);
    await set(["alpha"]);
    assert.deepEqual(await shows("Renamed"), ["guest"]);
    for (const page of Object.values(pages)) page.close();
  } finally {
    await rt.close();
  }
});

test("a contact a document is shared with reads it as it is, and not what it said before", async () => {
  const { rt, ids } = await start();
  const own = { actor: person("own") };
  await rt.call("document.save", { document: ids.alpha, text: "As it is", base: 1 }, own);
  await rt.call("t.put", {
    docs: [["member", {
      _id: `document:${ids.alpha}|contact:mo`,
      on: "document",
      space: `document:${ids.alpha}`,
      member: "contact:mo",
      role: "viewer",
    }]],
  });
  const find = (c: string, actor: Actor) => rt.call<Doc[]>("t.find", { c }, { actor });
  const mo: Actor = { kind: "contact", id: "mo" };
  assert.deepEqual((await find("document", mo)).map((d) => d._id), [ids.alpha]);
  assert.deepEqual(await find("documentVersion", mo), []);
  assert.ok((await find("documentVersion", person("bob"))).length >= 2);
  await rt.close();
});
