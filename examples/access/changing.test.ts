/**
 * Who changes what, and who's shown it: each thing's list changed by each person to each other list
 * (`seen.set`), against what the design says; lists made by hand to get in; an agent showing things
 * to more people; a chat halfway from some who see it to others; and that nothing anyone does to
 * what they can't see changes it, or tells it from what isn't there.
 */
import { assertEquals, assertRejects } from "@std/assert";
import type { Actor, Runtime } from "../../runtime/mod.ts";
import { test } from "../../testing/mod.ts";
import {
  LISTS,
  mark,
  mayRead,
  north,
  open,
  PEOPLE,
  person,
  spacesOf,
  thingsOf,
  type Who,
} from "./world.ts";

const AT = "2026-06-01T00:00:00.000Z";
const names = Object.keys(LISTS);
/** What a call answers, or its failure's code. */
const said = (runtime: Runtime, action: string, input: unknown, actor: Actor) =>
  runtime.call(action, input, { actor }).then(
    () => "done",
    (error) => String(error.code ?? error),
  );

const LEVEL = { viewer: 1, editor: 2, manager: 3 };
const runs = (who: Who) => who.org === "owner" || who.org === "admin";
/** Whether someone may say who sees something, from one list to another: in every space on both. */
function mayShow(id: string, from: string[], to: string[], level: number): boolean {
  const who = PEOPLE[id];
  if (runs(who)) return true;
  const own = (space: string) => space === `personal:${id}`;
  const every = (list: string[]) =>
    list.every((space) => own(space) || LEVEL[who.in[space]] >= level);
  if (every(from) && every(to)) return true;
  // And a space's managers take it off what others see too.
  const mine = spacesOf(who).filter((space) => who.in[space] === "manager");
  const off = mine.filter((space) => from.includes(space) && !to.includes(space));
  const out = mine.filter((space) => to.includes(`-${space}`) && !from.includes(`-${space}`));
  const rest = (list: string[]) =>
    list.filter((one) => one !== "-" && !off.includes(one) && !out.includes(one.slice(1))).sort();
  return !!(off.length + out.length) && to.length > 0 && rest(from).join() === rest(to).join();
}

test("who sees something changes only by who may in every space on its list, before and after", async () => {
  const runtime = await open();
  const wrong: string[] = [];
  const targets = ["alpha", "beta", "both", "org", "noalpha", "orgalpha"];
  // Of each kind: what it takes, and whether all it takes is that (some refuse more: a name twice).
  const kinds: [string, string, number, boolean][] = [
    ["document", "d", 2, true],
    ["memory", "mem", 2, true],
    ["thread", "t", 2, false],
    ["card", "c", 2, false],
    ["workflow", "w", 2, false],
    ["routine", "r", 2, false],
    ["skill", "s", 3, false],
    ["mcpServer", "mcp", 3, false],
    ["envVar", "env", 3, false],
    ["agent", "a", 3, false],
  ];
  for (const id of ["al", "bo", "two", "gus", "be"]) {
    for (const [on, kind, level, exact] of kinds) {
      // Every kind by who manages some of it; the rest, by the plainest.
      if (!exact && id !== "al" && id !== "be") continue;
      for (const from of targets) {
        for (const to of targets) {
          if (from === to) continue;
          // (A card's own list has no space left out: its workflow says.)
          if (on === "card" && from === "noalpha") continue;
          const answer = await said(
            runtime,
            "seen.set",
            { on, id: `${kind}-${from}`, in: LISTS[to] },
            person(id),
          );
          if (answer === "done") await runtime.call("x.put", { docs: thingsOf(from, AT) });
          const may = mayRead(id, LISTS[from]) && mayShow(id, LISTS[from], LISTS[to], level);
          // An agent all spaces have is brought in, and taken out, by a space's managers.
          const joins = on === "agent" && LISTS[from].includes("*");
          if ((answer === "done" && !may && !joins) || (exact && may && answer !== "done")) {
            wrong.push(`${id} shows ${on} ${LISTS[from]} to ${LISTS[to]}: ${answer}`);
          }
        }
      }
    }
  }
  assertEquals(wrong, []);
  await runtime.close();
});

test("a list made by hand lets nobody in, and is kept as lists are", async () => {
  const runtime = await open();
  await runtime.call("x.put", {
    docs: [
      ["space", { _id: "star", name: "*", kind: "shared" }],
      ["space", { _id: "away", name: "Away", kind: "shared", archived: AT }],
    ],
  });
  const set = (who: string, list: string[], id = "d-alpha") =>
    runtime.call<{ in: string[] }>("seen.set", { on: "document", id, in: list }, {
      actor: person(who),
    }).then((done) => done.in.join(), (error) => String(error.code));
  for (
    const list of [
      [],
      ["-"],
      ["-hr"],
      ["*guests"],
      ["alpha", "-hr"],
      ["alpha", "*guests"],
      ["thread:t-hr"],
      ["document:d-alpha"],
      ["__proto__"],
      ["constructor"],
      ["alpha", "nowhere"],
      ["*", "-nowhere"],
      ["*", "-*"],
      ["alpha|beta"],
      ["^.*$"],
      ["alpha", "personal:al"],
      ["*", "personal:ha"],
      Array.from({ length: 10_000 }, (_, i) => `s${i}`),
      ["*", ...Array.from({ length: 10_000 }, (_, i) => `-s${i}`)],
    ]
  ) assertEquals(await set("own", list), "invalid", list.slice(0, 3).join());
  assertEquals(await set("own", ["*", "alpha", "-alpha"]), "*,alpha");
  assertEquals(await set("own", ["-hr", "*", "*", "-hr", "*guests"]), "*,*guests,-,-hr");
  assertEquals(await set("own", ["alpha", "alpha"]), "alpha");
  // What one may not do at once, they don't do in two steps.
  for (const step of [["alpha", "beta"], ["*", "-hr"], ["*", "alpha"], ["star"], ["away"]]) {
    assertEquals(await set("al", step), "forbidden", step.join());
  }
  assertEquals(await set("al", ["beta"], "d-both"), "beta");
  assertEquals(await set("al", ["alpha", "beta"], "d-both"), "not_found");
  await runtime.close();
});

test("an agent asks before more people see something, of each way there is to show it", async () => {
  const runtime = await open();
  /** Where it would show, when it asks; else what it answered. */
  const asks = (action: string, input: unknown, actor: Actor) =>
    runtime.call(action, input, { actor }).then(
      () => "done",
      (error) => error.code === "needs_approval" ? error.detail.to : error.code,
    );
  const show = (list: string[], actor: Actor) =>
    asks("seen.set", { on: "document", id: "d-alpha", in: list }, actor);
  const two = north("two", "personal:two");
  assertEquals(await show(["alpha", "beta"], two), "alpha beta");
  // A yes to one space isn't one to another, nor to all spaces one to guests too.
  assertEquals(await show(["beta"], { ...two, approved: ["alpha"] }), "beta");
  const make = (place: string, ...approved: string[]) =>
    asks("document.create", { in: place, title: "New" }, { ...north("own", "alpha"), approved });
  assertEquals(await make("*"), "*");
  assertEquals(await make("*", "*"), "done");
  assertEquals(await make("*guests", "*"), "*guests");
  assertEquals(await make("*guests", "*guests"), "done");
  // Seeing every card of a workflow shows other spaces' cards: also where the workflow is seen.
  const alphas = north("two", "thread:t-both");
  const watch = { workflow: "w-both", watch: ["beta"] };
  assertEquals(await asks("workflow.update", watch, alphas), "beta");
  assertEquals(await asks("workflow.update", watch, { ...alphas, approved: ["beta"] }), "done");
  await runtime.close();
});

test("who's asked isn't told of a space they don't see", async () => {
  const runtime = await open();
  // (A guest of Alpha's, whose agent works there, in a chat that Beta sees too.)
  const error = await assertRejects(
    () =>
      runtime.call("chat.rename", { thread: "t-both", title: "New" }, {
        actor: north("gus", "alpha"),
      }),
    Error,
    `${mark("spaceofalpha")} space and another space`,
  );
  assertEquals(error.message.includes(mark("spaceofbeta")), false);
  const asked = await runtime.call<string>("x.tool", {
    name: "request_access",
    input: { space: "hr", reason: "please" },
  }, { actor: north("gus", "alpha") });
  assertEquals(asked.includes(mark("spaceofhr")), false);
  await runtime.close();
});

test("a chat halfway from one space to another is read by neither's others", async () => {
  const runtime = await open();
  const messages = (place: (i: number) => string) =>
    Array.from({ length: 4 }, (_, i) => ["message", {
      _id: `half-${i}`,
      thread: "t-alpha",
      in: place(i),
      from: "own",
      to: [],
      text: "Half",
      at: AT,
    }]);
  const showing = { of: 4, done: 2, since: AT };
  const reads = async (actor: Actor) =>
    (await runtime.call<{ _id: string }[]>("x.find", {
      on: "message",
      filter: { thread: "t-alpha", text: "Half" },
    }, { actor })).length;
  const halfway = async (list: string[], place: (i: number) => string) => {
    await runtime.call("x.put", {
      docs: [
        ["thread", { _id: "t-alpha", title: "Chat", in: list, at: AT, showing }],
        ...messages(place),
      ],
    });
    return Object.fromEntries(
      await Promise.all(
        ["al", "be", "two", "ha", "gus", "nia"].map(async (id) => [id, await reads(person(id))]),
      ),
    );
  };
  const from = (was: string, now: string) => (i: number) => i < 2 ? now : was;
  // Opened to Beta: who's new sees it arrive, who was there misses nothing.
  assertEquals(
    await halfway(["alpha", "beta"], from("alpha", "thread:t-alpha")),
    { al: 4, be: 2, two: 4, ha: 0, gus: 4, nia: 0 },
  );
  // Closed to Beta: gone for it at once, as what's left says the chat, which says Alpha.
  assertEquals(
    await halfway(["alpha"], from("thread:t-alpha", "alpha")),
    { al: 4, be: 0, two: 4, ha: 0, gus: 4, nia: 0 },
  );
  // Nor does work there read more: Beta's agent, in a chat that Beta no longer sees.
  assertEquals(await reads(north("two", "beta")), 0);
  await runtime.close();
});

test("a space taken off a workflow reads none of its cards, its own or others', until it's back", async () => {
  const runtime = await open();
  const card = (id: string, own: string[], list: string[], workflow = "both") => ["card", {
    _id: id,
    workflow: `w-${workflow}`,
    own,
    in: list,
    column: "todo",
    order: 1,
    title: "A card",
    at: AT,
  }];
  // Beta sees every card of it: Alpha's too.
  await runtime.call("workflow.update", { workflow: "w-both", watch: ["beta"] }, {
    actor: person("two"),
  });
  await runtime.call("x.put", {
    docs: [
      card("alphas", ["alpha"], ["alpha", "beta"]),
      card("betas", ["beta"], ["beta"]),
      card("alls", ["*"], ["*"], "org"),
    ],
  });
  const reads = async (id: string) => {
    await runtime.idle();
    const found = await runtime.call<{ _id: string }[]>("x.find", {
      on: "card",
      filter: { title: "A card" },
    }, { actor: person(id) });
    return found.map((one) => one._id).sort().join();
  };
  const show = (workflow: string, list: string[], by: string) =>
    runtime.call("seen.set", { on: "workflow", id: `w-${workflow}`, in: list }, {
      actor: person(by),
    });
  assertEquals(await reads("be"), "alls,alphas,betas");
  await show("both", ["alpha"], "two");
  await show("org", ["*", "-hr"], "own");
  assertEquals([await reads("be"), await reads("ha"), await reads("al")], [
    "alls",
    "",
    "alls,alphas",
  ]);
  await show("both", ["alpha", "beta"], "own");
  await show("org", ["*"], "own");
  assertEquals([await reads("be"), await reads("ha")], ["alls,alphas,betas", "alls"]);
  await runtime.close();
});

test("what someone can't see, nothing they do changes", async () => {
  const kinds: Record<string, Record<string, unknown>> = {
    "chat.rename": { thread: "t", title: "Mine" },
    "chat.archive": { thread: "t", archived: true },
    "chat.fork": { thread: "t", message: "m" },
    "chat.move": { thread: "t", to: "alpha" },
    "chat.stop": { thread: "t" },
    "document.save": { document: "d", base: 1, text: "Mine" },
    "document.rename": { document: "d", title: "Mine" },
    "document.restore": { document: "d", version: 1 },
    "document.delete": { document: "d" },
    "workflow.update": { workflow: "w", name: "Mine" },
    "workflow.delete": { workflow: "w" },
    "card.update": { card: "c", title: "Mine" },
    "card.move": { card: "c", column: "done" },
    "card.delete": { card: "c" },
    "card.create": { workflow: "w", title: "Mine" },
    "routine.pause": { routine: "r" },
    "routine.run": { routine: "r" },
    "routine.update": { routine: "r", name: "Mine" },
    "routine.delete": { routine: "r" },
    "skill.update": { skill: "s", description: "Mine" },
    "skill.delete": { skill: "s" },
    "agent.update": { agent: "a", name: "Mine" },
    "agent.delete": { agent: "a" },
    "mcp.remove": { server: "mcp" },
  };
  const ids = ["thread", "message", "document", "workflow", "card", "routine", "skill", "agent"]
    .concat("server");
  const runtime = await open();
  const on = ["thread", "message", "document", "documentVersion", "workflow", "card", "routine"]
    .concat("routineRun", "skill", "skillFile", "agent", "mcpServer", "envVar", "memory", "file");
  const before = JSON.stringify(await runtime.call("x.all", { on }));
  const told: string[] = [];
  for (const id of ["al", "ha", "gus", "out"]) {
    for (const [action, input] of Object.entries(kinds)) {
      for (const name of names.filter((name) => !mayRead(id, LISTS[name]))) {
        const asked = (of: string) =>
          runtime.call(
            action,
            Object.fromEntries(
              Object.entries(input).map(([key, v]) => [key, ids.includes(key) ? `${v}-${of}` : v]),
            ),
            { actor: person(id) },
          ).then(
            (done) => JSON.stringify(done) ?? "",
            (error) => `${error.code}: ${error.message}`,
          ).then((answer) => answer.replaceAll(`-${of}`, "-it"));
        const [there, nowhere] = [await asked(name), await asked("nothing")];
        if (there !== nowhere) told.push(`${action} by ${id}: ${there} / ${nowhere}`);
      }
    }
  }
  assertEquals(told, []);
  assertEquals(JSON.stringify(await runtime.call("x.all", { on })), before);
  await runtime.close();
});
