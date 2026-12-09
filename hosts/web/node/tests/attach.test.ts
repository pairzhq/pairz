/**
 * Pairz in a server the app already runs: a plain `http.Server` that serves
 * its own paths and hands Pairz's (`/app/p/<id>/…`, units by `atPath`) to
 * `toNode`: REST, the page under its base, `/connect`, and the socket under
 * the prefix, with the client's address the socket's; upgrades that aren't
 * Pairz's stay the app's. On Bun, an app's own `Bun.serve` with `toBun`.
 */
import { createServer, type Server } from "node:http";
import { assertEquals } from "@std/assert";
import {
  atPath,
  clientAddress,
  createRuntime,
  defineAction,
  defineFeature,
  type Feature,
  runtimes,
} from "../../../../runtime/mod.ts";
import { connect } from "../../../../runtime/client.ts";
import { memoryStore } from "../../../../stores/memory/mod.ts";
import { runtime as which, test, testWho, ticketFor } from "../../../../testing/mod.ts";
import { webPage } from "../../server.ts";
import { toBun, toNode } from "../mod.ts";

const ana = { kind: "person", id: "ana" } as const;
const SECRET = "the-front-secret-0123456789";

const app: Feature = defineFeature({
  name: "app",
  actions: {
    "who.ami": defineAction({
      allow: () => true,
      input: { type: "object" },
      run: (ctx) => ({ actor: ctx.actor }),
    }),
  },
  routes: {
    "/where": (request, { base, actor }) =>
      Response.json({
        path: new URL(request.url).pathname,
        host: new URL(request.url).host,
        base,
        address: clientAddress(request) ?? null,
        from: request.headers.get("x-forwarded-for"),
        actor,
      }),
  },
  resources: {
    page: { code: { entry: "app.js", files: { "app.js": "" } } },
    caller: { header: "x-forwarded-for", hops: 1, front: SECRET, signIn: true },
  },
});

const pool = () =>
  runtimes(
    async () => await createRuntime({ store: memoryStore(), features: [app, testWho, webPage] }),
    { unitOf: atPath("/app/p") },
  );

/** The app's own server: its paths, and Pairz's under /app/. */
async function server(pairz: ReturnType<typeof toNode>): Promise<{ server: Server; port: number }> {
  const server = createServer((req, res) => {
    if (req.url?.startsWith("/app/")) return void pairz.request(req, res);
    res.writeHead(200, { "content-type": "text/plain" }).end("the app's own");
  });
  server.on("upgrade", (req, socket, head) => {
    if (req.url?.startsWith("/app/")) return void pairz.upgrade(req, socket, head);
    socket.destroy();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, port: (server.address() as { port: number }).port };
}

test("toNode: an app's own http.Server mounts Pairz under a prefix, its socket too", async () => {
  const units = pool();
  const { server: http, port } = await server(toNode(units.fetch));
  const at = `http://127.0.0.1:${port}`;
  const clients: ReturnType<typeof connect>[] = [];
  try {
    assertEquals(await (await fetch(`${at}/elsewhere`)).text(), "the app's own");
    // A route, within the unit's base, from the socket's address.
    const { path, base, address } = await (await fetch(`${at}/app/p/acme/where`)).json();
    assertEquals({ path, base, address }, {
      path: "/where",
      base: "/app/p/acme",
      address: "127.0.0.1",
    });
    // REST with a body, as the request came.
    const runtime = (await units.get("acme"))!;
    const called = await fetch(`${at}/app/p/acme/api/actions/who.ami`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-actor": JSON.stringify(ana) },
      body: "{}",
    });
    assertEquals(await called.json(), { actor: { kind: "person", id: "ana" } });
    // The socket under the prefix, with a ticket from the unit.
    const client = connect({
      transport: {
        type: "websocket",
        config: { url: `ws://127.0.0.1:${port}/app/p/acme/oxian`, allowInsecureLoopback: true },
      },
      ticket: () => ticketFor(runtime, ana),
      features: [],
    });
    clients.push(client);
    await client.ready;
    assertEquals(await client.call("who.ami", {}), { actor: ana });
    // No unit there: Pairz's 404, as it answers.
    assertEquals((await fetch(`${at}/app/nothing`)).status, 404);
    // The app's server as the front: the person and the unit its own session says (here, a
    // header of the app's own), whatever the client sent.
    const fronted = await server(
      toNode(units.fetch, {
        front: {
          secret: SECRET,
          person: (req) => req.headers["x-app-user"] as string | undefined,
          unit: () => "front",
        },
      }),
    );
    try {
      const where = async (unit: string, headers: Record<string, string>) =>
        await (await fetch(`http://127.0.0.1:${fronted.port}/app/p/${unit}/where`, { headers }))
          .json();
      const bob = { kind: "person", id: "front:bob" };
      assertEquals((await where("front", { "x-app-user": "bob" })).actor, bob);
      // Signed for its own unit: another unit's path names no one.
      assertEquals((await where("other", { "x-app-user": "bob" })).actor.kind, "anonymous");
      // A client's own word is no one's, and where it says it came from is the socket's.
      const forged = await where("front", {
        "x-pairz-person": "mallory",
        "x-pairz-front": "guess",
        "x-forwarded-for": "203.0.113.9",
        "x-forwarded-host": "evil.example",
      });
      assertEquals(forged.actor.kind, "anonymous");
      assertEquals(forged.address, "127.0.0.1");
      assertEquals(forged.from, "127.0.0.1");
      assertEquals(forged.host, `127.0.0.1:${fronted.port}`);
    } finally {
      fronted.server.closeAllConnections();
      await new Promise((resolve) => fronted.server.close(resolve));
    }
    // Behind a proxy, the socket's address is the proxy's: the app says the caller's.
    const proxied = await server(
      toNode(units.fetch, {
        front: {
          secret: SECRET,
          person: () => "bob",
          unit: () => "front",
          address: (req) => req.headers["x-proxy-client"] as string | undefined,
        },
      }),
    );
    try {
      const said = await (await fetch(`http://127.0.0.1:${proxied.port}/app/p/front/where`, {
        headers: { "x-proxy-client": "198.51.100.5", "x-forwarded-for": "203.0.113.9" },
      })).json();
      assertEquals([said.from, said.actor.id], ["198.51.100.5", "front:bob"]);
    } finally {
      proxied.server.closeAllConnections();
      await new Promise((resolve) => proxied.server.close(resolve));
    }
  } finally {
    await Promise.all(clients.map((c) => c.close().catch(() => {})));
    http.closeAllConnections();
    await new Promise((resolve) => http.close(resolve));
    await units.close();
  }
});

test({
  name: "toBun: an app's own Bun.serve gives Pairz its requests and its socket",
  ignore: which !== "bun",
  fn: async () => {
    const units = pool();
    const pairz = toBun(units.fetch);
    // deno-lint-ignore no-explicit-any
    const bun = (globalThis as any).Bun;
    const served = bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: (request: Request, server: unknown) =>
        new URL(request.url).pathname.startsWith("/app/")
          ? pairz.fetch(request, server as never)
          : new Response("the app's own"),
      websocket: pairz.websocket,
    });
    const client = connect({
      transport: {
        type: "websocket",
        config: {
          url: `ws://127.0.0.1:${served.port}/app/p/acme/oxian`,
          allowInsecureLoopback: true,
        },
      },
      ticket: async () => ticketFor((await units.get("acme"))!, ana),
      features: [],
    });
    try {
      const at = `http://127.0.0.1:${served.port}`;
      assertEquals(await (await fetch(`${at}/x`)).text(), "the app's own");
      assertEquals((await (await fetch(`${at}/app/p/acme/where`)).json()).base, "/app/p/acme");
      await client.ready;
      assertEquals(await client.call("who.ami", {}), { actor: ana });
      // Bun's own server as the front: a signed copy goes to Pairz, Bun upgrades its own request.
      const fronted = toBun(units.fetch, {
        front: {
          secret: SECRET,
          person: (request) => request.headers.get("x-app-user") ?? undefined,
          unit: () => "acme",
        },
      });
      const bunFront = bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch: (request: Request, server: unknown) => fronted.fetch(request, server as never),
        websocket: fronted.websocket,
      });
      try {
        const there = `http://127.0.0.1:${bunFront.port}/app/p/acme`;
        const said = await (await fetch(`${there}/where`, {
          headers: { "x-app-user": "bob", "x-forwarded-for": "203.0.113.9" },
        })).json();
        assertEquals([said.actor.id, said.from, said.address], [
          "front:bob",
          "127.0.0.1",
          "127.0.0.1",
        ]);
        const ticket = async () =>
          (await (await fetch(`${there}/connect`, {
            method: "POST",
            headers: { "x-app-user": "bob" },
          })).json()).ticket;
        const bob = connect({
          transport: {
            type: "websocket",
            config: {
              url: `ws://127.0.0.1:${bunFront.port}/app/p/acme/oxian`,
              allowInsecureLoopback: true,
            },
          },
          ticket,
          features: [],
        });
        try {
          await bob.ready;
          assertEquals(await bob.call("who.ami", {}), {
            actor: { kind: "person", id: "front:bob" },
          });
        } finally {
          await bob.close().catch(() => {});
        }
      } finally {
        bunFront.stop(true);
      }
    } finally {
      await client.close().catch(() => {});
      served.stop(true);
      await units.close();
    }
  },
});
