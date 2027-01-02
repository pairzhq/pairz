/**
 * What the plugins' tests share: an app that offers `reviews/` on each store
 * there is, its files changed into other versions of it, and everything it
 * keeps, read as the system.
 */
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Feature,
  type Runtime,
  type Store,
} from "../../runtime/mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { postgresStore } from "../../stores/sql/postgres/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { env, tempFile, temporary } from "../../testing/mod.ts";
import { type Install, type Plugin, pluginOf, type Shown } from "../../packages/plugins/mod.ts";
import { usage } from "../../features/usage/mod.ts";
import { app, features, reviews } from "./app.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
/** Opens a store; what a Postgres one keeps goes once it closes, unless it's to be opened `again`. */
export type Open = (again?: "again") => Store | Promise<Store>;

/** Each store there is to test on: one made empty, opened as often as it's asked for. */
export const stores: Record<string, () => Open> = {
  memory: () => {
    const store = memoryStore();
    return () => store;
  },
  sqlite: () => {
    const path = tempFile(".sqlite");
    return () => sqliteStore({ path });
  },
  ...(POSTGRES
    ? {
      postgres: () => {
        const given = { url: POSTGRES, schema: `p_${crypto.randomUUID().slice(0, 8)}` };
        return (again) => again ? postgresStore(given) : temporary(postgresStore(given));
      },
    }
    : {}),
};

export const ana: Actor = { kind: "person", id: "ana" };
export const bob: Actor = { kind: "person", id: "bob" };
export const cy: Actor = { kind: "person", id: "cy" };

export const start = async (store: Store | Promise<Store>, more: Feature[] = [], all = features) =>
  await createRuntime({ store: await store, features: [...all, app, ...more] });

/** An app that offers `given` besides. */
export const offering = (...given: Plugin[]): Feature =>
  defineFeature({
    name: "more-plugins",
    resources: { plugins: Object.fromEntries(given.map((one) => [one.manifest.name, one])) },
  });

/** The example's plugin, its files changed: `null` takes one away. */
export const changed = (
  files: Record<string, string | null>,
  manifest: Record<string, unknown> = {},
) => {
  const all = { ...reviews.files, ...files };
  const said = files["plugin.json"] ?? JSON.stringify({ ...reviews.manifest, ...manifest });
  return pluginOf(Object.fromEntries(
    Object.entries({ ...all, "plugin.json": said }).filter((entry): entry is [string, string] =>
      entry[1] !== null
    ),
  ));
};

export const spaceOf = async (rt: Runtime, by: Actor, name = "Launch") =>
  (await rt.call<{ space: string }>("space.create", { name }, { actor: by })).space;

export const install = (rt: Runtime, space: string, more: Record<string, unknown> = {}, by = ana) =>
  rt.call<Pick<Install, "state" | "parts"> & { install: string; start?: string; answers?: string }>(
    "plugin.install",
    { plugin: "reviews", space, ...more },
    { actor: by },
  );

export const failed = (promise: Promise<unknown>): Promise<{ code?: string; message: string }> =>
  promise.then(() => Promise.reject(new Error("It didn't fail")), (error) => error);

/** Everything of a kind there is, whoever's: read as the system. */
export type Row = Record<string, unknown> & { _id: string };
export const everything = (rt: Runtime, collection: string) =>
  rt.call<Row[]>("test.all", { collection });
export const reading = defineFeature({
  name: "reading",
  actions: {
    "test.all": {
      input: { type: "object", properties: { collection: { type: "string" } } },
      record: false,
      run: (ctx, { collection }: { collection: string }) => ctx.db.collection(collection).find({}),
    },
    "test.mine": {
      allow: () => true,
      input: { type: "object", properties: { collection: { type: "string" } } },
      record: false,
      run: (ctx, { collection }: { collection: string }) => ctx.db.collection(collection).find({}),
    },
  },
});
export const mine = (rt: Runtime, collection: string, actor: Actor) =>
  rt.call<Row[]>("test.mine", { collection }, { actor });

/** What a whole install leaves, counted. */
export const counts = async (rt: Runtime) => {
  const n = async (collection: string) => (await everything(rt, collection)).length;
  return {
    agents: await n("agent"),
    skills: await n("skill"),
    workflows: await n("workflow"),
    routines: await n("routine"),
    installs: await n("pluginInstall"),
  };
};

const PARTS = [
  "agent",
  "skill",
  "skillFile",
  "workflow",
  "routine",
  "priceRule",
  "member",
  "space",
  "pluginInstall",
];
/** Every document an install, an update or a removal writes. */
export const everyPart = (rt: Runtime) =>
  Promise.all(PARTS.map((collection) => everything(rt, collection)));

/** A store that takes `at` - 1 more writes to parts, then none (`stopped`, how many it refused); 0, it takes all. */
export const stopping = (
  open: Open,
  stop: { at: number; stopped?: number },
  parts = PARTS,
): Open =>
async (again) => {
  const store = await open(again);
  const counted = (collection: string) => {
    if (!stop.at || !parts.includes(collection) || stop.at-- > 1) return;
    stop.at = 1;
    stop.stopped = (stop.stopped ?? 0) + 1;
    throw new Error("the power went");
  };
  return {
    ...store,
    transaction: (epoch, work, options) =>
      store.transaction(epoch, (tx) =>
        work({
          ...tx,
          insert: (to, ...rest) => (counted(to), tx.insert(to, ...rest)),
          update: (to, ...rest) => (counted(to), tx.update(to, ...rest)),
          replace: (to, ...rest) => (counted(to), tx.replace(to, ...rest)),
          delete: (to, ...rest) => (counted(to), tx.delete(to, ...rest)),
        }), options),
  };
};

const [jobs] = reviews.manifest.workflows!;
const [weekly] = reviews.manifest.routines!;
export const done = {
  name: "done",
  title: "A finished review",
  on: "card.updated",
  where: { "doc.workflow": "{{workflow.jobs}}", "doc.column": "done" },
  once: "doc._id",
  price: 5,
};
const ai = { name: "ai", use: { "tags.agent": { $in: "{{agents}}" } }, price: 0 };

export const first = changed({}, { prices: [done, ai] });

const WRITER = "---\nname: Writer\ndescription: Answers a review\ntools: read_workflow\n---\n\n" +
  "Answer what @{{agent.reader}} read, on {{workflow.jobs}}.\n";
export const readers = (text: string) => reviews.files["agents/reader.md"] + text;

/** Everything a version may change, at once: and no more access, nor a new price. */
export const second = changed({
  "agents/checker.md": null,
  "agents/writer.md": WRITER,
  "agents/reader.md": readers("\nBe brief.\n").replaceAll("{{agent.checker}}", "{{agent.writer}}"),
  "skills/triage/SKILL.md": reviews.files["skills/triage/SKILL.md"] + "\nSort by date.\n",
  "skills/triage/reply.md": "Hi {{customer}}!\n",
}, {
  version: "1.1.0",
  agents: ["reader", "writer"],
  workflows: [{
    ...jobs,
    columns: ["To do", "Reading", "Asked", "In review", "Done", "Sent"],
    fields: [{ name: "Page", type: "link" }],
  }],
  routines: [{ ...weekly, text: "Say what changed, from {{workflow.jobs}}." }],
  prices: [{ ...done, price: 4 }, ai],
});

/** A version offered over another would only patch it: each is offered by itself. */
export const withdrawn = defineFeature({
  name: "withdrawn",
  resources: { plugins: { reviews: null } },
});

/** The app on a store, offering this version of the plugin. */
export const at = (open: Open, version: Plugin, last?: "last", all: Feature[] = features) =>
  start(last ? open() : open("again"), [reading, usage, withdrawn, offering(version)], all);

export const update = (rt: Runtime, space: string, more: Record<string, unknown> = {}, by = ana) =>
  rt.call<{ state: string; version: string; parts: Install["parts"] }>("plugin.update", {
    plugin: "reviews",
    space,
    ...more,
  }, { actor: by });
export const remove = (rt: Runtime, space: string, more: Record<string, unknown> = {}, by = ana) =>
  rt.call<{ state: string; kept: { part: string }[] }>("plugin.remove", {
    plugin: "reviews",
    space,
    ...more,
  }, { actor: by });
export const get = (rt: Runtime, space: string, by: Actor = ana) =>
  rt.call<Shown>("plugin.get", { plugin: "reviews", space }, { actor: by });
export const recordOf = async (rt: Runtime) =>
  (await everything(rt, "pluginInstall"))[0] as unknown as Install;
export const one = async (rt: Runtime, collection: string, id: string) =>
  (await everything(rt, collection)).find((doc) => doc._id === id);
export const textOf = async (rt: Runtime, skill: string, path = "SKILL.md") =>
  String((await one(rt, "skillFile", `${skill}:${path}`))?.text);
export const here = async (rt: Runtime, space: string) =>
  [
    ...(await rt.query<{ here: string[] }>("thread.agents", { in: space }, { actor: ana })).here,
  ].sort();
export const columnsOf = (workflow?: Row) =>
  (workflow!.columns as { id: string }[]).map(({ id }) => id);
export const card = async (rt: Runtime, workflow: string, title = "A review") =>
  (await rt.call<{ card: string }>("card.create", { workflow, title }, { actor: ana })).card;
