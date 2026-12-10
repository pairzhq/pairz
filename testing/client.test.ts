/**
 * A test client against a running app, served on a port as an app is: it
 * signs in as the sign-in page does, calls an Action, runs a named query,
 * sees a View change as the page would, and signs out. In test mode one
 * person signs in and connects as often as a suite does; a runtime in test
 * mode answers this machine alone, and isn't served or started anywhere else.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  createRuntime,
  defineAction,
  defineCollection,
  defineFeature,
  type Features,
  people,
  type Runtime,
  setClientAddress,
  type ViewContext,
} from "../runtime/mod.ts";
import { memoryStore } from "../stores/memory/mod.ts";
import { spaces } from "../features/spaces/mod.ts";
import { identity } from "../features/identity/mod.ts";
import { contacts } from "../features/contacts/mod.ts";
import { passwordSignIn } from "../features/password-sign-in/mod.ts";
import { devSignIn } from "../features/dev-sign-in/mod.ts";
import { listen, type Listener } from "../hosts/web/node/serve.ts";
import { test, testClient } from "./mod.ts";

const PASSWORD = "a long enough password";

/** The app: each person's notes, which only they reach. */
const notes = defineFeature({
  name: "notes",
  collections: {
    note: defineCollection({
      schema: {
        type: "object",
        properties: { owner: { type: "string" }, text: { type: "string" } },
        required: ["owner", "text"],
      },
      queries: { count: { allow: people, run: (note) => note.countDocuments({}) } },
    }),
  },
  actions: {
    "note.add": defineAction({
      allow: people,
      input: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      run: async (ctx, input: { text: string }) => {
        const made = await ctx.db.collection("note").insertOne({
          owner: ctx.actor!.id,
          text: input.text,
        });
        return { id: made.insertedId };
      },
    }),
  },
  guard: (actor, { collection }) => collection === "note" ? { owner: actor.id } : undefined,
});

/** Its front end, as the page loads it: what it shows, and to whom. */
const notesWeb = defineFeature({
  name: "notes-web",
  views: {
    "notes.list": (_: unknown, ctx: ViewContext) =>
      (ctx.db.collection<{ text: string }>("note").find({}, { sort: { text: 1 } }).value ?? [])
        .map((note) => note.text),
    "notes.viewer": (_: unknown, ctx: ViewContext) => ctx.viewer?.label ?? null,
  },
});

const app: Features = [spaces, identity, contacts, passwordSignIn, devSignIn, notes];

/** The app, served on a port of this machine, with Ana's account. */
async function serving(
  options: { testMode?: boolean },
  fn: (server: Listener, runtime: Runtime) => Promise<void>,
) {
  const runtime = await createRuntime({ store: memoryStore(), features: app, ...options });
  const server = await listen(runtime.fetch);
  try {
    await runtime.call("password.set", {
      person: "ana",
      identifier: "ana",
      password: PASSWORD,
      name: "Ana Lima",
    });
    await fn(server, runtime);
  } finally {
    await server.shutdown();
    await runtime.close();
  }
}

test("a test client signs in as the page does, calls, queries and sees a View change", async () => {
  await serving({}, async (server) => {
    const ana = testClient(server.url.href, { features: [notesWeb] });
    const bob = testClient(server.url.href, { features: [notesWeb] });
    try {
      await assertRejects(() => ana.call("note.add", { text: "tea" }), Error, "Sign in first");
      await assertRejects(
        () => ana.signIn({ identifier: "ana", password: "not hers" }),
        Error,
        "don't match",
      );
      assertEquals(ana.actor, undefined);
      assertEquals(await ana.signIn({ identifier: "ANA", password: PASSWORD }), {
        kind: "person",
        id: "ana",
      });
      // Views run here, as the page runs them, shown to her by her name.
      assertEquals(await ana.observe("notes.viewer").until((label) => label !== null), "Ana Lima");
      const list = ana.observe<string[]>("notes.list");
      assertEquals(await list.until((texts) => texts.length === 0), []);
      // An Action, then the View as it changes, and a named query.
      await ana.call("note.add", { text: "tea" });
      await ana.call("note.add", { text: "bread" });
      assertEquals(await list.until((texts) => texts.length === 2), ["bread", "tea"]);
      assertEquals(await ana.query("note.count"), 2);
      // A plain save, as a page's form makes one, and what it reads directly.
      await ana.db.collection("note").insertOne({ owner: "ana", text: "milk" });
      assertEquals(await list.until((texts) => texts.length === 3), ["bread", "milk", "tea"]);
      // Someone else, signed in by name on this machine, reaches only their own.
      await bob.signIn({ name: "bob" });
      assertEquals(await bob.query("note.count"), 0);
      // The page's own requests carry her session's cookie.
      const me = await ana.fetch("/me");
      assertEquals((await me.json() as { name?: string }).name, "Ana Lima");
      await ana.signOut();
      assertEquals(ana.actor, undefined);
      await assertRejects(() => ana.query("note.count"), Error, "Sign in first");
      // Its cookie is gone: the browser is nobody.
      const after = await ana.fetch("/connect", { method: "POST" });
      await after.body?.cancel();
      assertEquals(after.status, 401);
      // Signed in again, it's her, with what she had.
      await ana.signIn({ identifier: "ana", password: PASSWORD });
      assertEquals(await ana.query("note.count"), 3);
    } finally {
      await ana.close();
      await bob.close();
    }
  });
});

test("without test mode, a person's sign-in tries are counted", async () => {
  await serving({}, async (server) => {
    const ana = testClient(server.url.href);
    try {
      for (let i = 0; i < 10; i++) await ana.signIn({ identifier: "ana", password: PASSWORD });
      await assertRejects(
        () => ana.signIn({ identifier: "ana", password: PASSWORD }),
        Error,
        "Too many tries",
      );
    } finally {
      await ana.close();
    }
  });
});

test("in test mode, one person signs in and stays connected as often as a suite does", async () => {
  await serving({ testMode: true }, async (server, runtime) => {
    const clients: ReturnType<typeof testClient>[] = [];
    try {
      // 40 sign-ins, 5 at a time, every one kept connected: past an account's tries (10) and a
      // caller's (30) in 15 minutes, a person's tickets a minute (30) and browsers at once (16).
      for (let round = 0; round < 8; round++) {
        clients.push(
          ...await Promise.all(Array.from({ length: 5 }, async () => {
            const client = testClient(server.url.href);
            await client.signIn({ identifier: "ana", password: PASSWORD });
            return client;
          })),
        );
      }
      assertEquals(runtime.stats().browsers, 40);
      await clients[39].call("note.add", { text: "the last one" });
      assertEquals(await clients[0].query("note.count"), 1);
    } finally {
      await Promise.all(clients.map((client) => client.close()));
    }
  });
});

test("a runtime in test mode answers this machine alone, and runs nowhere else", async () => {
  const runtime = await createRuntime({ store: memoryStore(), features: app, testMode: true });
  try {
    const asked = (address: string, headers: Record<string, string> = {}) =>
      runtime.fetch(
        setClientAddress(
          new Request("http://127.0.0.1:8080/signin/password", { headers }),
          address,
        ),
      );
    const here = await asked("127.0.0.1");
    assertEquals([here.status, await here.json()], [200, {}]);
    // Another machine, or one a proxy here forwarded: refused, whatever it asks.
    for (const away of [await asked("203.0.113.7"), await asked("::1", { via: "1.1 proxy" })]) {
      assertEquals(away.status, 403);
      assert((await away.json() as { error: string }).error.includes("test mode"));
    }
    // Served on every address of the machine: refused before it listens.
    await assertRejects(
      () => listen(runtime.fetch, { hostname: "0.0.0.0" }),
      Error,
      "test mode answers this machine only",
    );
  } finally {
    await runtime.close();
  }
  // An app whose links say it's somewhere public doesn't start in test mode.
  const links = defineFeature({
    name: "links",
    resources: { links: { origin: "https://notes.example.com", secret: "s".repeat(32) } },
  });
  await assertRejects(
    () => createRuntime({ store: memoryStore(), features: [...app, links], testMode: true }),
    Error,
    "links origin (https://notes.example.com) is public",
  );
});
