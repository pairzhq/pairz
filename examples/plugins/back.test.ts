/**
 * A store rc.134 left (rc134-all.json: everything that release kept, run with this same app), opened
 * with this one and then gone back from (`goBack`): each document is what it was. And what people
 * made meanwhile goes to one place each, where nobody sees it who didn't, with all that's part of it.
 */
import { assert, assertEquals } from "@std/assert";
import {
  createRuntime,
  defineFeature,
  type Doc,
  type Runtime,
  type Store,
} from "../../runtime/mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { computers } from "../../features/computers/mod.ts";
import { memory } from "../../features/memory/mod.ts";
import { goBack } from "../../features/spaces/contract.ts";
import { documents } from "../../packages/work/mod.ts";
import { postgresPool, postgresStore } from "../../stores/sql/postgres/mod.ts";
import { tempFile, test } from "../../testing/mod.ts";
import { app, features } from "./app.ts";
import { ana, changed, offering, type Open, reading, stores } from "./harness.ts";

const KEPT: Record<string, Doc[]> = JSON.parse(
  await Deno.readTextFile(new URL("./rc134-all.json", import.meta.url)),
);
const all = [
  ...features,
  app,
  memory,
  computers,
  documents,
  reading,
  offering(changed({}, { where: ["org", "space"] })),
  defineFeature({
    name: "more",
    resources: {
      routineEvents: { "card.updated": { title: "A card changes" } },
      computers: { key: "a-long-secret-for-env-0123456789abcdef" },
    },
  }),
];

const open = async (make: Open) =>
  await createRuntime({ store: await make("again"), features: all });

/** What rc.134 left, in a store that was opened before. */
async function kept(make: Open): Promise<void> {
  const before = all.map((feature) => ({ ...feature, reshapes: {}, upgrades: [] }));
  await (await createRuntime({ store: await make("again"), features: before })).close();
  const store = await make("again");
  const { epoch } = await store.open();
  await store.transaction(epoch, async (tx) => {
    for (const [collection, docs] of Object.entries(KEPT)) {
      await tx.delete(collection, {}, { many: true });
      await tx.insert(collection, structuredClone(docs));
    }
  });
  await store.close();
}

/** Every document that release kept, as `make`'s store has it now. */
async function now(make: Open): Promise<Record<string, Doc[]>> {
  const store = await make("again");
  await store.open();
  try {
    return Object.fromEntries(
      await Promise.all(
        [...Object.keys(KEPT), "workflow", "org"].map(async (collection) => [
          collection,
          await store.find(collection, {}, { sort: { _id: 1 } }),
        ]),
      ),
    );
  } finally {
    await store.close();
  }
}

async function back(make: Open) {
  const store = await make("again");
  try {
    return await goBack(store, all);
  } finally {
    await store.close();
  }
}

/** What people make with this release, seen by several spaces, by all, and by all but some. */
async function since(rt: Runtime): Promise<Record<string, string>> {
  const call = <T>(action: string, input: unknown) => rt.call<T>(action, input, { actor: ana });
  const see = (on: string, id: string, list: string[]) => call("seen.set", { on, id, in: list });
  const channel = async (title: string, list: string[]) => {
    const { thread } = await call<{ thread: string }>("chat.open", {
      in: "launch",
      channel: true,
      title,
    });
    await call("chat.send", { thread, text: "Hello" });
    await rt.idle();
    await see("thread", thread, list);
    await call("chat.send", { thread, text: "Hello again" });
    return thread;
  };
  const ids: Record<string, string> = {};
  ids.two = await channel("two", ["launch", "shop"]);
  ids.butHr = await channel("but hr", ["*", "-", "-hr"]);
  ids.everyone = await channel("everyone", ["*"]);
  ids.guests = await channel("guests too", ["*", "*guests"]);
  // Where the only space that saw it has guests, it's its owner's.
  ids.shop = await channel("shop's", ["*", "-", "-hr", "-launch"]);
  const { document } = await call<{ document: string }>("document.create", {
    in: "launch",
    title: "Pay",
    text: "Much.\n",
  });
  await see("document", ids.pay = document, ["*", "-", "-hr"]);
  // Guests read rc.134's skills of the whole org.
  const { skill } = await call<{ skill: string }>("skill.create", {
    in: "*",
    name: "secret",
    description: "Not for guests",
    instructions: "Shh.",
  });
  ids.skill = skill;
  await rt.idle();
  return ids;
}

const pglite = () => {
  const url = `file://${tempFile()}`;
  return async () => await postgresStore({ pool: await postgresPool({ url }) });
};

for (const [name, make] of Object.entries({ ...stores, pglite })) {
  test(`${name}: there and back, every document is what rc.134 kept`, async () => {
    const at = make();
    await kept(at);
    // One this release never opened has nothing to undo.
    assertEquals(await back(at), { documents: {}, seats: 0, narrowed: [] });
    await (await open(at)).close();
    const moved = await now(at);
    assertEquals([moved.board, moved.workflow.length], [[], KEPT.board.length]);
    const went = await back(at);
    assertEquals([went.narrowed, went.documents["card.workflow"]], [[], KEPT.card.length]);
    const { pluginInstall, "sys.timers": _, ...rest } = await now(at);
    const { pluginInstall: installs, "sys.timers": __, ...was } = KEPT;
    assertEquals(rest, { ...was, workflow: [], org: [] });
    // HR's own install says by itself what it had of the org's.
    const plain = ({ _id, space, scope, team }: Doc) => ({ _id, space, scope, team });
    assertEquals(
      pluginInstall.map(plain),
      installs.map((doc) => plain(doc.scope === "org" ? { ...doc, team: [] } : doc)),
    );
    // Again, nothing's left to do; and here again, all of it moves again.
    assertEquals(await back(at), { documents: {}, seats: 0, narrowed: [] });
    await (await open(at)).close();
    const { pluginInstall: ___, ...again } = await now(at);
    const { pluginInstall: ____, ...first } = moved;
    assertEquals(again, first);
  });

  test(`${name}: what several spaces see goes back to one, where nobody new sees it`, async () => {
    const at = make();
    await kept(at);
    const rt = await open(at);
    const ids = await since(rt).finally(() => rt.close());
    const { narrowed } = await back(at);
    assertEquals(
      Object.fromEntries(narrowed.map(({ _id, now }) => [
        Object.keys(ids).find((key) => ids[key] === _id) ?? _id,
        now,
      ])),
      {
        two: "launch",
        butHr: "launch",
        guests: "*",
        shop: "personal:ana",
        pay: "launch",
        // By name, HR is the first nobody's a guest in.
        skill: "hr",
      },
    );
    const store = await now(at);
    const place = (collection: string, by: string, id: string) => [
      ...new Set(
        store[collection].filter((doc) => doc[by] === id).map((doc) => doc.in),
      ),
    ];
    for (
      const [key, where] of Object.entries({
        two: "launch",
        butHr: "launch",
        everyone: "*",
        guests: "*",
        shop: "personal:ana",
      })
    ) {
      assertEquals(place("thread", "_id", ids[key]), [where], key);
      assertEquals(place("message", "thread", ids[key]), [where], `${key}'s messages`);
    }
    assertEquals(place("documentVersion", "document", ids.pay), ["launch"]);
    assertEquals(place("skillFile", "skill", ids.skill), ["hr"]);
    for (const [collection, docs] of Object.entries(store)) {
      for (const { in: at } of docs) {
        assert(
          !Array.isArray(at) && !/^(thread|document|skill):|^\*./.test(String(at)),
          collection,
        );
      }
    }
    // And this release opens it again.
    const again: Runtime = await open(at);
    assertEquals(
      (await again.call<Doc[]>("test.all", { collection: "thread" }))
        .find(({ _id }) => _id === ids.butHr)?.in,
      ["launch"],
    );
    await again.close();
  });
}

test("going back stopped anywhere, and called again, does the same", async () => {
  const at = stores.memory();
  await kept(at);
  const rt = await open(at);
  await since(rt).finally(() => rt.close());
  const collections = [...Object.keys(KEPT), "workflow", "org", "sys.upgrades"];
  const copied = async (from: Store) =>
    Object.fromEntries(
      await Promise.all(
        collections.map(async (name) => [name, await from.find(name, {}, { sort: { _id: 1 } })]),
      ),
    );
  const moved = await copied(await at());
  /** Goes back, stopping before its `stop`th commit: what it left, and how many it made. */
  const went = async (stop = Infinity) => {
    const store = memoryStore();
    const { epoch } = await store.open();
    await store.transaction(epoch, async (tx) => {
      for (const [name, docs] of Object.entries(moved)) {
        await tx.insert(name, structuredClone(docs) as Doc[]);
      }
    });
    let commits = 0;
    const stopping: Store = {
      ...store,
      transaction: (...given) => {
        if (++commits > stop) throw new Error("the power went");
        return store.transaction(...given);
      },
    };
    await goBack(stopping, all).catch(() => {});
    if (commits > stop) await goBack(store, all);
    const { "sys.upgrades": _, ...docs } = await copied(store);
    return { docs, commits };
  };
  const whole = await went();
  assert(whole.commits > 20, `${whole.commits}`);
  for (let stop = 0; stop < whole.commits; stop++) {
    assertEquals((await went(stop)).docs, whole.docs, `stopped after ${stop}`);
  }
});
