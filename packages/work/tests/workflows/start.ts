/**
 * What workflows' tests run on: the memory store and, given
 * `PAIRZ_TEST_POSTGRES_URL`, PostgreSQL (each test its own temporary
 * schema); a runtime with chat, spaces and workflows, two of the app's agents
 * in every new space (North, South) and one that isn't (West), on a
 * scripted model: "tool <name> <json>" calls that tool with that input,
 * then it says "done" and keeps what the tool answered. People join a space
 * the way they do: invited by email, then accepting.
 */
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Feature,
  type Runtime,
  type Store,
} from "pairz";
import { memoryStore } from "pairz/stores/memory";
import { postgresStore } from "pairz/stores/postgres";
import { models } from "pairz/features/models";
import type { LlmAdapter, LlmMessage } from "pairz/features/models";
import { chat } from "pairz/features/chat";
import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
import { env, temporary } from "pairz/testing";
import { workflows } from "../../mod.ts";
import {
  type Card,
  type Links,
  shownIn,
  type Workflow,
} from "../../features/workflows/contract.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");

export const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  ...(POSTGRES
    ? {
      postgres: () =>
        temporary(postgresStore({ url: POSTGRES, schema: `b_${crypto.randomUUID().slice(0, 8)}` })),
    }
    : {}),
};

export const ana: Actor = { kind: "person", id: "ana" };
export const bob: Actor = { kind: "person", id: "bob" };
export const cy: Actor = { kind: "person", id: "cy" };

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

/** What the tools answered, in order. */
export const outputs: string[] = [];

/** What each call to the model was sent, in order. */
export const prompts: LlmMessage[][] = [];

/** "tool <name> <json>" calls that tool; then it says "done". */
const script: LlmAdapter = {
  async *generate({ messages }) {
    prompts.push(messages);
    const last = messages.at(-1)!;
    if (last.role === "tool") {
      outputs.push(text(last));
      yield { type: "text", text: "done" };
      return;
    }
    const said = text(messages.filter((m) => !text(m).startsWith("<context")).at(-1)!);
    const asked = /tool (\w+)(?: (\{[\s\S]*\}))?\s*$/.exec(said);
    if (asked) {
      yield {
        type: "tool_call",
        call: { id: crypto.randomUUID(), name: asked[1], input: JSON.parse(asked[2] ?? "{}") },
      };
    } else yield { type: "text", text: `heard: ${said.slice(-40)}` };
  },
};

/** Reads workflows and cards as an actor, under the rules: what they'd see. */
const peek = defineAction({
  input: { type: "object", properties: { in: { type: "string" } } },
  allow: () => true,
  run: async (ctx, input) => ({
    workflows: await ctx.db.collection<Workflow>("workflow").find(input.in ? { in: input.in } : {}),
    cards: await ctx.db.collection<Card>("card").find(input.in ? { in: input.in } : {}),
  }),
});

/** Puts documents in the store as they are, and reads what's on the record: as the system. */
const put = defineAction({
  input: { type: "object" },
  run: async (ctx, { collection, docs }: { collection: string; docs: { _id: string }[] }) => {
    for (const doc of docs) await ctx.db.collection(collection).insertOne(doc);
  },
});

/** Everything of a collection its caller sees. */
const read = defineAction({
  input: { type: "object" },
  allow: () => true,
  run: (ctx, { collection }: { collection: string }) => ctx.db.collection(collection).find({}),
});

/** The runtime, with `more` features of a test's own after the app's. */
export async function start(
  make: () => Store | Promise<Store>,
  more: Feature[] = [],
): Promise<Runtime> {
  outputs.length = 0;
  prompts.length = 0;
  const agent = (name: string, isDefault: boolean) => ({
    name,
    icon: "🤖",
    instructions: `I am ${name}.`,
    model: "s/one",
    default: isDefault,
  });
  return await createRuntime({
    store: await make(),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      workflows,
      defineFeature({
        name: "app",
        actions: { "test.peek": peek, "test.put": put, "test.read": read },
        resources: {
          shared: { thread: {}, message: { drew: true } },
          provider: { s: { adapter: "s" } },
          agents: {
            north: agent("North", true),
            south: agent("South", true),
            west: agent("West", false),
          },
        },
        adapters: { llm: { s: script } },
      }),
      ...more,
    ],
  });
}

/** Has the conversation's agent call `name` with `input`; what it answered. */
export async function ask(
  rt: Runtime,
  at: { in?: string; thread?: string },
  name: string,
  input = {},
) {
  const sent = await rt.call<{ thread: string }>(
    "chat.send",
    { ...at, text: `tool ${name} ${JSON.stringify(input)}` },
    { actor: ana },
  );
  await rt.idle();
  at.thread = sent.thread;
  delete at.in;
  const said = outputs.splice(0);
  if (said.length !== 1) throw new Error(`${said.length} answers from ${name}, not one`);
  return said[0];
}

/** What `actor` sees of workflows and cards (in `space`, or everywhere). */
export const peekAs = (rt: Runtime, actor: Actor, space?: string) =>
  rt.call<{ workflows: Workflow[]; cards: Card[] }>("test.peek", space ? { in: space } : {}, {
    actor,
  });

/** Lets `who` into `space` as people join: their email, an invitation from `by`, accepted. */
export async function join(rt: Runtime, space: string, who: Actor, role: string, by: Actor) {
  const email = `${who.id}@example.com`;
  await rt.call("person.set", {
    person: who.id,
    email,
    name: who.id[0].toUpperCase() + who.id.slice(1),
  });
  const { invitation } = await rt.call<{ invitation: string }>("invitation.send", {
    space,
    email,
    role,
  }, { actor: by });
  await rt.call("invitation.accept", { invitation }, { actor: who });
}

/** The error a call fails with: its code and message. */
export async function failure(
  promise: Promise<unknown>,
): Promise<{ code?: string; message: string }> {
  try {
    await promise;
  } catch (error) {
    return { code: (error as { code?: string }).code, message: (error as Error).message };
  }
  throw new Error("It didn't fail");
}

/** A column's cards as its workflow shows them, top to bottom. */
export async function inColumn(rt: Runtime, space: string, column: string): Promise<Card[]> {
  const { workflows, cards } = await peekAs(rt, ana, space);
  const at = workflows.flatMap((b) => b.columns).find((c) => c.id === column);
  return at ? shownIn(at, cards.filter((c) => c.column === column)) : [];
}

/** A workflow whose finished column has `done` cards, made one after the other: "Done 1" first. */
export async function finished(rt: Runtime, done: number) {
  const { space } = await rt.call<{ space: string }>("space.create", { name: "Launch" }, {
    actor: ana,
  });
  const { workflow } = await rt.call<{ workflow: string }>(
    "workflow.create",
    { in: space, name: "Plan" },
    { actor: ana },
  );
  const add = async (title: string, column: string) =>
    (await rt.call<{ card: string }>("card.create", { workflow, title, column }, { actor: ana }))
      .card;
  const ids: string[] = [];
  for (let i = 1; i <= done; i++) {
    ids.push(await add(`Done ${i}`, "done"));
    // Each at its own moment, as people's are.
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  await add("Under way", "doing");
  return { space, workflow, ids, add };
}

export const person = (id: string): Actor => ({ kind: "person", id });

/** Who's who in `org`: each one's spaces and role there, and their role in the org. */
export const PEOPLE: Record<string, [org: string, spaces: Record<string, string>]> = {
  ana: ["owner", {}],
  al: ["member", { alpha: "manager" }],
  bob: ["member", { alpha: "editor" }],
  vic: ["member", { alpha: "viewer" }],
  bea: ["member", { beta: "editor" }],
  dee: ["member", { alpha: "editor", beta: "editor" }],
  rita: ["member", { mgmt: "manager" }],
  gus: ["guest", { alpha: "editor" }],
  nia: ["member", {}],
};

/** The org, its spaces and people, straight in the store; and `made`, what each test starts from. */
export async function org(
  make: Parameters<typeof start>[0],
  seen = ["alpha", "beta", "mgmt"],
  more: Feature[] = [],
) {
  const rt = await start(make, more);
  const put = (collection: string, docs: Record<string, unknown>[]) =>
    rt.call("test.put", { collection, docs });
  await put("space", [
    ...["alpha", "beta", "mgmt"].map((id) => ({ _id: id, name: id, kind: "shared" })),
  ]);
  const member = (space: string, who: string, role: string) => ({
    _id: `${space}|${who}`,
    space,
    member: who,
    role,
  });
  await put("member", [
    ...Object.entries(PEOPLE).flatMap(([id, [role, spaces]]) => [
      member("*", `person:${id}`, role),
      ...Object.entries(spaces).map(([space, r]) => member(space, `person:${id}`, r)),
    ]),
    ...["alpha", "beta", "mgmt"].map((space) => member(space, "agent:north", "editor")),
  ]);
  const as = (actor: Actor | string) => ({
    actor: typeof actor === "string" ? person(actor) : actor,
  });
  const call = <R = Record<string, unknown>>(who: Actor | string, action: string, input: unknown) =>
    rt.call<R>(action, input as never, as(who));
  const { workflow } = await call<{ workflow: string }>("ana", "workflow.create", {
    in: "alpha",
    name: "Delivery",
    fields: [
      { name: "Epic", type: "card", required: true },
      { name: "Needs", type: "card", many: true },
    ],
  });
  await call("ana", "seen.set", { on: "workflow", id: workflow, in: seen });
  const card = async (who: Actor | string, title: string, more: Record<string, unknown> = {}) =>
    (await call<{ card: string }>(who, "card.create", { workflow, title, ...more })).card;
  const all = <T = Card>(who: Actor | string, collection = "card") =>
    call<T[]>(who, "test.read", { collection });
  const read = async (who: Actor | string, id: string) =>
    (await all(who)).find((c) => c._id === id);
  const titles = async (who: Actor | string) =>
    (await all(who)).map((c) => c.title).sort().join(" ");
  const links = (who: Actor | string, id: string) =>
    rt.query<Links>("card.links", { card: id }, as(who));
  return { rt, call, all, workflow, card, read, titles, links, as };
}
