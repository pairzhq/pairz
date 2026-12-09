/**
 * `pairz/workers` on Deno, Node and Bun, with Durable Objects emulated
 * (stores/tests/durable.ts; workerd itself runs in examples/workers'
 * smoke): the Worker sends each request to its unit's object by the same
 * `UnitOf` a pool takes, with the base it came under and the client's
 * address; each object runs its unit's runtime on its own storage, keeps
 * which unit it is and its secret, starts again from them (an alarm alone
 * will do), and keeps its timers, and pending work, on its alarm.
 */
import { assert, assertEquals, assertNotEquals } from "@std/assert";
import {
  atPath,
  byHost,
  clientAddress,
  defineFeature,
  type Feature,
  type Store,
  vouch,
} from "../../../runtime/mod.ts";
import { durableStore } from "../../../stores/sql/sqlite/durable.ts";
import { durableStorage, type EmulatedStorage } from "../../../stores/tests/durable.ts";
import { webPage } from "../../web/server.ts";
import { alarmClock, unitObject, unitWorker } from "../mod.ts";
import { tempDir, test } from "../../../testing/mod.ts";

type Env = { UNITS: unknown; ORIGIN: string };

/** A unit's app: notes, the secret it was given, and what a request looks like once inside. */
const app = (secret: string): Feature =>
  defineFeature({
    name: "app",
    collections: { note: { schema: { type: "object", properties: { text: { type: "string" } } } } },
    routes: {
      "/notes": async (request, { runtime }) => {
        if (request.method === "POST") {
          await runtime.call("note.add", await request.json());
        }
        return Response.json(await runtime.call("note.list", {}));
      },
      "/inside": (request, { base, actor }) =>
        Response.json({
          path: new URL(request.url).pathname,
          base,
          actor,
          address: clientAddress(request) ?? null,
          headers: [...request.headers.keys()].sort(),
          secret,
        }),
    },
    actions: {
      "note.add": {
        run: async (ctx, input: { text: string }) =>
          void await ctx.db.collection("note").insertOne({ text: input.text }),
      },
      "note.list": {
        run: async (ctx) => (await ctx.db.collection("note").find({})).map((n) => n.text),
      },
    },
    schedules: { "note.tick": { every: "10m", call: "note.list", input: {} } },
  });

const FRONT = "the-front-secret-0123456789";

const page: Feature = defineFeature({
  name: "page",
  resources: {
    page: { code: { entry: "app.js", files: { "app.js": "" } } },
    // The app's front may sign people in, each for one unit.
    caller: { header: "cf-connecting-ip", front: FRONT, signIn: true },
  },
});

const opened: { id: string; secret: string }[] = [];
const Units = unitObject<Env, EmulatedStorage>(async ({ id, storage, secret }) => {
  opened.push({ id, secret });
  return { store: await durableStore(storage) as Store, features: [app(secret), webPage, page] };
});

/** Durable Objects by name, each on its own file: `restart` makes every object anew, as eviction does. */
function namespace(dir: string) {
  const storages = new Map<string, EmulatedStorage>();
  const objects = new Map<string, InstanceType<typeof Units>>();
  const storageOf = async (name: string) => {
    if (!storages.has(name)) storages.set(name, await durableStorage(`${dir}/${name}.sqlite`));
    return storages.get(name)!;
  };
  const objectOf = async (name: string, env: Env) => {
    if (!objects.has(name)) objects.set(name, new Units({ storage: await storageOf(name) }, env));
    return objects.get(name)!;
  };
  const env: Env = {
    ORIGIN: "http://app.example",
    UNITS: {
      idFromName: (name: string) => name,
      get: (name: string) => ({
        fetch: async (request: Request) => await (await objectOf(name, env)).fetch(request),
      }),
    },
  };
  /** Every object's runtime closed, as eviction would end them. */
  const restart = async () => {
    for (const object of objects.values()) await object.close();
    objects.clear();
  };
  return { env, storageOf, objectOf: (name: string) => objectOf(name, env), restart };
}

const worker = unitWorker<Env>({
  binding: "UNITS",
  unitOf: [atPath("/s"), byHost((host) => (host === "north.example" ? "north" : undefined))],
});

test("unitWorker: each unit its object, by the same ways a pool takes, under the base it came by", async () => {
  const units = namespace(tempDir());
  const ask = (url: string, init?: RequestInit) => worker.fetch(new Request(url, init), units.env);
  await ask("http://app.example/s/north/notes", { method: "POST", body: '{"text":"n1"}' });
  await ask("http://app.example/s/south/notes", { method: "POST", body: '{"text":"s1"}' });
  assertEquals(await (await ask("http://app.example/s/north/notes")).json(), ["n1"]);
  assertEquals(await (await ask("http://north.example/notes")).json(), ["n1"]);
  assertEquals(await (await ask("http://app.example/s/south/notes")).json(), ["s1"]);
  assertEquals((await ask("http://app.example/elsewhere")).status, 404);

  // Inside: the path within the base, the base, the client's address as the edge said it, and
  // none of the edge's forwarding headers, nor the Worker's, whatever the client sent.
  const inside = await (await ask("http://app.example/s/north/inside", {
    headers: {
      "cf-connecting-ip": "203.0.113.7",
      "cf-ray": "abc",
      "x-forwarded-for": "198.51.100.1",
      "x-pairz-unit": "south",
      "x-pairz-unit-base": "/elsewhere",
      accept: "application/json",
    },
  })).json();
  assertEquals(inside.path, "/inside");
  assertEquals(inside.base, "/s/north");
  assertEquals(inside.address, "203.0.113.7");
  assertEquals(inside.headers, ["accept"]);
  // The page says its base, so its socket and the addresses it shows follow it.
  const html =
    await (await ask("http://app.example/s/north/", { headers: { accept: "text/html" } }))
      .text();
  assert(html.includes(`{"base":"/s/north"}`), html);
  assertEquals(opened.map((o) => o.id).sort(), ["north", "south"]);

  // A person the front signed for north is north's, and no one in south.
  const vouched = (unit: string) =>
    vouch(new Request(`http://app.example/s/${unit}/inside`), {
      secret: FRONT,
      person: "ana",
      unit: "north",
    });
  const as = async (unit: string) =>
    (await (await worker.fetch(await vouched(unit), units.env)).json()).actor;
  assertEquals(await as("north"), { kind: "person", id: "front:ana" });
  assertEquals((await as("south")).kind, "anonymous");
  await units.restart();
});

test("unitObject: kept in its storage, started again from it, by a request or an alarm alone", async () => {
  const units = namespace(tempDir());
  const ask = (url: string, init?: RequestInit) => worker.fetch(new Request(url, init), units.env);
  await ask("http://app.example/s/north/notes", { method: "POST", body: '{"text":"kept"}' });
  const first = (await (await ask("http://app.example/s/north/inside")).json()).secret;
  const storage = await units.storageOf("north");
  // The unit's schedules are on its alarm: the soonest, set.
  assert(storage.alarms.at(-1)! > Date.now());

  // Evicted: a new object on the same storage, woken by its alarm, no request.
  await units.restart();
  const before = opened.length;
  await (await units.objectOf("north")).alarm();
  assertEquals(opened.slice(before).map((o) => o.id), ["north"]);
  // Its rows and its secret, as they were.
  assertEquals(await (await ask("http://app.example/s/north/notes")).json(), ["kept"]);
  assertEquals((await (await ask("http://app.example/s/north/inside")).json()).secret, first);
  // Another unit has a secret of its own.
  const other = (await (await ask("http://app.example/s/south/inside")).json()).secret;
  assertNotEquals(other, first);
  await units.restart();
});

test("alarmClock: the soonest timer, or a few seconds ahead while busy", async () => {
  const set: (number | null)[] = [];
  let busy = false;
  const clock = alarmClock({
    setAlarm: (at) => Promise.resolve(void set.push(at)),
    deleteAlarm: () => Promise.resolve(void set.push(null)),
  }, () => busy);
  const now = Date.now();
  const late = clock.wake(now + 60_000, () => {});
  const soon = clock.wake(now + 30_000, () => {});
  assertEquals(set, [now + 60_000, now + 30_000]);
  soon();
  assertEquals(set.at(-1), now + 60_000);
  late();
  assertEquals(set.at(-1), null);
  // Busy: an alarm a few seconds ahead, so the object stays up while its work goes on.
  busy = true;
  clock.arm();
  const keep = set.at(-1)!;
  assert(keep > now && keep <= Date.now() + 5_000);
  busy = false;
  let fired = false;
  clock.wake(Date.now(), () => fired = true);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert(fired);
});
