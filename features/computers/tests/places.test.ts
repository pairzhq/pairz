/**
 * Who reaches computers, and what's on them, in an org of two squads: Alpha's computer serves an
 * app, Beta's another, and Bob's own is in his Personal space. Each reader, what they see in the
 * org's page and in Alpha's, and what they may do there; an agent in each place it works, a
 * channel both squads see and the org's among them, where there's no computer to use and it's
 * told so; a routine's run; and a computer that's in both squads, each in its own folder only.
 */
import { assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import {
  type Actor,
  type Context,
  createRuntime,
  defineAction,
  defineFeature,
  type Doc,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models from "../../models/mod.ts";
import { chat, type Prompt, type ToolContext } from "../../chat/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { identity } from "../../identity/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { computers, type Desk, type Preview } from "../mod.ts";
import { tools } from "../lib/tools.ts";
import { WORK } from "../lib/workloads.ts";
import { fakeComputer, tempFile, test } from "../../../testing/mod.ts";

const person = (id: string): Actor => ({ kind: "person", id });
/** North, at work for someone somewhere. */
const north = (id: string, at: string): Actor => ({
  kind: "agent",
  id: "north",
  for: person(id),
  in: at,
});
/** A routine's run, made as its maker, in a space. */
const routine = (id: string, at: string): Actor => ({
  ...person(id),
  in: at,
  via: { kind: "routine", id: "r1" },
});

const app = defineFeature({
  name: "app",
  collections: {
    plan: {
      schema: {
        type: "object",
        properties: { in: { type: "array", items: { type: "string" } } },
      },
    },
  },
  resources: {
    // Plans stand for a channel: several spaces see one, and work there is at `plan:<id>`.
    shared: { plan: { list: true } },
    agents: {
      north: {
        instructions: "Hi.",
        model: "fake/echo",
        default: true,
        tools: ["terminal"],
      },
    },
    computers: {
      approve: [],
      previews: { domain: "preview.test", key: "k" },
      publish: { domains: "app.test" },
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
    // A computer tool, run as an agent's turn there runs it.
    "t.tool": defineAction({
      input: { type: "object" },
      allow: () => true,
      run: async (ctx, { tool, input }: { tool: string; input?: Record<string, unknown> }) =>
        await tools[tool].run(
          input ?? {},
          { ...ctx, agent: "north", thread: "t1", trigger: "t" } as unknown as
            & ToolContext
            & Context,
        ),
    }),
  },
});

const at = "2026-12-22T10:00:00.000Z";
const member = (space: string, who: string, role: string): [string, Doc] => [
  "member",
  { _id: `${space}|${who}`, space, member: who, role },
];
const desk = (id: string, space: string, computer: string, owner: string): [string, Doc] => [
  "desk",
  {
    _id: id,
    in: space,
    computer,
    owner,
    name: computer,
    online: true,
    folder: space.replace(/.*:/, ""),
    answers: "asker",
    default: true,
    at,
  },
];
const served = (id: string, space: string, computer: string, by: string): [string, Doc] => [
  "preview",
  {
    _id: id,
    space,
    computer,
    folder: space,
    who: `person:${by}`,
    port: 3000,
    by,
    visibility: "members",
    name: id,
    published: at,
    at,
  },
];

const BOBS = "personal:bob";
async function start(store = memoryStore(), topic = crypto.randomUUID() as string) {
  const rt = await createRuntime({
    store,
    features: [models, chat, identity, contacts, spaces, computers, app],
    transports: [{ type: "in-process", config: { topic } }],
  });
  await rt.call("t.put", {
    docs: [
      ...["alpha", "beta"].map((id): [string, Doc] => [
        "space",
        { _id: id, name: id, kind: "shared" },
      ]),
      ["space", { _id: BOBS, name: "Personal", kind: "personal", owner: "bob" }],
      member("*", "person:own", "owner"),
      ...["bob", "al", "bea"].map((p) => member("*", `person:${p}`, "member")),
      member("*", "person:gus", "guest"),
      member(BOBS, "person:bob", "manager"),
      member("alpha", "person:bob", "editor"),
      member("alpha", "person:al", "manager"),
      member("alpha", "person:gus", "viewer"),
      member("beta", "person:bea", "editor"),
      ...["alpha", "beta", BOBS].map((s) => member(s, "agent:north", "editor")),
      ["plan", { _id: "both", in: ["alpha", "beta"] }],
      ...["al", "bea", "bob"].map((owner): [string, Doc] => [
        "computer",
        { _id: `${owner}s`, owner, name: `${owner}s`, secret: "", online: true, at },
      ]),
      desk("d-alpha", "alpha", "als", "al"),
      desk("d-beta", "beta", "beas", "bea"),
      desk("d-bob", BOBS, "bobs", "bob"),
      served("alpha-app", "alpha", "als", "al"),
      served("beta-app", "beta", "beas", "bea"),
      served("bobs-app", BOBS, "bobs", "bob"),
      ["domain", { _id: "a.example", space: "alpha", name: "alpha-app", token: "t", by: "al", at }],
      ["domain", { _id: "b.example", space: "beta", name: "beta-app", token: "t", by: "bea", at }],
    ],
  });
  return rt;
}

type Runtime = Awaited<ReturnType<typeof start>>;
const ids = (docs: { _id: string }[]) => docs.map((d) => d._id).sort().join(" ");

/** What someone reads on a page: its computers, and what they serve. */
const onPage = async (rt: Runtime, actor: Actor, place: string) => [
  ids(await rt.query<Desk[]>("desk.here", { in: place }, { actor })),
  ids(await rt.query<Preview[]>("preview.here", { in: place }, { actor })),
];

/** Each reader: what they see on the org's page and on Alpha's; whether they work, and manage, there. */
const READERS: [string, Actor, { org: string[]; alpha: string[]; may: string }][] = [
  ["who runs the org", person("own"), {
    org: ["d-alpha d-beta", "alpha-app beta-app"],
    alpha: ["d-alpha", "alpha-app"],
    may: "work manage",
  }],
  ["Alpha's admin", person("al"), {
    org: ["d-alpha", "alpha-app"],
    alpha: ["d-alpha", "alpha-app"],
    may: "work manage",
  }],
  ["a member of Alpha", person("bob"), {
    org: ["d-alpha", "alpha-app"],
    alpha: ["d-alpha", "alpha-app"],
    may: "work",
  }],
  ["a guest in Alpha", person("gus"), {
    org: ["d-alpha", "alpha-app"],
    alpha: ["d-alpha", "alpha-app"],
    may: "",
  }],
  ["someone only in Beta", person("bea"), {
    org: ["d-beta", "beta-app"],
    alpha: ["", ""],
    may: "",
  }],
  ["North in Alpha, for Bob", north("bob", "alpha"), {
    org: ["d-alpha", "alpha-app"],
    alpha: ["d-alpha", "alpha-app"],
    may: "",
  }],
  ["North in Beta, for who runs the org", north("own", "beta"), {
    org: ["d-beta", "beta-app"],
    alpha: ["", ""],
    may: "",
  }],
  ["North in a channel of both, for who runs the org", north("own", "plan:both"), {
    org: ["", ""],
    alpha: ["", ""],
    may: "",
  }],
  ["North in an org channel, for Bob", north("bob", "*"), {
    org: ["", ""],
    alpha: ["", ""],
    may: "",
  }],
  ["a routine's run in Alpha, for who runs the org", routine("own", "alpha"), {
    org: ["d-alpha", "alpha-app"],
    alpha: ["d-alpha", "alpha-app"],
    may: "",
  }],
];

test("computers and apps: each reader sees their spaces', on the org's page and in a space", async () => {
  for (const store of [memoryStore(), await sqliteStore({ path: await tempFile() })]) {
    const rt = await start(store);
    try {
      for (const [who, actor, { org, alpha }] of READERS) {
        assertEquals(await onPage(rt, actor, "*"), org, `${who}, on the org's page`);
        assertEquals(await onPage(rt, actor, "alpha"), alpha, `${who}, in Alpha`);
      }
      // A Personal space's are its person's, there only.
      assertEquals(await onPage(rt, person("bob"), BOBS), ["d-bob", "bobs-app"]);
      assertEquals(await onPage(rt, person("al"), BOBS), ["", ""]);
      // Custom domains, the same way.
      const domains = async (id: string, place: string) =>
        ids(
          (await rt.call<{ domains: { _id: string }[] }>("domain.list", { in: place }, {
            actor: person(id),
          })).domains,
        );
      assertEquals(await domains("own", "*"), "a.example b.example");
      assertEquals(await domains("bea", "*"), "b.example");
      assertEquals(await domains("bea", "alpha"), "");
      // Someone outside sees nothing, and may ask for none.
      for (const actor of [{ kind: "contact", id: "c1" }, { kind: "public", id: "public" }]) {
        await assertRejects(() => onPage(rt, actor, "alpha"));
      }
    } finally {
      await rt.close();
    }
  }
});

test("computers: who works on one, and who manages it, as their role in its space says", async () => {
  const rt = await start();
  try {
    const does = async (what: () => Promise<unknown>) => {
      try {
        await what();
        return true;
      } catch (error) {
        const { code } = error as { code?: string };
        // Where they may, it's asked of the computer, which isn't connected here.
        if (code === "offline" || code === "unavailable") return true;
        assertEquals(["forbidden", "not_found", "invalid"].includes(code ?? ""), true, `${error}`);
        return false;
      }
    };
    for (const [who, actor, { may }] of READERS) {
      if (actor.kind !== "person" || actor.via) continue;
      const works = await does(() =>
        rt.call("computer.work", {
          desk: "d-alpha",
          work: "files.list",
          input: {},
        }, { actor })
      );
      const manages = await does(() => rt.call("computer.default", { desk: "d-alpha" }, { actor }));
      const changes = await does(() =>
        rt.call("computer.preview.visibility", { label: "alpha-app", visibility: "link" }, {
          actor,
        })
      );
      assertEquals([works && "work", manages && "manage"].filter(Boolean).join(" "), may, who);
      assertEquals(changes, manages, `${who}: its app`);
    }
  } finally {
    await rt.close();
  }
});

test("a computer goes in one space at a time: not in all of them, nor where several see a channel", async () => {
  const rt = await start();
  try {
    // Who runs the org may write everywhere, and a member writes in what all spaces see: still not there.
    await rt.call("t.put", {
      docs: [["computer", {
        _id: "owns",
        owner: "own",
        name: "owns",
        secret: "",
        online: true,
        at,
      }]],
    });
    for (const [who, computer] of [["own", "owns"], ["bob", "bobs"]]) {
      for (const place of ["*", "*guests", "plan:both"]) {
        for (
          const [action, input] of [
            ["computer.share", { computer, in: place }],
            ["computer.code", { in: place }],
            ...(who === "bob" ? [["computer.move", { desk: "d-bob", to: place }] as const] : []),
          ] as const
        ) {
          const error = await assertRejects(
            () => rt.call(action, input, { actor: person(who) }),
            Error,
          );
          assertStringIncludes(error.message, "one space at a time", `${who} ${action} ${place}`);
        }
      }
      await assertRejects(() =>
        rt.call("computer.provision", { owner: who, name: "new", in: "*" })
      );
    }
    await assertRejects(
      () => rt.call("computer.preview", { in: "*", port: 3000 }, { actor: person("own") }),
      Error,
      "more than one space sees it",
    );
    assertEquals(
      ids(await rt.query<Desk[]>("desk.here", { in: "*" }, { actor: person("own") })),
      "d-alpha d-beta",
    );
  } finally {
    await rt.close();
  }
});

test("an agent's computer: its space's, and that folder alone; where several spaces see its chat, none, and it says what to do", async () => {
  const topic = crypto.randomUUID();
  const rt = await start(memoryStore(), topic);
  let machine: ReturnType<typeof fakeComputer> | undefined;
  try {
    // One computer, in both squads.
    const { code } = await rt.call<{ code: string }>("computer.code", { in: "alpha" }, {
      actor: person("al"),
    });
    machine = fakeComputer(topic, `code:${code}`, { info: { hostname: "shared" } });
    await machine.worker.ready;
    const mine = () =>
      rt.query<{ _id: string; name?: string }[]>("computer.mine", {}, { actor: person("al") });
    for (let i = 0; i < 300 && !(await mine()).some((c) => c.name === "shared"); i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    const shared = (await mine()).find((c) => c.name === "shared")!._id;
    await rt.call("t.put", { docs: [member("beta", "person:al", "editor")] });
    await rt.call("computer.share", { computer: shared, in: "beta" }, { actor: person("al") });

    const terminal = (actor: Actor) =>
      rt.call("t.tool", { tool: "terminal", input: { command: "ls", computer: "shared" } }, {
        actor,
      });
    for (const place of ["alpha", "beta"]) {
      await terminal(north("own", place));
      const { scope } = machine.asked.findLast((a) => a.work === WORK.terminal)!.input;
      assertEquals(scope, { space: place, folder: place, who: "agent:north" });
    }
    const asked = machine.asked.length;
    for (const place of ["plan:both", "*", "*guests"]) {
      for (
        const [tool, input] of [
          ["terminal", { command: "ls" }],
          ["terminal", { command: "ls", computer: "shared" }],
          ["start_job", { command: "ls" }],
          ["list_jobs", {}],
          ["list_files", {}],
          ["read_file", { path: "a" }],
          ["write_file", { path: "a", content: "a" }],
          ["browser", { actions: [] }],
          ["preview", { port: 3000 }],
          ["preview", { port: 3000, visibility: "link" }],
          ["publish", { name: "shop", port: 3000 }],
        ] as const
      ) {
        const said = await rt.call("t.tool", { tool, input }, { actor: north("own", place) });
        assertStringIncludes(String(said), "more than one space sees it", `${tool} in ${place}`);
      }
    }
    assertEquals(machine.asked.length, asked, "nothing was asked of the computer");
  } finally {
    await machine?.worker.stop();
    await rt.close();
  }
});

test("an org channel's agent knows there's no computer there; in a space's, whose it works on", async () => {
  const rt = await start();
  try {
    const knows = async (place: string, who: string) => {
      const { thread } = await rt.call<{ thread: string }>("chat.send", {
        text: "hello",
        in: place,
      }, { actor: person(who) });
      await rt.idle();
      const prompt = await rt.query<Prompt>("thread.prompt", { thread, agent: "north" }, {});
      return [...prompt.history.map((m) => m.text ?? ""), ...prompt.turn.map((c) => c.text)]
        .join("\n");
    };
    assertStringIncludes(await knows("*", "own"), "There's no computer in this conversation");
    assertStringIncludes(await knows("alpha", "bob"), "You work on this space's computer, als");
  } finally {
    await rt.close();
  }
});
