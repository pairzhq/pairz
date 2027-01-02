/**
 * An org with everything in it, for what attacks it (the tests beside this): three spaces, a
 * Personal one each, people of every role, a guest, contacts with chats, keys and an agent; and, of
 * each kind of thing, one seen by each list there is (`LISTS`). Every word a thing says holds its
 * list's mark (`mark("hr")`), so whatever reaches someone says by itself whether it might
 * (`marksIn`, `may`).
 */
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Doc,
  type Feature,
  type Features,
  type Runtime,
  type Store,
} from "../../runtime/mod.ts";
import { accounts } from "../../features/accounts/mod.ts";
import { api } from "../../features/api/mod.ts";
import { chat } from "../../features/chat/mod.ts";
import { computers } from "../../features/computers/mod.ts";
import { contacts } from "../../features/contacts/mod.ts";
import { history } from "../../features/history/mod.ts";
import { identity } from "../../features/identity/mod.ts";
import { mcp } from "../../features/mcp/mod.ts";
import { mcpClient } from "../../features/mcpClient/mod.ts";
import { memory } from "../../features/memory/mod.ts";
import { type LlmAdapter, type LlmMessage, models } from "../../features/models/mod.ts";
import { push } from "../../features/push/mod.ts";
import { routines } from "../../features/routines/mod.ts";
import { skills } from "../../features/skills/mod.ts";
import { spaces } from "../../features/spaces/mod.ts";
import { usage } from "../../features/usage/mod.ts";
import { webTools } from "../../features/webTools/mod.ts";
import { plugins } from "../../packages/plugins/mod.ts";
import { team } from "../../packages/team/mod.ts";
import { columnActions, documents, workflows } from "../../packages/work/mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { testWho } from "../../testing/mod.ts";

/** Each list a thing may have, by the name its mark says. */
export const LISTS: Record<string, string[]> = {
  alpha: ["alpha"],
  beta: ["beta"],
  hr: ["hr"],
  both: ["alpha", "beta"],
  org: ["*"],
  nohr: ["*", "-", "-hr"],
  noalpha: ["*", "-", "-alpha"],
  open: ["*", "*guests"],
  orgalpha: ["*", "alpha"],
  als: ["personal:al"],
  has: ["personal:ha"],
};
export const mark = (list: string) => `zq${list}qz`;
/** The lists whose marks are anywhere in a value, as it would be sent. */
export function marksIn(value: unknown): string[] {
  const seen = new WeakSet<object>();
  const text = typeof value === "string" ? value : JSON.stringify(value, (_key, v) => {
    if (typeof v === "function") return undefined;
    if (v instanceof Error) return Object.assign({ said: v.message }, v);
    if (v instanceof Map) return [...v];
    if (v instanceof Set) return [...v];
    if (v && typeof v === "object") {
      if (seen.has(v)) return undefined;
      seen.add(v);
    }
    return v;
  }) ?? "";
  return [...new Set([...text.matchAll(/zq([a-z0-9]+)qz/gi)].map((m) => m[1].toLowerCase()))]
    .sort();
}

// ---- Who there is ----

type Role = "viewer" | "editor" | "manager";
export type Who = { org?: string; in: Record<string, Role> };
export const PEOPLE: Record<string, Who> = {
  own: { org: "owner", in: {} },
  adm: { org: "admin", in: { beta: "viewer" } },
  fin: { org: "finance", in: {} },
  al: { org: "member", in: { alpha: "manager" } },
  bo: { org: "member", in: { alpha: "editor" } },
  vi: { org: "member", in: { alpha: "viewer" } },
  be: { org: "member", in: { beta: "manager" } },
  ha: { org: "member", in: { hr: "manager" } },
  two: { org: "member", in: { alpha: "manager", beta: "manager" } },
  nia: { org: "member", in: {} },
  gus: { org: "guest", in: { alpha: "editor" } },
  gone: { org: "guest", in: {} },
  rae: { in: { beta: "viewer" } },
  out: { in: {} },
};
export const person = (id: string): Actor => ({ kind: "person", id });
/** A key of someone's, in Alpha. */
export const keyOf = (id: string, key: string): Actor => ({ kind: "person", id, key });
export const contact = (id: string): Actor => ({ kind: "contact", id });
export const PUBLIC: Actor = { kind: "public", id: "anyone" };
/** North, at work for someone, where it says. */
export const north = (id: string, at: string, thread?: string): Actor => ({
  kind: "agent",
  id: "north",
  for: person(id),
  in: at,
  ...(thread ? { thread } : {}),
});

export const spacesOf = (who: Who) => Object.keys(who.in);
/** Whether someone reads what has a list: as the design says it, not as the rules do. */
export function mayRead(id: string, list: string[]): boolean {
  const who = PEOPLE[id];
  if (who.org === "owner" || who.org === "admin") return true;
  if (list.includes(`personal:${id}`) || spacesOf(who).some((s) => list.includes(s))) return true;
  if (!list.includes("*") || (who.org === "guest" && !list.includes("*guests"))) return false;
  const theirs = spacesOf(who);
  if (!who.org && !theirs.length) return false;
  return !theirs.length || theirs.some((s) => !list.includes(`-${s}`));
}
/** Whether whoever reads what has the list `at` reads what has `list` too. */
export const alsoReads = (at: string[], list: string[]): boolean =>
  Object.keys(PEOPLE).every((id) => !mayRead(id, at) || mayRead(id, list));
/** Whether someone reads what a mark says: a list's, or a space's own name (`spaceof…`). */
export const may = (id: string, name: string): boolean =>
  name.startsWith("spaceof")
    ? mayRead(id, [name.slice("spaceof".length)])
    : mayRead(id, LISTS[name]);

// ---- What's there ----

const AT = "2026-06-01T00:00:00.000Z";
/** Where what's part of a thing is: what its list says, when that's one thing; else the thing. */
export const placed = (on: string, id: string, list: string[]) =>
  list.length === 1 ? list[0] : list.join() === "*,*guests" ? "*guests" : `${on}:${id}`;

/** One of each kind of thing, of a list: its collection, and the document. */
export function thingsOf(name: string, now: string): [string, Doc][] {
  const list = LISTS[name];
  const says = mark(name);
  const id = (kind: string) => `${kind}-${name}`;
  const thread = placed("thread", id("t"), list);
  const own = list.filter((s) => s === "*" || !/^[*-]/.test(s));
  const column = { id: "todo", name: `${says} column`, stage: "todo" };
  return [
    ["thread", {
      _id: id("t"),
      title: `${says} chat`,
      channel: true,
      in: list,
      at: now,
      opened: now,
      latest: now,
      messages: 3,
    }],
    ["message", {
      _id: id("m"),
      thread: id("t"),
      in: thread,
      from: "own",
      to: [],
      text: `${says} message about apples`,
      files: [{ id: id("f"), name: `${says}.txt`, type: "text/plain", size: 3 }],
      at: now,
    }],
    ["message", {
      _id: id("step"),
      thread: id("t"),
      in: thread,
      from: "north",
      to: [],
      private: true,
      toolCalls: [{ id: id("call"), name: "clock", input: { q: says }, output: `${says} step` }],
      at: now,
    }],
    ["thread", {
      _id: `${id("m")}:sub`,
      title: `${says} subthread`,
      parent: { thread: id("t"), message: id("m") },
      fork: true,
      in: [thread],
      at: now,
    }],
    ["message", {
      _id: id("sm"),
      thread: `${id("m")}:sub`,
      in: thread,
      from: "own",
      to: [],
      text: `${says} said below`,
      at: now,
    }],
    ["file", {
      _id: id("f"),
      name: `${says}.txt`,
      type: "text/plain",
      size: 3,
      data: btoa(says),
      transcript: says,
      thread: id("t"),
      in: thread,
      at: now,
    }],
    ["memory", {
      _id: id("mem"),
      text: `${says} likes apples`,
      about: "person:own",
      core: true,
      in: list,
      by: "north",
      at: now,
    }],
    ["document", {
      _id: id("d"),
      in: list,
      title: `${says} doc about apples`,
      text: `${says} body`,
      version: 1,
      size: 10,
      createdBy: "own",
      createdAt: now,
      savedBy: "own",
      savedAt: now,
    }],
    ["documentVersion", {
      _id: `${id("d")}:1`,
      document: id("d"),
      in: placed("document", id("d"), list),
      version: 1,
      title: `${says} doc`,
      text: `${says} before`,
      by: "own",
      at: now,
      kind: "create",
      added: 1,
      removed: 0,
    }],
    ["workflow", {
      _id: id("w"),
      in: list,
      name: `${says} workflow`,
      description: says,
      columns: [column, { id: "done", name: `${says} done`, stage: "done" }],
      fields: [{ id: "epic", name: `${says} epic`, type: "card", many: true }],
      at: now,
      by: "own",
    }],
    ["card", {
      _id: id("c"),
      in: list,
      own,
      workflow: id("w"),
      column: "todo",
      order: 1,
      title: `${says} card about apples`,
      description: says,
      assignee: "person:own",
      at: now,
      by: "own",
    }],
    ["routine", {
      _id: id("r"),
      in: list,
      name: `${says} routine`,
      text: says,
      agent: "north",
      schedule: { kind: "event", on: ["card.updated"], where: { "doc.title": says } },
      post: "new",
      by: "own",
      at: now,
      runs: 1,
    }],
    ["routineRun", {
      _id: `${id("r")}@1`,
      routine: id("r"),
      in: list.includes("-") ? "beta" : list.find((s) => !/^[*-]/.test(s)) ?? list[0],
      at: now,
      outcome: "done",
      output: says,
      error: says,
      thread: id("t"),
    }],
    ["skill", {
      _id: id("s"),
      in: list,
      name: id("s"),
      description: `${says} apples`,
      size: 3,
      files: [{ path: "SKILL.md", size: 3 }, { path: `${says}.md`, size: 3 }],
      by: "own",
      at: now,
    }],
    ...["SKILL.md", `${says}.md`].map((path): [string, Doc] => ["skillFile", {
      _id: `${id("s")}:${path}`,
      skill: id("s"),
      in: placed("skill", id("s"), list),
      path,
      text: `${says} how to`,
    }]),
    ["mcpServer", {
      _id: id("mcp"),
      in: list,
      name: `${says} server`,
      url: `https://${says}.example.com/mcp`,
      status: "approved",
      tools: [`${says}_tool`],
      by: "own",
      approved: { by: "own", at: now },
    }],
    ["agent", {
      _id: id("a"),
      name: `${says} agent`,
      description: says,
      instructions: `${says} instructions`,
      in: list,
      by: "own",
      at: now,
    }],
    ...(name === "als" || name === "has" ? [] : [["envVar", {
      _id: id("env"),
      in: list,
      name: `${says.toUpperCase()}_VAR`,
      value: `${says} value`,
      secret: false,
      computers: true,
      by: "own",
      at: now,
    }] as [string, Doc]]),
  ];
}

/** Cards that point at each other, one of Alpha's at one of each list's; and back. */
const links = (now: string): [string, Doc][] =>
  Object.keys(LISTS).flatMap((name): [string, Doc][] =>
    name === "alpha" ? [] : [["cardLink", {
      _id: `l-${name}`,
      workflow: "w-alpha",
      from: "c-alpha",
      field: "epic",
      to: `c-${name}`,
      n: 0,
      at: now,
    }], ["cardLink", {
      _id: `b-${name}`,
      workflow: `w-${name}`,
      from: `c-${name}`,
      field: "epic",
      to: "c-open",
      n: 0,
      at: now,
    }]]
  );

const member = (space: string, who: string, role: string, more = {}): [string, Doc] => [
  "member",
  { _id: `${space}|${who}`, space, member: who, role, ...more },
];

export function everything(now = AT): [string, Doc][] {
  return [
    ...["alpha", "beta", "hr"].map((id): [string, Doc] => [
      "space",
      { _id: id, name: `${mark(`spaceof${id}`)} space`, kind: "shared" },
    ]),
    ...Object.entries(PEOPLE).flatMap(([id, who]): [string, Doc][] => [
      ["person", { _id: id, name: `Person ${id}`, email: `${id}@example.com`, at: now }],
      ["space", { _id: `personal:${id}`, name: "Personal", kind: "personal", owner: id }],
      member(`personal:${id}`, `person:${id}`, "manager"),
      ...(who.org ? [member("*", `person:${id}`, who.org)] : []),
      ...Object.entries(who.in).map(([space, role]) => member(space, `person:${id}`, role)),
    ]),
    ["agent", { _id: "north", name: "North", in: ["*", "*guests"], at: now }],
    member("alpha", "key:view", "viewer"),
    member("alpha", "key:edit", "editor"),
    ...Object.keys(LISTS).flatMap((name) => thingsOf(name, now)),
    ...links(now),
    // One contact, in a chat of Alpha's; another, in one of Alpha's and one of Beta's.
    ...[["c1", "alpha"], ["c2", "alpha"], ["c2", "beta"]].flatMap(
      ([who, space]): [string, Doc][] => {
        const id = `chat-${who}-${space}`;
        return [
          ["contact", { _id: who, in: space, via: "web", name: `Contact ${who}`, at: now }],
          ["thread", { _id: id, title: "With a contact", in: [space], at: now, latest: now }],
          member(`thread:${id}`, `contact:${who}`, "editor", { on: "thread" }),
          ["message", {
            _id: `m-${id}`,
            thread: id,
            in: space,
            from: `contact:${who}`,
            to: ["north"],
            text: "Hello",
            at: now,
          }],
          ["message", {
            _id: `p-${id}`,
            thread: id,
            in: space,
            from: "north",
            to: [],
            private: true,
            toolCalls: [{ id: "x", name: "clock", input: {}, output: mark(space) }],
            at: now,
          }],
        ];
      },
    ).filter(([on, doc], i, all) =>
      on !== "contact" || all.findIndex(([c, d]) => c === on && d._id === doc._id) === i
    ),
  ];
}

// ---- The app ----

/** What each call to the model was sent, in order; and what it answers: the tool calls asked for. */
export const prompts: { messages: LlmMessage[]; tools?: unknown }[] = [];
const said = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";
const script: LlmAdapter = {
  async *generate(request) {
    prompts.push({ messages: request.messages, tools: request.tools });
    const last = request.messages.at(-1)!;
    const asked = /tool (\w+) (\{[\s\S]*\})\s*$/.exec(
      said(request.messages.filter((m) => m.role === "user" && !said(m).startsWith("<")).at(-1)!),
    );
    if (asked && last.role !== "tool") {
      yield {
        type: "tool_call",
        call: { id: crypto.randomUUID(), name: asked[1], input: JSON.parse(asked[2]) },
      };
    } else yield { type: "text", text: "done" };
  },
};

const attacks = defineFeature({
  name: "attacks",
  actions: {
    /** Puts documents there, as they are. */
    "x.put": defineAction({
      input: { type: "object" },
      run: async (ctx, { docs }: { docs: [string, Doc][] }) => {
        for (const on of new Set(docs.map(([on]) => on))) {
          const all = ctx.as().db.collection(on);
          for (const [, { _id, ...doc }] of docs.filter(([c]) => c === on)) {
            await all.replaceOne({ _id }, doc, { upsert: true });
          }
        }
      },
    }),
    /** All there is, as the system reads it. */
    "x.all": defineAction({
      input: { type: "object" },
      record: false,
      run: async (ctx, { on }: { on: string[] }) =>
        Object.fromEntries(
          await Promise.all(
            on.map(async (one) => [one, await ctx.as().db.collection(one).find({})]),
          ),
        ),
    }),
    /** What its caller's own code reads of a collection. */
    "x.find": defineAction({
      input: { type: "object" },
      allow: () => true,
      record: false,
      run: async (ctx, { on, filter }: { on: string; filter?: Record<string, unknown> }) =>
        await ctx.db.collection(on).find(filter ?? {}),
    }),
    /** One of the app's tools, run as its caller. */
    "x.tool": defineAction({
      input: { type: "object" },
      allow: () => true,
      run: async (ctx, { name, input }: { name: string; input: unknown }) => {
        // deno-lint-ignore no-explicit-any
        const found = (ctx.resources.tools as any)[name];
        const more = { agent: ctx.actor!.id, thread: ctx.actor!.thread, trigger: "x", callId: "x" };
        return await found.run(input, Object.assign(Object.create(ctx), more)) ?? null;
      },
    }),
  },
  resources: {
    provider: { script: { adapter: "script" } },
    model: { main: "script/main", cheap: "script/cheap" },
    memory: { embedder: "hash/words" },
    history: { summarizer: "cheap" },
    agents: {
      north: {
        default: true,
        name: "North",
        instructions: "Help.",
        model: "main",
        tools: [
          ...["list_conversations", "read_conversation", "rename_conversation", "send_message"],
          ...["recall", "remember", "forget", "read_skill", "list_routines", "schedule_routine"],
          ...["list_documents", "read_document", "write_document", "edit_document"],
          ...["list_workflows", "read_workflow", "update_workflow", "create_card", "update_card"],
          ...["list_agents", "change_agent"],
        ],
      },
    },
    routineEvents: { "card.updated": { title: "A card changes" } },
  },
  adapters: { llm: { script } },
});

export const features: Features = [
  models,
  chat,
  spaces,
  identity,
  contacts,
  skills,
  accounts,
  webTools,
  mcpClient,
  routines,
  memory,
  history,
  computers,
  usage,
  push,
  api,
  mcp,
  team,
  workflows,
  documents,
  columnActions,
  plugins,
  testWho,
  attacks,
];

export async function open(store: Store = memoryStore(), more: Feature[] = []): Promise<Runtime> {
  const runtime = await createRuntime({ store, features: [...features, ...more], warn: false });
  await runtime.call("x.put", { docs: everything() });
  return runtime;
}
