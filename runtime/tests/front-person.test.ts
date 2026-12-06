/**
 * Sign-in through the app's front: a request the front vouches for (its
 * secret, `caller.front`) names the person it's for (`x-pairz-person`), and
 * the runtime takes it as that person, for routes, REST, `/connect` and the
 * socket its ticket opens. The rules: without the front's secret the header
 * is ignored and taken off; it names a person only, by an id that's one;
 * nothing outlives the front's word (no cookie, and the app ends a person's
 * sockets with `disconnect`); dev sign-in still refuses what a front
 * forwards.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  definePlugin,
  type Plugin,
  setClientAddress,
  vouch,
} from "../mod.ts";
import { connect } from "../client.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { listen } from "../../hosts/web/node/serve.ts";
import { identity } from "../../plugins/access/identity/mod.ts";
import { devSignIn } from "../../plugins/access/dev/mod.ts";
import { test } from "../../testing/mod.ts";

const SECRET = "the-front-secret-0123456789";
const ana: Actor = { kind: "person", id: "ana@example.com" };

const echo: Plugin = definePlugin({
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
      Response.json({ actor, headers: [...request.headers.keys()].sort() }),
  },
});

const app = (front: string | null = SECRET) =>
  createRuntime({
    store: memoryStore(),
    plugins: [
      identity,
      devSignIn,
      echo,
      definePlugin({
        name: "settings",
        resources: front ? { caller: { header: "x-forwarded-for", front } } : {},
      }),
    ],
  });

/** A request from the front: its secret, and what else it says. */
const fronted = (path: string, headers: Record<string, string>, init: RequestInit = {}) =>
  new Request(`http://app.example${path}`, {
    ...init,
    headers: { "x-forwarded-for": "198.51.100.7", ...headers, ...init.headers },
  });

test("front sign-in: a vouched request is the person it names, for routes, REST and /connect", async () => {
  const runtime = await app();
  try {
    const front = { "x-pairz-front": SECRET, "x-pairz-person": ana.id };
    const me = await (await runtime.fetch(fronted("/me", front))).json();
    assertEquals(me.actor, ana);
    // Routes never see the header: the actor says who.
    assert(!me.headers.includes("x-pairz-person"));
    const rest = await runtime.fetch(
      fronted("/api/actions/who.ami", front, { method: "POST", body: "{}" }),
    );
    assertEquals(await rest.json(), { actor: ana });
    assertEquals((await (await runtime.fetch(fronted("/api/", front))).json()).actor, ana);
    // A ticket for that person, and nothing kept: no cookie.
    const connected = await runtime.fetch(fronted("/connect", front, { method: "POST" }));
    assertEquals((await connected.json()).actor, ana);
    assertEquals(connected.headers.get("set-cookie"), null);
  } finally {
    await runtime.close();
  }
});

test("front sign-in: without the front's secret the header is nobody's, and taken off", async () => {
  const runtime = await app();
  const unfronted = await app(null);
  try {
    for (
      const [rt, headers] of [
        [runtime, { "x-pairz-person": ana.id }],
        [runtime, { "x-pairz-front": "a-guess-at-the-secret-000", "x-pairz-person": ana.id }],
        // An app without a front believes no front.
        [unfronted, { "x-pairz-front": SECRET, "x-pairz-person": ana.id }],
      ] as const
    ) {
      const me = await (await rt.fetch(fronted("/me", headers))).json();
      assertEquals(me.actor, { kind: "anonymous", id: "" }, JSON.stringify(headers));
      assert(!me.headers.includes("x-pairz-person"), me.headers.join());
      const connected = await rt.fetch(fronted("/connect", headers, { method: "POST" }));
      assertEquals(connected.status, 401);
    }
  } finally {
    await runtime.close();
    await unfronted.close();
  }
});

test("front sign-in: it names a person only, by an id that's one", async () => {
  const runtime = await app();
  try {
    const as = async (person: string) =>
      (await (await runtime.fetch(
        fronted("/me", { "x-pairz-front": SECRET, "x-pairz-person": person }),
      )).json()).actor;
    // Whatever it says, it's a person: an agent's or a key's name is a person's id here.
    assertEquals(await as("agent:concierge"), { kind: "person", id: "agent:concierge" });
    for (const bad of ["", "   ", "ana smith", "ana\u0001", "x".repeat(255)]) {
      assertEquals(await as(bad), { kind: "anonymous", id: "" }, JSON.stringify(bad));
    }
  } finally {
    await runtime.close();
  }
});

test("front sign-in: the socket a front's ticket opens is the person's, until the app ends it", async () => {
  const runtime = await app();
  const listener = await listen(runtime.fetch);
  const front = { "x-pairz-front": SECRET, "x-pairz-person": ana.id };
  const ticket = async () =>
    (await (await runtime.fetch(fronted("/connect", front, { method: "POST" }))).json()).ticket;
  const client = connect({
    transport: {
      type: "websocket",
      config: { url: `ws://127.0.0.1:${listener.port}/oxian`, allowInsecureLoopback: true },
    },
    ticket: (() => {
      let given = false;
      return () =>
        given ? Promise.reject(new Error("the front no longer vouches")) : (given = true, ticket());
    })(),
    plugins: [],
  });
  try {
    await client.ready;
    assertEquals(await client.call("who.ami", {}), { actor: ana });
    // The front stops vouching: the app ends the person's sockets and tickets.
    const unused = await ticket();
    runtime.disconnect(ana);
    await assertRejects(() => client.call("who.ami", {}));
    const late = connect({
      transport: {
        type: "websocket",
        config: { url: `ws://127.0.0.1:${listener.port}/oxian`, allowInsecureLoopback: true },
      },
      ticket: (() => {
        let given = false;
        return () =>
          given ? Promise.reject(new Error("no more")) : (given = true, Promise.resolve(unused));
      })(),
      plugins: [],
    });
    await assertRejects(() => late.ready);
    await late.close().catch(() => {});
    // And the next request without the front's word is nobody's.
    assertEquals((await (await runtime.fetch(fronted("/me", {}))).json()).actor.kind, "anonymous");
  } finally {
    await client.close().catch(() => {});
    await listener.shutdown();
    await runtime.close();
  }
});

test("front sign-in: dev sign-in still refuses what a front forwards, even from this machine", async () => {
  const runtime = await app();
  try {
    const asked = setClientAddress(
      new Request("http://localhost/signin/dev", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-pairz-front": SECRET,
          "x-pairz-person": ana.id,
        },
        body: JSON.stringify({ name: "Ana" }),
      }),
      "127.0.0.1",
    );
    assertEquals((await runtime.fetch(asked)).status, 404);
  } finally {
    await runtime.close();
  }
});

test("vouch: the front's code says the person, or none, whatever the client sent", async () => {
  const runtime = await app();
  try {
    // A browser names someone, and guesses at the secret: the front's word replaces both.
    const sent = () =>
      fronted("/me", { "x-pairz-person": "mallory", "x-pairz-front": "a-guess-at-the-secret-000" });
    const as = async (request: Request) => (await (await runtime.fetch(request)).json()).actor;
    assertEquals(await as(vouch(sent(), { secret: SECRET, person: ana.id })), ana);
    assertEquals(await as(vouch(sent(), { secret: SECRET })), { kind: "anonymous", id: "" });
  } finally {
    await runtime.close();
  }
});
