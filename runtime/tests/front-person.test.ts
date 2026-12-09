/**
 * Sign-in through the app's front. Where the app lets it (`caller.signIn`),
 * a request carrying the front's secret is the person the front signed for
 * the unit it reaches (`vouch`: `x-pairz-person`, an HMAC of the person, the
 * unit and an expiry under the secret), a person of their own namespace
 * (`front:<id>`). The rules, each tested: off unless the app says; a front
 * that adds its secret and passes clients' headers on vouches for nobody
 * they name (unsigned, forged, expired); the old front header is no way
 * around it; one unit's signature is no other's; a front's person outranks
 * a cookie on the same request; the header never reaches routes; nothing
 * outlives the front's word (no cookie; `disconnect` ends sockets and
 * streams, in every unit of a pool); dev sign-in still refuses what a
 * front forwards; a short secret, or sign-in without one, stops the start.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  atPath,
  byCookie,
  createRuntime,
  defineAction,
  defineFeature,
  type Feature,
  manualClock,
  runtimes,
  setClientAddress,
  vouch,
} from "../mod.ts";
import { connect } from "../client.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { listen } from "../../hosts/web/node/serve.ts";
import { identity } from "../../features/access/identity/mod.ts";
import { devSignIn } from "../../features/access/dev/mod.ts";
import { test } from "../../testing/mod.ts";

const SECRET = "the-front-secret-0123456789";
const ana: Actor = { kind: "person", id: "front:ana" };
const ANONYMOUS = { kind: "anonymous", id: "" };

const echo: Feature = defineFeature({
  name: "echo",
  actions: {
    "who.ami": defineAction({
      allow: () => true,
      input: { type: "object" },
      run: (ctx) => ({ actor: ctx.actor }),
    }),
  },
  routes: {
    "/me": (request, { actor }) =>
      Response.json({
        actor,
        headers: [...request.headers.keys()].sort(),
        host: new URL(request.url).host,
        from: request.headers.get("x-forwarded-for"),
      }),
  },
});

type Caller = { front?: string; signIn?: unknown };

const app = (
  caller: Caller = { front: SECRET, signIn: true },
  clock = manualClock(Date.now()),
) =>
  createRuntime({
    store: memoryStore(),
    clock,
    features: [
      identity,
      devSignIn,
      echo,
      defineFeature({
        name: "settings",
        resources: { caller: { header: "cf-connecting-ip", ...caller } },
      }),
    ],
  });

const at = (path: string, init: RequestInit = {}) => new Request(`http://app.example${path}`, init);
/** What a front sends: its secret, and the person signed for `unit` ("": an app of one runtime). */
const signed = (path: string, person = "ana", unit = "", init: RequestInit = {}) =>
  vouch(at(path, init), { secret: SECRET, person, unit });
const actorOf = async (fetch: (r: Request) => Promise<Response>, request: Request) =>
  (await (await fetch(request)).json()).actor;

test("front sign-in: a signed person, for routes, REST and /connect, and nothing kept", async () => {
  const runtime = await app();
  try {
    const me = await (await runtime.fetch(await signed("/me"))).json();
    assertEquals(me.actor, ana);
    // Routes never see the header: the actor says who.
    assert(!me.headers.includes("x-pairz-person"));
    const rest = await runtime.fetch(
      await signed("/api/actions/who.ami", "ana", "", { method: "POST", body: "{}" }),
    );
    assertEquals(await rest.json(), { actor: ana });
    const connected = await runtime.fetch(await signed("/connect", "ana", "", { method: "POST" }));
    assertEquals((await connected.json()).actor, ana);
    assertEquals(connected.headers.get("set-cookie"), null);
  } finally {
    await runtime.close();
  }
});

test("front sign-in: a front that adds its secret and passes clients' headers on vouches for no one they name", async () => {
  const runtime = await app();
  try {
    const good = (await signed("/me")).headers.get("x-pairz-person")!;
    const [person, unit, until, mac] = good.split(";");
    for (
      const forged of [
        "ana",
        `ana;;${until};`,
        `bob;${unit};${until};${mac}`,
        `${person};${unit};${Number(until) + 1};${mac}`,
        `${person};other;${until};${mac}`,
        `${good};more`,
      ]
    ) {
      const me = await (await runtime.fetch(
        at("/me", { headers: { "x-pairz-front": SECRET, "x-pairz-person": forged } }),
      )).json();
      assertEquals(me.actor, ANONYMOUS, forged);
      assert(!me.headers.includes("x-pairz-person"));
    }
    // Expired: the front's word lasts as long as it said.
    const brief = await vouch(at("/me"), { secret: SECRET, person: "ana", ttl: 1 });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assertEquals(await actorOf(runtime.fetch, brief), ANONYMOUS);
    // Signed with another secret.
    const other = await vouch(at("/me"), { secret: "another-front-secret-0000", person: "ana" });
    const headers = new Headers(other.headers);
    headers.set("x-pairz-front", SECRET);
    assertEquals(await actorOf(runtime.fetch, at("/me", { headers })), ANONYMOUS);
  } finally {
    await runtime.close();
  }
});

test("front sign-in: off unless the app says, and the old front header is no way around it", async () => {
  const off = await app({ front: SECRET });
  const on = await app();
  try {
    const me = await (await off.fetch(await signed("/me"))).json();
    assertEquals(me.actor, ANONYMOUS);
    assert(!me.headers.includes("x-pairz-person"));
    // The header before 1.0 carries the secret as the new one does: a signature still decides.
    const legacy = async (person: string | undefined) => {
      const headers = new Headers((await signed("/me")).headers);
      headers.delete("x-pairz-front");
      headers.set("x-copilotz-front", SECRET); // legacy name: the front's header before 1.0
      if (person !== undefined) headers.set("x-pairz-person", person);
      return at("/me", { headers });
    };
    assertEquals(await actorOf(on.fetch, await legacy(undefined)), ana);
    assertEquals(await actorOf(on.fetch, await legacy("ana")), ANONYMOUS);
  } finally {
    await off.close();
    await on.close();
  }
});

test("front sign-in: a person of the front's own namespace, by an id the app assigns", async () => {
  const runtime = await app();
  try {
    assertEquals(await actorOf(runtime.fetch, await signed("/me", "u-42.x_y")), {
      kind: "person",
      id: "front:u-42.x_y",
    });
    // Never a Pairz sign-in's id, an email or a key's holder.
    for (const id of ["ana@example.com", "google:113", "person:ana|key:k1", "a b"]) {
      await assertRejects(() => signed("/me", id), Error, "person's id", id);
    }
  } finally {
    await runtime.close();
  }
});

test("front sign-in: one unit's signature is no other's, whichever way the client names the unit", async () => {
  const units = runtimes(() => app(), { unitOf: [atPath("/p"), byCookie("unit")] });
  try {
    assertEquals(await actorOf(units.fetch, await signed("/p/a/me", "ana", "a")), ana);
    assertEquals(await actorOf(units.fetch, await signed("/p/b/me", "ana", "a")), ANONYMOUS);
    assertEquals(await actorOf(units.fetch, await signed("/p/a/me", "ana", "")), ANONYMOUS);
    const cookie = { headers: { cookie: "unit=b" } };
    assertEquals(await actorOf(units.fetch, await signed("/me", "ana", "a", cookie)), ANONYMOUS);
    assertEquals(await actorOf(units.fetch, await signed("/me", "ana", "b", cookie)), ana);
  } finally {
    await units.close();
  }
});

test("front sign-in: the front's person outranks a session cookie on the same request", async () => {
  const runtime = await app();
  try {
    const signIn = await runtime.fetch(setClientAddress(
      new Request("http://localhost/signin/dev", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Bob" }),
      }),
      "127.0.0.1",
    ));
    // The session's cookie, on this machine's host, where dev sign-in set it.
    const cookie = signIn.headers.get("set-cookie")!.split(";")[0];
    const local = (init: RequestInit) => new Request("http://localhost/me", init);
    assertEquals((await actorOf(runtime.fetch, local({ headers: { cookie } }))).id, "bob");
    const both = await vouch(local({ headers: { cookie } }), { secret: SECRET, person: "ana" });
    assertEquals(await actorOf(runtime.fetch, both), ana);
  } finally {
    await runtime.close();
  }
});

test("front sign-in: disconnect ends a front's socket and its stream, in every unit of a pool", async () => {
  const clock = manualClock(Date.now());
  const units = runtimes(() => app(undefined, clock), { unitOf: atPath("/p") });
  const listener = await listen(units.fetch);
  const ticket = async () =>
    (await (await units.fetch(await signed("/p/a/connect", "ana", "a", { method: "POST" })))
      .json()).ticket;
  const once = (given: () => Promise<string>) => {
    let used = false;
    return () => used ? Promise.reject(new Error("no more")) : (used = true, given());
  };
  const socket = (ticketOf: () => Promise<string>) =>
    connect({
      transport: {
        type: "websocket",
        config: { url: `ws://127.0.0.1:${listener.port}/p/a/oxian`, allowInsecureLoopback: true },
      },
      ticket: once(ticketOf),
      features: [],
    });
  const client = socket(ticket);
  try {
    await client.ready;
    assertEquals(await client.call("who.ami", {}), { actor: ana });
    const stream = await units.fetch(
      await signed("/p/a/api/events", "ana", "a", { headers: { accept: "text/event-stream" } }),
    );
    assertEquals(stream.status, 200);
    const reader = stream.body!.getReader();
    await reader.read();
    const unused = await ticket();
    // The person signs out of the app: the app ends them in every unit open.
    units.disconnect(ana);
    await assertRejects(() => client.call("who.ami", {}));
    clock.advance(25_000);
    let read = await reader.read();
    while (!read.done) read = await reader.read();
    const late = socket(() => Promise.resolve(unused));
    await assertRejects(() => late.ready);
    await late.close().catch(() => {});
  } finally {
    await client.close().catch(() => {});
    await listener.shutdown();
    await units.close();
  }
});

test("front sign-in: dev sign-in still refuses what a front forwards, even from this machine", async () => {
  const runtime = await app();
  try {
    const asked = setClientAddress(
      await vouch(
        new Request("http://localhost/signin/dev", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Ana" }),
        }),
        { secret: SECRET, person: "ana" },
      ),
      "127.0.0.1",
    );
    assertEquals((await runtime.fetch(asked)).status, 404);
  } finally {
    await runtime.close();
  }
});

test("front sign-in: a short secret, or sign-in with no front, stops the start", async () => {
  for (
    const caller of [{ front: "too-short" }, { signIn: true }, { front: SECRET, signIn: "yes" }]
  ) {
    await assertRejects(() => app(caller), Error, "caller.", JSON.stringify(caller));
  }
});

test("vouch: what a client said of where it came from goes; the front says it, and the front's header stays off routes", async () => {
  const runtime = await app();
  try {
    const client = {
      "x-forwarded-for": "203.0.113.9",
      "x-forwarded-host": "evil.example",
      forwarded: "for=203.0.113.9;host=evil.example",
      "x-real-ip": "203.0.113.9",
    };
    const said = await (await runtime.fetch(
      await vouch(at("/me", { headers: client }), {
        secret: SECRET,
        person: "ana",
        address: "198.51.100.5",
      }),
    )).json();
    assertEquals(said.actor, ana);
    assertEquals(said.host, "app.example");
    assertEquals(said.from, "198.51.100.5");
    for (const name of ["forwarded", "x-forwarded-host", "x-real-ip", "x-pairz-front"]) {
      assert(!said.headers.includes(name), name);
    }
    const unsaid = await (await runtime.fetch(
      await vouch(at("/me", { headers: client }), { secret: SECRET }),
    )).json();
    assertEquals(unsaid.from, null);
  } finally {
    await runtime.close();
  }
});

test("front sign-in: the secret signs no one itself, and a unit's id is one a signature holds", async () => {
  const runtime = await app();
  try {
    // A signature under the secret as it travels (not the key derived from it) is no one's.
    const until = Date.now() + 30_000;
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const raw = new Uint8Array(
      await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(`pairz-person\nana\n\n${until}`),
      ),
    );
    const mac = btoa(String.fromCharCode(...raw)).replaceAll("+", "-").replaceAll("/", "_")
      .replace(/=+$/, "");
    const relayed = at("/me", {
      headers: { "x-pairz-front": SECRET, "x-pairz-person": `ana;;${until};${mac}` },
    });
    assertEquals(await actorOf(runtime.fetch, relayed), ANONYMOUS);
    // A unit's id with a ';' (or anything a router wouldn't find) is never signed.
    await assertRejects(() => signed("/me", "ana", "a;b"), Error, "unit's id");
  } finally {
    await runtime.close();
  }
  const units = runtimes(() => app(), { unitOf: atPath("/p") });
  try {
    const forged = at("/me", {
      headers: { "x-pairz-front": SECRET, "x-pairz-person": "ana;a;b;1;x" },
    });
    assertEquals(await actorOf((r) => units.fetch(r, "a;b"), forged), ANONYMOUS);
  } finally {
    await units.close();
  }
});

test("front sign-in: in a pool, a unit's runtime reached with no unit signs no one in", async () => {
  const units = runtimes(() => app(), { unitOf: atPath("/p") });
  const single = await app();
  try {
    const runtime = (await units.get("a"))!;
    assertEquals(await actorOf(runtime.fetch, await signed("/me", "ana", "")), ANONYMOUS);
    // An app of one runtime: "" is its unit.
    assertEquals(await actorOf(single.fetch, await signed("/me", "ana", "")), ana);
  } finally {
    await units.close();
    await single.close();
  }
});

test("front sign-in: a stream ends once the front's signature expired", async () => {
  const clock = manualClock(Date.now());
  const runtime = await app(undefined, clock);
  try {
    const stream = await runtime.fetch(
      await vouch(at("/api/events", { headers: { accept: "text/event-stream" } }), {
        secret: SECRET,
        person: "ana",
        ttl: 50,
      }),
    );
    assertEquals(stream.status, 200);
    const reader = stream.body!.getReader();
    await reader.read();
    await new Promise((resolve) => setTimeout(resolve, 80));
    clock.advance(25_000);
    let read = await reader.read();
    while (!read.done) read = await reader.read();
  } finally {
    await runtime.close();
  }
});
