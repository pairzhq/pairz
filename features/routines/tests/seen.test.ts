/**
 * A routine runs once in each space on its list: new ones too when it's for all, never one put
 * away, left out or someone's Personal one, each in a chat of its own, a while apart, and none
 * twice. What something that happened starts runs once, in the first space that sees it where the
 * routine runs. Who sees each, and its runs; who makes one for all; and what rc.134 stored goes on.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Doc,
  manualClock,
  people,
  type Runtime,
  type Store,
  unshape,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models from "../../models/mod.ts";
import { chat, tool } from "../../chat/mod.ts";
import type { Thread } from "../../chat/contract.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { type ListedRoutine, type RoutineRun, routines } from "../mod.ts";
import { PACE } from "../lib/fire.ts";
import { placeFor } from "../lib/places.ts";
import { tempFile, test as tested } from "../../../testing/mod.ts";

const HOUR = 3_600_000;
const person = (id: string): Actor => ({ kind: "person", id });
const own = { actor: person("own") };

/** What the tool was called with, and where. */
let calls: { in?: string; input: unknown }[] = [];

const app = defineFeature({
  name: "app",
  collections: {
    job: {
      schema: {
        type: "object",
        properties: { in: { type: "array", items: { type: "string" } } },
        additionalProperties: true,
      },
      indexes: [["in"]],
    },
  },
  events: { "order.paid": { schema: { type: "object", additionalProperties: true } } },
  resources: {
    shared: { thread: {}, message: {}, job: { list: true } },
    agents: {
      lead: { instructions: "I lead.", model: "fake/echo", default: true, tools: ["record"] },
    },
    routineEvents: {
      "job.created": { title: "A job is made" },
      "job.updated": { title: "A job changes" },
      // Said by the app, from what it holds: those that aren't only watching.
      "order.paid": {
        title: "An order is paid",
        space: (data: Record<string, unknown>) => data.by as string[],
      },
    },
    tools: {
      record: tool({
        description: "Record",
        // Everywhere, whoever answers there.
        offer: () => true,
        input: { type: "object", additionalProperties: true },
        run: (input, ctx) => {
          calls.push({ in: ctx.in, input });
          return "Recorded.";
        },
      }),
    },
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
      allow: people,
      run: async (ctx, { c, f }: { c: string; f?: Record<string, unknown> }) =>
        await ctx.db.collection(c).find(f ?? {}),
    }),
    "t.emit": defineAction({
      input: { type: "object" },
      run: (ctx, { type, data }: { type: string; data: Record<string, unknown> }) =>
        ctx.emit(type, data),
    }),
  },
});

const features = [models, chat, spaces, identity, contacts, routines, app];

const member = (space: string, who: string, role: string): [string, Doc] => [
  "member",
  { _id: `${space}|${who}`, space, member: who, role },
];
const space = (id: string, more: Record<string, unknown> = {}): [string, Doc][] => [
  ["space", { _id: id, name: id, kind: "shared", ...more }],
];

/** The time, as code tells it, is the clock's (`open`), until the test ends. */
const realNow = Date.now;
const test = (name: string, fn: () => Promise<void>) =>
  tested(name, async () => {
    try {
      await fn();
    } finally {
      Date.now = realNow;
    }
  });

async function open(store: Store) {
  const clock = manualClock(realNow());
  Date.now = clock.now;
  const rt = await createRuntime({ store, clock, features });
  const settle = async () => {
    do {
      await rt.idle();
      await new Promise((resolve) => setTimeout(resolve, 10));
    } while (rt.stats().pending > 0);
  };
  const advance = async (ms: number) => {
    clock.advance(ms);
    await settle();
  };
  return { rt, settle, advance };
}

/** Alpha, Beta and HR, one put away, and Bob's Personal space. */
async function start(store: Store = memoryStore()) {
  calls = [];
  const opened = await open(store);
  await opened.rt.call("t.put", {
    docs: [
      ...space("alpha"),
      ...space("beta"),
      ...space("hr"),
      ...space("old", { archived: "2026-01-01T00:00:00.000Z" }),
      ...space("personal:bob", { kind: "personal", owner: "bob" }),
      member("*", "person:own", "owner"),
      ...["bob", "al", "dee", "nia"].map((who) => member("*", `person:${who}`, "member")),
      member("personal:bob", "person:bob", "manager"),
      member("alpha", "person:bob", "editor"),
      member("alpha", "person:al", "manager"),
      member("alpha", "person:dee", "manager"),
      member("beta", "person:dee", "manager"),
    ],
  });
  return { ...opened, store };
}

const hourly = { schedule: { kind: "hours", every: 1 } };
const make = async (rt: Runtime, input: Record<string, unknown>, who = "own") =>
  (await rt.call<{ routine: string }>("routine.create", {
    in: "*",
    name: "Report",
    tool: { name: "record", input: {} },
    ...input,
  }, { actor: person(who) })).routine;
const seen = (rt: Runtime, id: string, list: string[], who = "own") =>
  rt.call("seen.set", { on: "routine", id, in: list }, { actor: person(who) });
const runs = (rt: Runtime, routine: string, who = "own") =>
  rt.query<RoutineRun[]>("routine.runs", { routine, limit: 100 }, { actor: person(who) });
const list = (rt: Runtime, at: string, who = "own") =>
  rt.query<ListedRoutine[]>("routine.list", { in: at }, { actor: person(who) });
const ran = (all: RoutineRun[]) => all.map((run) => run.in).toSorted();
const refusal = (call: Promise<unknown>) => call.then(() => "done", (e) => String(e.message));

for (
  const [name, store] of Object.entries({
    memory: () => memoryStore(),
    sqlite: async () => await sqliteStore({ path: await tempFile() }),
  })
) {
  test(`${name}: one for all runs in each shared space in use, in a chat there, a while apart`, async () => {
    const { rt, advance } = await start(await store());
    try {
      const routine = await make(rt, hourly);
      await advance(HOUR);
      // Not all at once: the next space's starts a while after.
      assertEquals(ran(await runs(rt, routine)), ["alpha"]);
      await advance(PACE);
      assertEquals(ran(await runs(rt, routine)), ["alpha", "beta"]);
      await advance(PACE);
      const first = await runs(rt, routine);
      assertEquals(ran(first), ["alpha", "beta", "hr"]);
      assertEquals(new Set(first.map((run) => run.outcome)), new Set(["done"]));
      assertEquals(calls.map((call) => call.in), ["alpha", "beta", "hr"]);
      const chats = await rt.call<Thread[]>("t.find", { c: "thread" }, own);
      const where = (run: RoutineRun) => chats.find((c) => c._id === run.thread)?.in;
      assertEquals(first.map((run) => where(run)), first.map((run) => [run.in]));

      // A space made since, and none that was left out or put away; each goes on in its chat.
      await rt.call("t.put", { docs: space("delta") });
      await rt.call("space.archive", { space: "beta", archived: true }, own);
      await seen(rt, routine, ["*", "-", "-hr"]);
      await advance(HOUR);
      await advance(PACE);
      await advance(PACE);
      const all = await runs(rt, routine);
      assertEquals(ran(all), ["alpha", "alpha", "beta", "delta", "hr"]);
      assertEquals(new Set(all.filter((r) => r.in === "alpha").map((r) => r.thread)).size, 1);
      // Counted once each time, however many spaces.
      assertEquals((await list(rt, "*"))[0].runs, 2);

      // Brought back, it's among them again; paused halfway, the rest don't start.
      await rt.call("space.archive", { space: "beta", archived: false }, own);
      await advance(HOUR);
      await rt.call("routine.pause", { routine }, own);
      await advance(PACE);
      await advance(PACE);
      assertEquals((await runs(rt, routine)).length, all.length + 1);
    } finally {
      await rt.close();
    }
  });
}

test("a start tried again runs nothing twice, and one begun in one space goes on there", async () => {
  const { rt, settle } = await start();
  try {
    const routine = await make(rt, hourly);
    const again = async () => {
      await rt.call("routine.go", {
        routine,
        in: "beta",
        start: { id: `${routine}@now|beta`, number: 1 },
      });
      await settle();
    };
    await again();
    await again();
    assertEquals(ran(await runs(rt, routine)), ["beta"]);
    assertEquals(calls.length, 1);
    // Not where it doesn't run, nor one that's gone.
    const go = (at: string, one = routine) =>
      rt.call("routine.go", { routine: one, in: at, start: { id: `x|${at}`, number: 1 } });
    assertEquals(await go("personal:bob"), { skipped: "left" });
    assertEquals(await go("old"), { skipped: "left" });
    assertEquals(await go("alpha", "none"), { skipped: "gone" });
  } finally {
    await rt.close();
  }
});

test("run now: in every space it runs in, or one; and another routine's, where that is", async () => {
  const { rt, advance, settle } = await start();
  try {
    const routine = await make(rt, hourly);
    const run = (input: Record<string, unknown>, who = "own") =>
      rt.call<{ outcome: string; places?: number }>("routine.run", { routine, ...input }, {
        actor: person(who),
      });
    const everywhere = await run({});
    assertEquals([everywhere.outcome, everywhere.places], ["running", 3]);
    await settle();
    await advance(PACE);
    await advance(PACE);
    assertEquals(ran(await runs(rt, routine)), ["alpha", "beta", "hr"]);
    assertEquals((await run({ in: "hr" })).outcome, "done");
    assertEquals(calls.at(-1)?.in, "hr");
    assertEquals(await refusal(run({ in: "personal:bob" })), "It doesn't run there.");
    assertEquals(await refusal(run({ in: "old" })), "It doesn't run there.");
    assertStringIncludes(await refusal(run({}, "al")), "those who manage the org change it");

    const then = await make(rt, { ...hourly, tool: undefined, routine });
    await rt.call("routine.run", { routine: then, in: "beta" }, own);
    const [last] = await runs(rt, routine);
    assertEquals([last.in, last.outcome], ["beta", "done"]);
    // It only runs one that runs wherever it does.
    const alphas = await make(rt, { ...hourly, in: "alpha" }, "bob");
    assertEquals(
      await refusal(make(rt, { ...hourly, tool: undefined, routine: alphas })),
      "No such routine in this space to run.",
    );
  } finally {
    await rt.close();
  }
});

test("one that posts in a chat its spaces share runs there once, and in its other spaces each", async () => {
  const { rt, advance } = await start();
  try {
    await rt.call("t.put", {
      docs: [
        ["thread", { _id: "org", in: ["*"], channel: true, title: "Org", at: AT }],
        ["thread", { _id: "alphas", in: ["alpha"], channel: true, title: "Alphas", at: AT }],
      ],
    });
    const one = await make(rt, { ...hourly, post: "same", thread: "org" });
    const all = await make(rt, { ...hourly, post: "same", thread: "alphas" });
    await advance(HOUR);
    await advance(PACE);
    await advance(PACE);
    const posted = async (routine: string) =>
      (await runs(rt, routine)).map((run) => [run.in, run.outcome, run.thread === "org"]);
    assertEquals(await posted(one), [["*", "done", true]]);
    const each = await runs(rt, all);
    assertEquals(ran(each), ["alpha", "beta", "hr"]);
    // Alpha's goes in its channel; the others have a chat of their own.
    assertEquals(each.filter((run) => run.thread === "alphas").map((run) => run.in), ["alpha"]);
  } finally {
    await rt.close();
  }
});

test("one for all asks an agent all spaces have, in each space's own chat; one they lack isn't asked", async () => {
  const { rt, advance } = await start();
  try {
    const asks = { ...hourly, tool: undefined, text: "What's new?" };
    const routine = await make(rt, { ...asks, agent: "lead" });
    await advance(HOUR);
    await advance(PACE);
    await advance(PACE);
    const all = await runs(rt, routine);
    assertEquals(ran(all), ["alpha", "beta", "hr"]);
    assertEquals(new Set(all.map((run) => run.outcome)), new Set(["sent"]));
    const chats = await rt.call<Thread[]>("t.find", { c: "thread" }, own);
    assertEquals(
      all.map((run) => chats.find((chat) => chat._id === run.thread)?.in),
      all.map((run) => [run.in]),
    );
    const answered = await rt.call<Doc[]>("t.find", { c: "message", f: { from: "lead" } }, own);
    assertEquals(answered.length, 3);
    assertStringIncludes(await refusal(make(rt, { ...asks, agent: "nobody" })), "nobody");
  } finally {
    await rt.close();
  }
});

test("what happens starts it once: where what it's about is seen and it runs", async () => {
  const { rt, settle } = await start();
  try {
    const event = (on: string) => ({ schedule: { kind: "event", on } });
    const all = await make(rt, event("job.created"));
    const noHr = await make(rt, event("job.created"));
    await seen(rt, noHr, ["*", "-", "-hr"]);
    const betas = await make(rt, { ...event("job.created"), in: "beta" }, "dee");
    const both = await make(rt, { ...event("job.created"), in: "beta" }, "dee");
    await seen(rt, both, ["alpha", "beta"], "dee");
    const bobs = await make(rt, { ...event("job.created"), in: "personal:bob" }, "bob");
    const paid = await make(rt, event("order.paid"));
    const names = { all, noHr, betas, both, bobs, paid };
    const went = async (list: string[], id: string) => {
      await rt.call("t.put", { docs: [["job", { _id: id, in: list, n: 0 }]] });
      await settle();
      return Object.fromEntries(
        (await Promise.all(
          Object.entries(names).map(async ([name, routine]) => [
            name,
            (await runs(rt, routine)).filter((run) => run.about?.id === id)
              .map((run) => `${run.in} ${run.outcome}`).join(),
          ]),
        )).filter(([, where]) => where),
      );
    };
    assertEquals(await went(["alpha"], "a"), {
      all: "alpha done",
      noHr: "alpha done",
      both: "alpha done",
    });
    assertEquals(await went(["alpha", "beta"], "ab"), {
      all: "alpha done",
      noHr: "alpha done",
      betas: "beta done",
      both: "alpha done",
    });
    assertEquals(await went(["hr"], "h"), { all: "hr done" });
    // A Personal space's is that space's own.
    assertEquals(await went(["personal:bob"], "p"), { bobs: "personal:bob done" });
    // Not in a space that's put away, nor twice for what several see.
    assertEquals(await went(["old"], "o"), {});
    // The app says whose an event is: the first of them it runs in.
    await rt.call("t.emit", {
      type: "order.paid",
      data: { by: ["beta", "alpha"], doc: { _id: "o1" } },
    });
    await settle();
    assertEquals(ran(await runs(rt, paid)), []);

    // Again, about the same: where a change to it would start it.
    await rt.call("routine.run", { routine: both, about: { collection: "job", id: "ab" } }, {
      actor: person("dee"),
    });
    assertEquals((await runs(rt, both))[0].in, "alpha");
    assertStringIncludes(
      await refusal(rt.call("routine.run", {
        routine: both,
        about: { collection: "job", id: "h" },
      }, { actor: person("dee") })),
      "isn't in this routine's space",
    );
  } finally {
    await rt.close();
  }
});

test("where something that happened runs a routine, by who sees each", async () => {
  const inUse = () => Promise.resolve(["alpha", "beta", "hr"]);
  const at = (routine: string[], seen: string[]) =>
    placeFor({ _id: "r", in: routine }, { seen, place: "card:c" }, inUse);
  const cases: [string[], string[], string | undefined][] = [
    [["alpha"], ["alpha"], "alpha"],
    [["alpha"], ["beta"], undefined],
    [["alpha"], ["beta", "alpha"], "alpha"],
    [["beta", "hr"], ["alpha", "beta", "hr"], "beta"],
    [["*"], ["beta", "alpha"], "beta"],
    [["*", "-", "-beta"], ["beta", "alpha"], "alpha"],
    [["*"], ["old"], undefined],
    [["*"], ["personal:bob"], undefined],
    [["personal:bob"], ["*"], undefined],
    // What all spaces see: a routine of some, in its first; one for all, where they all are.
    [["alpha", "beta"], ["*"], "alpha"],
    [["alpha", "beta"], ["*", "-", "-alpha"], "beta"],
    [["*"], ["*"], "*"],
    [["*"], ["*", "*guests"], "*"],
    [["*"], ["*", "-", "-hr"], "card:c"],
    [["*", "-", "-hr"], ["*"], "routine:r"],
  ];
  for (const [routine, seen, want] of cases) {
    assertEquals(await at(routine, seen), want, `${routine} on ${seen}`);
  }
});

test("who makes, sees and changes one, and its runs: each space's are its own", async () => {
  const { rt, advance } = await start();
  try {
    assertStringIncludes(
      await refusal(make(rt, hourly, "bob")),
      "Only the org's owners and admins make what all spaces see",
    );
    assertStringIncludes(await refusal(make(rt, { ...hourly, in: "beta" }, "bob")), "Only those");
    const routine = await make(rt, hourly);
    const alphas = await make(rt, { ...hourly, name: "Alpha's", in: "alpha" }, "bob");
    await advance(HOUR);
    await advance(PACE);
    await advance(PACE);
    const sees = async (who: string, at: string) =>
      (await list(rt, at, who)).map((r) => [r.name, r.editable, r.left, r.last?.outcome]);
    const both = (edits: boolean[]) => [
      ["Report", edits[0], false, "done"],
      ["Alpha's", edits[1], false, "done"],
    ];
    assertEquals(await sees("own", "*"), both([true, true]));
    assertEquals(await sees("al", "*"), both([false, true]));
    assertEquals(await sees("bob", "alpha"), both([false, true]));
    assertEquals(await sees("dee", "beta"), [["Report", false, false, "done"]]);
    assertEquals(await sees("nia", "*"), [["Report", false, false, undefined]]);
    // None for a Personal space: it doesn't run there.
    assertEquals(await sees("bob", "personal:bob"), []);
    assertEquals(ran(await runs(rt, routine, "bob")), ["alpha"]);
    assertEquals(ran(await runs(rt, routine, "dee")), ["alpha", "beta"]);
    assertEquals(ran(await runs(rt, routine, "nia")), []);
    assertEquals(ran(await runs(rt, alphas, "nia")), []);
    assertEquals(await rt.query("routine.places", { routine }, { actor: person("dee") }), [
      "alpha",
      "beta",
    ]);

    // Taken off by its admin, a space has no more of it.
    await seen(rt, routine, ["*", "-", "-alpha"], "al");
    await advance(HOUR);
    await advance(PACE);
    await advance(PACE);
    assertEquals(ran(await runs(rt, routine)), ["alpha", "beta", "beta", "hr", "hr"]);
    assertEquals((await sees("bob", "alpha")).map(([name]) => name), ["Alpha's"]);

    // Someone else has it run in more: without what's its maker's alone, until they save it.
    await seen(rt, alphas, ["alpha", "beta"], "dee");
    const changed = async () => (await list(rt, "alpha", "bob"))[0].changedBy;
    assertEquals(await changed(), "dee");
    await rt.call("routine.update", { routine: alphas }, { actor: person("bob") });
    assertEquals(await changed(), undefined);
    // Its maker can't write in Beta: there it says so, and in Alpha it goes on.
    await advance(HOUR);
    await advance(PACE);
    const last = (await runs(rt, alphas)).slice(0, 2);
    assertEquals(
      new Map(last.map((run) => [run.in, run.outcome])),
      new Map([
        ["beta", "forbidden"],
        ["alpha", "done"],
      ]),
    );
    assertStringIncludes(
      last.find((run) => run.in === "beta")!.error!,
      "can't write here, and the routine sends as them",
    );
  } finally {
    await rt.close();
  }
});

test("how each last went is read for all at once, its latest in each place", async () => {
  const store = memoryStore();
  let asked = 0;
  const counting = new Proxy(store, {
    get: (to, key) => {
      const of = Reflect.get(to, key);
      if (typeof of !== "function") return of;
      return (...given: unknown[]) => {
        if (given[0] === "routineRun") asked++;
        return Reflect.apply(of, to, given);
      };
    },
  });
  const { rt, advance, store: kept } = await start(counting);
  try {
    for (let n = 0; n < 12; n++) await make(rt, { ...hourly, in: "alpha", name: `R${n}` });
    await make(rt, { ...hourly, in: ["alpha", "beta"] });
    await advance(HOUR);
    await advance(HOUR);
    await advance(PACE);
    asked = 0;
    const all = await list(rt, "*");
    assertEquals([all.length, asked], [13, 1]);
    assertEquals(all.filter((r) => r.last?.outcome !== "done"), []);
    // Two runs each by now, in each place: one of them is the last there.
    const last = await kept.find("routineRun", { last: true });
    assertEquals([last.length, (await kept.find("routineRun", {})).length], [14, 28]);
  } finally {
    await rt.close();
  }
});

/** What rc.134 kept of a routine due every hour, one whose tool waits for a yes, and its timer. */
const AT = "2026-12-28T10:00:00.000Z";
const stored = (next: string): [string, Doc][] => {
  const routine = (_id: string, more: Record<string, unknown>): [string, Doc] => ["routine", {
    _id,
    in: "alpha",
    name: _id,
    tool: { name: "record", input: { of: _id } },
    post: "same",
    by: "bob",
    at: AT,
    runs: 1,
    last: { at: AT, outcome: "done", thread: "t1" },
    ...more,
  }];
  return [
    routine("due", { schedule: { kind: "hours", every: 1 }, since: AT, next, thread: "t1" }),
    routine("asked", {
      schedule: { kind: "event", on: ["job.created"] },
      last: { at: AT, outcome: "waiting", thread: "t1" },
    }),
    ["routineRun", {
      _id: "asked@e1",
      routine: "asked",
      in: "alpha",
      at: AT,
      outcome: "waiting",
      event: "job.created",
      thread: "t1",
      message: "asked@e1",
      call: { id: "asked@e1", name: "record", input: { of: "asked" } },
    }],
    ["routineRun", {
      _id: `due@${AT}`,
      routine: "due",
      in: "alpha",
      at: AT,
      due: AT,
      outcome: "done",
      thread: "t1",
    }],
    ["thread", { _id: "t1", in: "alpha", title: "Report", at: AT }],
    ["approval", {
      _id: "a1",
      status: "pending",
      for: "bob",
      owner: "bob",
      agent: "routine:asked",
      thread: "t1",
      in: "alpha",
      work: "ship",
      on: "warehouse",
      detail: "one",
      text: "record it",
      answers: ["once", "deny"],
      call: "asked@e1",
      run: "asked@e1",
      origin: { kind: "routine", id: "asked", name: "asked", rev: 0, path: "/routine/asked" },
      at: AT,
    }],
    ["sys.timers", {
      _id: "routine:due",
      call: "routine.fire",
      input: { routine: "due" },
      every: HOUR,
      at: next,
      retries: 2,
      actor: { kind: "person", id: "bob" },
    }],
  ];
};

test("what rc.134 stored goes on: its timers, and what waited for a yes; and back", async () => {
  const store = memoryStore();
  await (await start(store)).rt.close();
  const before = stored(new Date(Date.now() + HOUR).toISOString());
  let { epoch } = await store.open();
  await store.transaction(epoch, async (tx) => {
    for (const [collection, doc] of before) await tx.insert(collection, [doc]);
    const done = { _id: { $in: ["routine.seen", "thread.seen", "routine.upgradeLast"] } };
    await tx.delete("sys.upgrades", done, { many: true });
  });
  const { rt, advance, settle } = await open(store);
  const [asked, due] = (await list(rt, "alpha", "bob")).toSorted((a, b) =>
    a._id.localeCompare(b._id)
  );
  assertEquals([due.in, due.last?.thread, due.next], [["alpha"], "t1", before[0][1].next]);
  assertEquals([asked.in, asked.last?.outcome], [["alpha"], "waiting"]);
  await rt.call("chat.approve", { approval: "a1", answer: "once" }, { actor: person("bob") });
  await settle();
  assertEquals((await runs(rt, "asked")).map((run) => run.outcome), ["done"]);
  await advance(HOUR);
  const went = await runs(rt, "due");
  assertEquals(went.map((run) => [run.in, run.outcome, run.thread]), [
    ["alpha", "done", "t1"],
    ["alpha", "done", "t1"],
  ]);
  assertEquals(calls.map((call) => call.input), [{ of: "asked" }, { of: "due" }]);
  await rt.close();

  ({ epoch } = await store.open());
  await unshape(store, epoch, routines.reshapes!);
  const back = await store.findOne("routine", { _id: "due" });
  assertEquals([back?.in, back?.thread, back?.runs], ["alpha", "t1", 2]);
  assert(await store.findOne("sys.timers", { _id: "routine:due" }));
});
