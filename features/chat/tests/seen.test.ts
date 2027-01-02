/**
 * Channels seen by one space, several, all of them, and guests too, through
 * everything a person meets them by: what each reads and writes, live, by a
 * file's address, in Files and in lists, a mention and a notice; what an
 * agent asked there reads, remembers and shows elsewhere, through its real
 * turns; and who sees one changing, the whole of it, however far it has got.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Doc,
  type Runtime,
  type Store,
} from "../../../runtime/mod.ts";
import { unshape } from "../../../runtime/reshape.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresPool, postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { type Memory, memory } from "../../memory/mod.ts";
import { type Approval, chat, type Message, type Thread, tool } from "../mod.ts";
import type { Listed, Moving } from "../collections/thread.ts";
import type { Team } from "../lib/agents.ts";
import { attached } from "./fixtures/files.ts";
import { tempFile, test, TEST_ACTOR, testWho } from "../../../testing/mod.ts";

const person = (id: string): Actor => ({ kind: "person", id });
/** Who runs the org; an editor in Alpha; one in Beta; one in no space; Alpha's guest; a customer. */
const [own, al, be, nia, gus] = ["own", "al", "be", "nia", "gus"].map(person);
const carla: Actor = { kind: "contact", id: "c-carla-01" };
const PEOPLE: Record<string, Actor> = { own, al, be, nia, gus, carla };

const textOf = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";
/** What each turn was told. */
const told: string[] = [];

/** "use <tool> <input>" calls it, and says what it answered; anything else, "ok". */
const script: LlmAdapter = {
  async *generate({ messages, instructions }) {
    told.push([instructions ?? "", ...messages.map(textOf)].join("\n"));
    const last = messages.findLast((m) => !textOf(m).startsWith("<context"))!;
    if (last.role === "tool") return void (yield { type: "text", text: `saw: ${textOf(last)}` });
    const asked = textOf(last).match(/use (\w+) (\{.*\})/s);
    if (!asked) return void (yield { type: "text", text: "ok" });
    yield {
      type: "tool_call",
      call: { id: crypto.randomUUID(), name: asked[1], input: JSON.parse(asked[2]) },
    };
  },
};

const app = defineFeature({
  name: "app",
  adapters: { llm: { s: script } },
  actions: {
    "test.put": defineAction({
      input: { type: "object" },
      run: async (ctx, { docs }: { docs: [string, Doc][] }) => {
        for (const [c, d] of docs) {
          await ctx.as().db.collection(c).replaceOne({ _id: d._id }, d, { upsert: true });
        }
      },
    }),
    "test.find": defineAction({
      input: { type: "object" },
      run: (ctx, { c, f }: { c: string; f?: Record<string, unknown> }) =>
        ctx.as().db.collection(c).find(f ?? {}),
    }),
  },
  views: {
    "test.said": (item: { thread: string }, ctx) =>
      ctx.db.collection("message").query<Message[]>("conversation", { thread: item.thread })
        .value?.map((m) => m.text),
  },
  resources: {
    provider: { s: { adapter: "s" } },
    memory: { embedder: "hash/words" },
    agents: {
      lead: {
        instructions: "Lead.",
        model: "s/x",
        default: true,
        tools: [
          "look",
          "remember",
          "recall",
          "list_conversations",
          "read_conversation",
          "send_message",
        ],
      },
      scout: { instructions: "Scout.", model: "s/x" },
    },
    tools: {
      // All it can read of chats, as any tool of an app's reads it.
      look: tool({
        description: "What it can read of chats",
        run: async (_, ctx) => {
          const ids = async (c: string) =>
            (await ctx.db.collection<{ _id: string; text?: string; name?: string }>(c).find({}))
              .map((d) => d.text ?? d.name ?? d._id);
          return [
            `chats: ${(await ids("thread")).sort().join(" ")}`,
            `files: ${(await ids("file")).sort().join(" ")}`,
            `said: ${(await ids("message")).filter((t) => t.startsWith("in ")).sort().join(", ")}`,
          ].join("; ");
        },
      }),
    },
  },
});

const member = (space: string, who: string, role: string, more = {}): [string, Doc] => [
  "member",
  { _id: `${space}|${who}`, space, member: who, role, ...more },
];

/** Each chat here, and who sees it. */
const CHATS: Record<string, string[]> = {
  alpha: ["alpha"],
  both: ["alpha", "beta"],
  general: ["*"],
  open: ["*", "*guests"],
};

type Here = {
  rt: Runtime;
  /** Says something in a chat, and waits for what it sets going. */
  say(who: Actor, thread: string, text: string, more?: Record<string, unknown>): Promise<void>;
  /** What someone reads there. */
  reads(who: Actor, thread: string): Promise<string[]>;
  /** What the agent last said there. */
  answer(thread: string): Promise<string>;
  find<T = Doc>(c: string, f?: Record<string, unknown>): Promise<T[]>;
};

/** The org: Alpha, Beta and Gamma, its people, and a channel for each list, with a message and a file. */
async function org(fn: (here: Here) => Promise<void>, store: Store = memoryStore()) {
  const rt = await createRuntime({
    store,
    features: [models, identity, spaces, contacts, chat, memory, testWho, app],
  });
  try {
    await rt.call("test.put", {
      docs: [
        ...["alpha", "beta", "gamma"].map((id): [string, Doc] => [
          "space",
          { _id: id, name: id[0].toUpperCase() + id.slice(1), kind: "shared" },
        ]),
        member("*", "person:own", "owner"),
        ...["al", "be", "nia"].map((p) => member("*", `person:${p}`, "member")),
        member("*", "person:gus", "guest"),
        member("alpha", "person:al", "editor"),
        member("alpha", "person:gus", "editor"),
        member("beta", "person:be", "editor"),
        ...["alpha", "beta", "gamma"].map((s) => member(s, "agent:lead", "editor")),
        member("alpha", "agent:scout", "editor"),
        member("beta", "agent:scout", "editor"),
      ],
    });
    for (const p of [al, own]) await rt.call("space.personal", {}, { actor: p });
    const here: Here = {
      rt,
      say: async (who, thread, text, more = {}) => {
        await rt.call("chat.send", { thread, text, ...more }, { actor: who });
        await rt.idle();
      },
      reads: async (who, thread) =>
        (await rt.query<Message[]>("message.history", { thread }, { actor: who }))
          .filter((m) => m.from !== "lead" && !m.private).map((m) => m.text ?? ""),
      answer: async (thread) =>
        (await rt.query<Message[]>("message.history", { thread }, { actor: own }))
          .findLast((m) => m.from === "lead" && !m.private)?.text ?? "",
      find: (c, f) => rt.call("test.find", { c, f }),
    };
    for (const [id, list] of Object.entries(CHATS)) {
      await rt.call("chat.open", {
        thread: id,
        in: list.includes("*") ? "*" : "alpha",
        title: id,
        channel: true,
      }, { actor: own });
      if (list.length > 1) {
        await rt.call("seen.set", { on: "thread", id, in: list }, { actor: own });
      }
      await here.say(own, id, `in ${id}`, {
        files: await attached(rt, [{ name: `${id}.txt`, type: "text/plain", data: btoa(id) }], {
          actor: own,
        }),
      });
    }
    await fn(here);
  } finally {
    await rt.close();
  }
}

const code = (call: Promise<unknown>) =>
  call.then(() => "done", (e: { code?: string }) => e.code ?? "failed");

const stores: Record<string, () => Promise<Store> | Store> = {
  memory: () => memoryStore(),
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
  pglite: async () => await postgresStore({ pool: await postgresPool({ url: ":memory:" }) }),
};

/** Who reads which, and writes in which. */
const SEES: Record<string, [reads: string, writes: string]> = {
  own: ["alpha both general open", "alpha both general open"],
  al: ["alpha both general open", "alpha both general open"],
  be: ["both general open", "both general open"],
  nia: ["general open", "general open"],
  gus: ["alpha both open", "alpha both"],
  carla: ["", ""],
};

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: each person reads the chats they see, what's in them, and their files`, async () => {
    await org(async ({ rt, reads, find }) => {
      const files = await find<{ _id: string; name: string }>("file");
      for (const [who, [sees, writes]] of Object.entries(SEES)) {
        const actor = PEOPLE[who];
        const read: string[] = [], opened: string[] = [], wrote: string[] = [];
        for (const id of Object.keys(CHATS)) {
          const said = await reads(actor, id).catch((): string[] => []);
          if (said.includes(`in ${id}`)) read.push(id);
          const file = files.find((f) => f.name === `${id}.txt`)!;
          const served = await rt.fetch(
            new Request(`https://app.test/files/${encodeURIComponent(file._id)}`, {
              headers: { [TEST_ACTOR]: JSON.stringify(actor) },
            }),
          );
          if (served.status === 200 && await served.text() === id) opened.push(id);
          const sent = code(rt.call("chat.send", { thread: id, text: "hi" }, { actor }));
          if (await sent === "done") wrote.push(id);
        }
        assertEquals([who, read.join(" "), opened.join(" "), wrote.join(" ")], [
          who,
          sees,
          sees,
          writes,
        ]);
      }
      await rt.idle();
    }, await make());
  });

  test(`${name}: a space lists what it sees, and the org what isn't kept in a Personal space; files too`, async () => {
    await org(async ({ rt }) => {
      const listed = async (actor: Actor, params: Record<string, unknown>) =>
        (await rt.query<Listed[]>("thread.recent", params, { actor })).map((t) => t._id).sort();
      const files = async (actor: Actor, at: string) =>
        (await rt.query<Message[]>("message.files", { in: at }, { actor })).map((m) => m.thread)
          .sort();
      assertEquals(await listed(al, { in: "alpha" }), ["alpha", "both", "general", "open"]);
      // Under a space in the sidebar: what names it, since what all see is under the org.
      assertEquals(await listed(al, { in: "alpha", named: true }), ["alpha", "both"]);
      assertEquals(await listed(al, { in: "*", named: true }), ["general", "open"]);
      assertEquals(await listed(be, { in: "beta" }), ["both", "general", "open"]);
      assertEquals(await listed(gus, { in: "alpha" }), ["alpha", "both", "open"]);
      assertEquals(await listed(nia, { in: "*" }), ["general", "open"]);
      assertEquals(await files(al, "alpha"), ["alpha", "both", "general", "open"]);
      assertEquals(await files(be, "beta"), ["both", "general", "open"]);
      assertEquals(await files(gus, "alpha"), ["alpha", "both", "open"]);
      assertEquals(await files(own, "gamma"), ["general", "open"]);
      assertEquals(await files(nia, "*"), ["general", "open"]);
    }, await make());
  });
}

test("who makes one for all spaces runs the org; a reply's thread there is anyone's who writes", async () => {
  await org(async ({ rt, find, reads }) => {
    for (const who of [al, nia, gus]) {
      assertEquals(
        await code(
          rt.call("chat.open", { in: "*", title: "mine", channel: true }, { actor: who }),
        ),
        "forbidden",
      );
    }
    const [m] = await find<Message>("message", { thread: "general", from: "own" });
    const { thread } = await rt.call<{ thread: string }>("chat.send", {
      under: m._id,
      text: "about this",
    }, { actor: nia });
    await rt.idle();
    const [made] = await find<Thread>("thread", { _id: thread });
    assertEquals([made.in, made.parent?.thread], [["*"], "general"]);
    assertEquals(await reads(be, thread), ["about this"]);
    assertEquals(await reads(gus, thread), []);
    // In one several spaces see, it says the channel, whose list says who reads it.
    const [b] = await find<Message>("message", { thread: "both", from: "own" });
    const { thread: under } = await rt.call<{ thread: string }>("chat.send", {
      under: b._id,
      text: "and this",
    }, { actor: be });
    await rt.idle();
    assertEquals((await find<Thread>("thread", { _id: under }))[0].in, ["thread:both"]);
    assertEquals([await reads(al, under), await reads(nia, under)], [["and this"], []]);
    // A guest reads what's open to them, and isn't shown where to write.
    const team = async (actor: Actor, id: string, at: string) =>
      (await rt.query<Team>("thread.agents", { in: at, thread: id }, { actor })).reads ?? false;
    assertEquals(
      [await team(gus, "open", "*guests"), await team(nia, "open", "*guests")],
      [true, false],
    );
    assertEquals(await team(al, "both", "thread:both"), false);
  });
});

test("who answers there: the agents every space on it has, and whom it says by default", async () => {
  await org(async ({ rt }) => {
    const team = async (at: string, thread: string, who = al) => {
      const t = await rt.query<Team>("thread.agents", { in: at, thread }, { actor: who });
      return [t.here.join(" "), t.default.join(" "), t.people.map((p) => p.id).sort().join(" ")];
    };
    assertEquals(await team("alpha", "alpha"), ["lead scout", "lead", "gus"]);
    assertEquals(await team("thread:both", "both"), ["lead scout", "lead", "be gus"]);
    // All spaces: the org's own team, and its people to mention, but its guests unless they read.
    const [, usual, people] = await team("*", "general");
    assertEquals([usual, people], ["lead", "be nia own"]);
    assertEquals((await team("*guests", "open"))[2], "be gus nia own");
    // Its default is who runs the org's to say.
    assertEquals(
      await code(rt.call("space.agent", { space: "*", agent: "scout" }, { actor: al })),
      "forbidden",
    );
    // (One some spaces don't have isn't the org's: what it answers there, they'd read.)
    assertEquals(
      await code(rt.call("space.agent", { space: "*", agent: "scout" }, { actor: own })),
      "invalid",
    );
    await rt.call("space.agent", { space: "*", agent: null }, { actor: own });
    assertEquals((await team("*", "general"))[1], "");
  });
});

test("live: who's taken off loses it at once, and who's added sees it all", async () => {
  await org(async ({ rt, say }) => {
    const watch = async (actor: Actor) => {
      const o = rt.observe<string[]>("test.said", { thread: "both" }, { actor });
      await o.ready;
      return () => {
        const now = o.get();
        return now.status === "ready" ? now.value ?? [] : [];
      };
    };
    const said = (seen: () => string[]) => seen().filter((t) => t !== "ok");
    const [als, bes, nias] = [await watch(al), await watch(be), await watch(nia)];
    assertEquals([said(als), said(bes), said(nias)], [["in both"], ["in both"], []]);
    await say(al, "both", "one");
    assertEquals([said(als), said(bes)], [["in both", "one"], ["in both", "one"]]);
    // Several still: nothing in it changes, its list says all.
    await rt.call("seen.set", { on: "thread", id: "both", in: ["alpha", "gamma"] }, { actor: own });
    await rt.idle();
    assertEquals(bes(), []);
    await say(al, "both", "two");
    assertEquals(bes(), []);
    assert(als().includes("two"));
    // All of them: everyone, its history and what's new.
    await rt.call("seen.set", { on: "thread", id: "both", in: ["*"] }, { actor: own });
    await rt.idle();
    await say(al, "both", "three");
    for (const seen of [als, bes, nias]) {
      assertEquals(said(seen), ["in both", "one", "two", "three"]);
    }
  });
});

test("a mention reaches who reads it there, and nobody else", async () => {
  await org(async ({ say, find }) => {
    for (const id of Object.keys(CHATS)) {
      await say(own, id, "look", { to: ["al", "be", "nia", "gus"] });
    }
    const mentions = await find<{ owner: string; thread: string }>("mention");
    const of = (id: string) =>
      mentions.filter((m) => m.thread === id).map((m) => m.owner).sort().join(" ");
    assertEquals(Object.keys(CHATS).map((id) => [id, of(id)]), [
      ["alpha", "al gus"],
      ["both", "al be gus"],
      ["general", "al be nia"],
      ["open", "al be gus nia"],
    ]);
  });
});

test("an agent asked in a channel reads what everyone there sees, and its person's own", async () => {
  await org(async ({ rt, say, answer }) => {
    const mine = (await rt.call<{ space: string }>("space.personal", {}, { actor: al })).space;
    const { thread: own_ } = await rt.call<{ thread: string }>("chat.send", {
      in: mine,
      text: "in my own",
    }, { actor: al });
    await rt.idle();
    const looks = async (thread: string) => {
      await say(al, thread, "use look {}");
      const [, chats, files, said] = (await answer(thread)).match(
        /chats: (.*?); files: (.*?); said: (.*)/,
      )!;
      return [chats.replace(own_, "mine").split(" ").sort().join(" "), files, said];
    };
    // In Alpha, with a guest in it: what its guests see too.
    assertEquals(await looks("alpha"), [
      "alpha both mine open",
      "alpha.txt both.txt open.txt",
      "in alpha, in both, in my own, in open",
    ]);
    assertEquals(await looks("both"), [
      "both mine open",
      "both.txt open.txt",
      "in both, in my own, in open",
    ]);
    assertEquals(await looks("general"), [
      "general mine open",
      "general.txt open.txt",
      "in general, in my own, in open",
    ]);
    // By its id, or listed: the same.
    await say(al, "general", `use read_conversation {"conversation":"alpha"}`);
    assertEquals(await answer("general"), `saw: No conversation "alpha" that you can read.`);
    await say(al, "general", "use list_conversations {}");
    assert(!/- (alpha|both) /.test(await answer("general")), await answer("general"));
    await say(al, "alpha", "use list_conversations {}");
    assert((await answer("alpha")).includes("both “both” (seen by spaces alpha, beta)"));
    assert((await answer("alpha")).includes("open “open” (all spaces see it)"));
  });
});

test("an agent is told plainly who reads what it writes there", async () => {
  await org(async ({ say }) => {
    told.length = 0;
    await say(al, "general", "hello");
    assert(
      told.at(-1)!.includes(
        "This conversation is in #general, which all the org's spaces see: everyone in the org " +
          "reads what you write here, but its guests.",
      ),
      told.at(-1),
    );
    await say(al, "both", "hello");
    assert(
      told.at(-1)!.includes(
        "This conversation is in #both, which Alpha and others see together: everyone in any of " +
          "them reads what you write here.",
      ),
      told.at(-1),
    );
  });
});

test("what an agent learns somewhere is recalled only where all who read see it", async () => {
  await org(async ({ rt, say, find, answer }) => {
    const remembers = (who: Actor, thread: string, text: string) =>
      say(who, thread, `use remember {"text":"${text}","about":"everyone"}`);
    await remembers(al, "alpha", "the launch is in March");
    await remembers(al, "both", "the launch budget is ten");
    await remembers(own, "general", "the launch party is Friday");
    const kept = await find<Memory>("memory");
    assertEquals(kept.map((m) => [m.text, m.in]).sort(), [
      ["the launch budget is ten", ["alpha", "beta"]],
      ["the launch is in March", ["alpha"]],
      ["the launch party is Friday", ["*"]],
    ]);
    const recalls = async (who: Actor, thread: string) => {
      await say(who, thread, `use recall {"query":"the launch"}`);
      const said = await answer(thread);
      return ["March", "ten", "Friday"].filter((t) => said.includes(t)).join(" ");
    };
    // Alpha has a guest, who reads none of what all spaces see: nor does what's said there say it.
    assertEquals(await recalls(al, "alpha"), "March ten");
    assertEquals(await recalls(be, "both"), "ten");
    assertEquals(await recalls(nia, "general"), "Friday");
    // Without the guest, Alpha's people all see it.
    await rt.call("member.remove", { space: "alpha", member: { kind: "person", id: "gus" } }, {
      actor: own,
    });
    assertEquals(await recalls(al, "alpha"), "March ten Friday");
    // And each page lists what it sees.
    const listed = async (who: Actor, at: string) =>
      (await rt.query<Memory[]>("memory.list", { in: at }, { actor: who })).length;
    assertEquals([await listed(al, "alpha"), await listed(be, "beta"), await listed(nia, "*")], [
      3,
      2,
      1,
    ]);
  });
});

test("from a space to a channel all spaces see: its person says yes first, told how many would", async () => {
  await org(async ({ rt, say, find }) => {
    await say(al, "alpha", `use send_message {"thread":"general","text":"news from Alpha"}`);
    const [asked] = await rt.query<Approval[]>("approval.pending", {}, { actor: al });
    assertEquals([asked.work, asked.on, asked.name, asked.people], ["share", "*", "all spaces", 4]);
    assertEquals((await find("message", { thread: "general", text: "news from Alpha" })).length, 0);
    await rt.call("chat.approve", { approval: asked._id, answer: "once" }, { actor: al });
    await rt.idle();
    const [there] = await find<Message>("message", { thread: "general", text: "news from Alpha" });
    assertEquals([there.in, there.from], ["*", "lead"]);
    // Within what all see, nothing to ask.
    await say(al, "general", `use send_message {"thread":"general","text":"again"}`);
    const shares = (await rt.query<Approval[]>("approval.pending", {}, { actor: al }))
      .filter((a) => a.work === "share");
    assertEquals(shares, []);
  });
});

test("showing one to more says first what they'd see: how much was said, and what it drew on", async () => {
  await org(async ({ rt }) => {
    await rt.call("test.put", {
      docs: [["message", {
        _id: "drew",
        thread: "alpha",
        in: "alpha",
        from: "lead",
        to: [],
        text: "from Gamma",
        drew: ["gamma"],
        at: new Date().toISOString(),
      }]],
    });
    const moving = await rt.query<Moving>("thread.moving", { thread: "alpha", in: ["*"] }, {
      actor: own,
    });
    assertEquals(
      [moving.messages, moving.files, moving.drew.map((p) => p.name), moving.elsewhere],
      [3, 1, ["Gamma"], 0],
    );
  });
});

/** What each thing in a chat says of where it is. */
const placesOf = async ({ find }: Here, id: string) => [
  ...new Set(
    [...await find<Message>("message", { thread: id }), ...await find("file", { thread: id })]
      .map((d) => String(d.in)),
  ),
];

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: one space, several, all, and back: what's in it goes along, its threads too`, async () => {
    await org(async (here) => {
      const { rt, reads, find, say } = here;
      const [m] = await find<Message>("message", { thread: "alpha", from: "own" });
      const { thread: sub } = await rt.call<{ thread: string }>("chat.send", {
        under: m._id,
        text: "under it",
      }, { actor: al });
      await rt.idle();
      const show = async (list: string[]) => {
        await rt.call("seen.set", { on: "thread", id: "alpha", in: list }, { actor: own });
        await rt.idle();
        const [t] = await find<Thread>("thread", { _id: "alpha" });
        const [s] = await find<Thread>("thread", { _id: sub });
        const sees = [];
        for (const [who, actor] of Object.entries(PEOPLE)) {
          if (actor === carla) continue;
          const both = [await reads(actor, "alpha"), await reads(actor, sub)];
          if (both[0].includes("in alpha") && both[1].includes("under it")) sees.push(who);
        }
        assertEquals(t.showing, undefined);
        return [t.in, s.in, await placesOf(here, "alpha"), await placesOf(here, sub), sees];
      };
      const at = "thread:alpha";
      assertEquals(await show(["alpha", "beta"]), [["alpha", "beta"], [at], [at], [at], [
        "own",
        "al",
        "be",
        "gus",
      ]]);
      assertEquals(await show(["*"]), [["*"], ["*"], ["*"], ["*"], ["own", "al", "be", "nia"]]);
      assertEquals(await show(["*", "-", "-beta"]), [["*", "-", "-beta"], [at], [at], [at], [
        "own",
        "al",
        "nia",
      ]]);
      assertEquals(await show(["beta"]), [["beta"], ["beta"], ["beta"], ["beta"], ["own", "be"]]);
      await say(be, "alpha", "now ours");
      assertEquals(await placesOf(here, "alpha"), ["beta"]);
    }, await make());
  });
}

test("stopped halfway, it goes on from there; meanwhile nobody new reads it, and who's on both misses nothing", async () => {
  await org(async (here) => {
    const { rt, reads, find } = here;
    const docs = Array.from({ length: 6 }, (_, i): [string, Doc] => ["message", {
      _id: `h${i}`,
      thread: "both",
      // Half of it says where it is now; the rest, still the channel.
      in: i < 3 ? "alpha" : "thread:both",
      from: "own",
      to: [],
      text: `h${i}`,
      at: `2026-01-01T00:00:0${i}.000Z`,
    }]);
    const [both] = await find<Thread>("thread", { _id: "both" });
    await rt.call("test.put", {
      docs: [...docs, ["thread", {
        ...both,
        in: ["alpha"],
        showing: {
          of: 8,
          done: 3,
          since: new Date(Date.now() - 1000).toISOString(),
          at: { thread: "both", after: "2026-01-01T00:00:02.000Z" },
        },
      }]],
    });
    const all = ["h0", "h1", "h2", "h3", "h4", "h5", "in both"];
    assertEquals([await reads(al, "both"), await reads(be, "both")], [all, []]);
    // Not changed again meanwhile.
    assertEquals(
      await code(rt.call("seen.set", { on: "thread", id: "both", in: ["beta"] }, { actor: own })),
      "busy",
    );
    await rt.call("chat.place", { id: "both" });
    assertEquals(await placesOf(here, "both"), ["alpha"]);
    assertEquals((await find<Thread>("thread", { _id: "both" }))[0].showing, undefined);
    assertEquals([await reads(al, "both"), await reads(be, "both")], [all, []]);
  });
});

test("what can't be shown to several says why: a customer's chat, a space's first channel, a thread's own", async () => {
  await org(async ({ rt, find }) => {
    await rt.call("contact.start", { id: carla.id, in: "alpha", via: "whatsapp", name: "Carla" });
    const { thread: hers } = await rt.call<{ thread: string }>("contact.chat", {
      contact: carla.id,
      in: "alpha",
    });
    await rt.idle();
    const show = (id: string, list = ["alpha", "beta"]) =>
      rt.call("seen.set", { on: "thread", id, in: list }, { actor: own });
    await assertRejects(() => show(hers), Error, "stays in one space");
    const { thread: first } = await rt.call<{ thread: string }>("chat.open", {
      in: "alpha",
      title: "general",
      channel: true,
      starter: true,
    }, { actor: al });
    await assertRejects(() => show(first), Error, "first channel stays");
    const [m] = await find<Message>("message", { thread: "alpha", from: "own" });
    const { thread: sub } = await rt.call<{ thread: string }>("chat.send", {
      under: m._id,
      text: "x",
    }, { actor: al });
    await rt.idle();
    await assertRejects(() => show(sub), Error, "goes wherever its conversation goes");
    // Who may write in only one of them shows it to neither.
    await assertRejects(
      () =>
        rt.call("seen.set", { on: "thread", id: "alpha", in: ["alpha", "beta"] }, { actor: al }),
      Error,
      "You can only show it",
    );
  });
});

test("a store from rc.134 opens with each chat and memory seen by its one space, and goes back", async () => {
  const store = memoryStore();
  // As the release before wrote it: its schema took one space.
  const was = await createRuntime({
    store,
    features: [
      models,
      identity,
      spaces,
      contacts,
      { ...chat, reshapes: {} },
      { ...memory, reshapes: {} },
      testWho,
      app,
    ],
  });
  await was.close();
  const { epoch } = await store.open();
  await store.transaction(epoch, async (tx) => {
    await tx.insert("thread", [{ _id: "old", in: "alpha", title: "old", at: "2026-01-01" }]);
    await tx.insert("message", [
      { _id: "o1", thread: "old", in: "alpha", from: "al", to: [], text: "x", at: "2026-01-01" },
    ]);
    await tx.insert("memory", [
      { _id: "k1", in: "alpha", text: "k", about: "everyone", by: "lead", at: "2026-01-01" },
      { _id: "k2", text: "everywhere", about: "everyone", by: "lead", at: "2026-01-01" },
    ]);
  });
  await store.close();
  await org(async ({ find, reads }) => {
    assertEquals((await find<Thread>("thread", { _id: "old" }))[0].in, ["alpha"]);
    assertEquals((await find<Message>("message", { _id: "o1" }))[0].in, "alpha");
    assertEquals((await find<Memory>("memory")).map((m) => m.in), [["alpha"], undefined]);
    assertEquals([await reads(al, "old"), await reads(be, "old")], [["x"], []]);
  }, store);
  const again = await store.open();
  await unshape(store, again.epoch, { ...chat.reshapes, ...memory.reshapes });
  assertEquals((await store.findOne("thread", { _id: "old" }))?.in, "alpha");
  assertEquals((await store.findOne("memory", { _id: "k1" }))?.in, "alpha");
});
