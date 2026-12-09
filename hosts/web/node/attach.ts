/**
 * Pairz in a server the app already runs: its own `http.Server` (Express,
 * Fastify, Koa: anything on Node's, on Node and Bun) with `toNode`, or its
 * own `Bun.serve` with `toBun`. Each takes a fetch handler (`runtime.fetch`,
 * a pool's `units.fetch`) and gives what that server calls: its requests,
 * and the upgrades of the runtime's own socket (`/oxian`: browsers,
 * executors, features' workers), accepted where the server is.
 *
 * - **The whole path goes in**, as the browser asked for it (Express's
 *   `originalUrl`, not what's left after its mount path): mount Pairz under
 *   a prefix and say the prefix with the router (`atPath("/app")`) or
 *   `page.base`.
 * - **The body is Pairz's to read**: mount it before a body parser.
 * - **The client's address** is the socket's (`req.socket.remoteAddress`,
 *   Bun's `server.requestIP`), as `listen` says it: dev sign-in goes by it.
 * - **A route's own socket** (`ctx.upgrade()`: a voice call's relay, a
 *   preview's) needs Pairz's own listener (`listen`): here it's a 501.
 * - **Who's signed in at the app** goes in through the front: with
 *   `front: { secret, person: (req) => req.user?.id, unit: (req) => req.user?.org }`,
 *   each request carries the units' front secret and the person the app's
 *   session says, signed for the unit it says (`vouch`), and where it came
 *   from as the socket says: whatever the client sent in their place.
 *
 * ```ts
 * const pairz = toNode(units.fetch);
 * const server = http.createServer((req, res) =>
 *   req.url?.startsWith("/app/") ? pairz.request(req, res) : app(req, res)
 * );
 * server.on("upgrade", (req, socket, head) =>
 *   req.url?.startsWith("/app/") ? pairz.upgrade(req, socket, head) : socket.destroy()
 * );
 * ```
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import type { Duplex } from "node:stream";
// @deno-types="npm:@types/ws@8.18.2"
import { WebSocketServer } from "ws";
import { WORKER_PROTOCOL_LIMITS } from "@oxian/oxian-js/protocol";
import { adaptWebSocket } from "@oxian/oxian-js/transport";
import { setClientAddress } from "../../../runtime/address.ts";
import { vouch } from "../../../runtime/site.ts";
import { upgradeOf } from "../../../runtime/fetch.ts";

type Fetch = (request: Request) => Response | Promise<Response>;

/**
 * The app's server as Pairz's front: the secret the units trust
 * (`caller.front`, with `caller.signIn`), the person the app's own session
 * says a request is (none: nobody's signed in), and the unit that session
 * is in (its id; none: an app of one runtime). See `vouch`.
 */
export type NodeFront = {
  secret: string;
  person(req: IncomingMessage): string | undefined | Promise<string | undefined>;
  unit?(req: IncomingMessage): string | undefined | Promise<string | undefined>;
  /**
   * Where the request came from, when the socket's is a proxy's (behind
   * nginx or a load balancer: Express's `req.ip`, with its `trust proxy`):
   * the socket's address otherwise.
   */
  address?(req: IncomingMessage): string | undefined;
};

/** The largest frame a browser's or an executor's socket takes here, as `listen`'s. */
const MAX_PAYLOAD = WORKER_PROTOCOL_LIMITS.maxDataPayloadBytes +
  WORKER_PROTOCOL_LIMITS.maxControlFrameBytes;

/** A route's own socket, which only Pairz's listener completes. */
const routeSocket = () =>
  new Response("This socket needs Pairz's own listener (listen, from pairz/web/node)", {
    status: 501,
  });

/** Node's request as a web one: the whole path, on its host, from the socket's address. */
function requestOf(req: IncomingMessage, body: boolean, signal?: AbortSignal): Request {
  const headers = new Headers();
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    headers.append(req.rawHeaders[i], req.rawHeaders[i + 1]);
  }
  const path = (req as { originalUrl?: string }).originalUrl ?? req.url ?? "/";
  const encrypted = (req.socket as { encrypted?: boolean }).encrypted === true;
  const url = new URL(
    path,
    `${encrypted ? "https" : "http"}://${headers.get("host") ?? "localhost"}`,
  );
  const withBody = body && req.method !== "GET" && req.method !== "HEAD";
  const request = new Request(url, {
    method: req.method,
    headers,
    ...(signal ? { signal } : {}),
    ...(withBody ? { body: Readable.toWeb(req) as ReadableStream, duplex: "half" } : {}),
  } as RequestInit);
  if (req.socket.remoteAddress) setClientAddress(request, req.socket.remoteAddress);
  return request;
}

/** A web response, written to Node's. */
async function write(res: ServerResponse, response: Response): Promise<void> {
  const headers: [string, string][] = [];
  for (const [name, value] of response.headers) {
    if (name !== "set-cookie") headers.push([name, value]);
  }
  for (const cookie of response.headers.getSetCookie()) headers.push(["set-cookie", cookie]);
  res.writeHead(response.status, response.statusText || undefined, headers.flat());
  if (!response.body) return void res.end();
  const body = Readable.fromWeb(response.body as never);
  await new Promise<void>((resolve) => {
    body.on("error", () => res.destroy());
    res.on("close", () => {
      body.destroy();
      resolve();
    });
    body.pipe(res);
  });
}

/** A web response, written on a raw socket, which then closes: a refused upgrade. */
async function refuse(socket: Duplex, response: Response): Promise<void> {
  const body = new Uint8Array(await response.arrayBuffer());
  const lines = [`HTTP/1.1 ${response.status} ${response.statusText || "Refused"}`];
  for (const [name, value] of response.headers) {
    if (!/^(connection|content-length|transfer-encoding)$/i.test(name)) {
      lines.push(`${name}: ${value}`);
    }
  }
  lines.push("connection: close", `content-length: ${body.length}`, "", "");
  if (!socket.destroyed) {
    socket.end(Buffer.concat([Buffer.from(lines.join("\r\n"), "latin1"), body]));
  }
}

/** What a Node server calls for Pairz: its requests, and its sockets' upgrades. */
export type NodeAttached = {
  request(req: IncomingMessage, res: ServerResponse): Promise<void>;
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): Promise<void>;
};

/** A fetch handler as an `http.Server`'s handlers (on Node, and Bun's `node:http`). */
export function toNode(fetch: Fetch, options: { front?: NodeFront } = {}): NodeAttached {
  const { front } = options;
  /** The request as Pairz takes it: Node's, and, through the front, the person it's for. */
  const asked = async (req: IncomingMessage, body: boolean, signal?: AbortSignal) => {
    const request = requestOf(req, body, signal);
    if (!front) return request;
    const [person, unit] = [await front.person(req), await front.unit?.(req)];
    // What the client said of where it came from goes (`vouch`): the server says it.
    const address = front.address?.(req) ?? req.socket.remoteAddress;
    return await vouch(request, {
      secret: front.secret,
      person,
      ...(unit ? { unit } : {}),
      ...(address ? { address } : {}),
    });
  };
  const chosen = new WeakMap<IncomingMessage, string | undefined>();
  const sockets = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false,
    maxPayload: MAX_PAYLOAD,
    handleProtocols: (offered, req) => {
      const protocol = chosen.get(req);
      return protocol !== undefined && offered.has(protocol) ? protocol : false;
    },
  });
  return {
    async request(req, res) {
      const ended = new AbortController();
      res.once("close", () => !res.writableFinished && ended.abort());
      try {
        const response = await fetch(await asked(req, true, ended.signal));
        const decision = upgradeOf(response);
        if (decision) decision.cancel("upgrade_event_required");
        await write(res, decision || response.status === 101 ? routeSocket() : response);
      } catch {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      }
    },
    async upgrade(req, socket, head) {
      try {
        const response = await fetch(await asked(req, false));
        const decision = upgradeOf(response);
        if (!decision) {
          await refuse(socket, response.status === 101 ? routeSocket() : response);
          return;
        }
        if (socket.destroyed) return decision.cancel("upgrade_closed");
        chosen.set(req, decision.protocol);
        sockets.handleUpgrade(req, socket, head, (connection) => {
          try {
            decision.attach(adaptWebSocket(connection as never), decision.protocol);
          } catch {
            decision.cancel("connection_rejected");
            connection.close(4400, "connection_rejected");
          }
        });
      } catch {
        socket.destroy();
      }
    },
  };
}

/** What Bun's server is to `toBun`: its upgrade, and the socket's address. */
export type BunServer = {
  upgrade(request: Request, options: { data: unknown; headers?: HeadersInit }): boolean;
  requestIP?(request: Request): { address: string } | null;
};

/** What Bun hands its `websocket` handlers. */
export type BunSocket = {
  data: { socket: EventTarget & { readyState: number } };
  send(data: string | ArrayBuffer | Uint8Array): unknown;
  close(code?: number, reason?: string): void;
  getBufferedAmount?(): number;
};

/** A Bun server socket as a browser's `WebSocket`, which Oxian takes. */
function webSocketOf(socket: BunSocket, protocol: string) {
  const target = new EventTarget() as EventTarget & Record<string, unknown>;
  return Object.assign(target, {
    readyState: 1,
    protocol,
    binaryType: "arraybuffer",
    get bufferedAmount() {
      return socket.getBufferedAmount?.() ?? 0;
    },
    send: (data: string | ArrayBuffer | Uint8Array) => void socket.send(data),
    close: (code?: number, reason?: string) => socket.close(code, reason),
  });
}

/** The app's `Bun.serve` as Pairz's front: as `NodeFront`, from Bun's own request. */
export type BunFront = {
  secret: string;
  person(request: Request): string | undefined | Promise<string | undefined>;
  unit?(request: Request): string | undefined | Promise<string | undefined>;
  address?(request: Request): string | undefined;
};

/** What `Bun.serve` calls for Pairz: its `fetch` (undefined once upgraded), and `websocket`. */
export type BunAttached = {
  fetch(request: Request, server: BunServer): Promise<Response | undefined>;
  websocket: {
    open(ws: BunSocket): void;
    message(ws: BunSocket, data: string | Uint8Array): void;
    close(ws: BunSocket, code: number, reason: string): void;
  };
};

/**
 * A fetch handler as `Bun.serve`'s `fetch` and `websocket`: give both to the
 * app's own server (`Bun.serve({ fetch: …, websocket: pairz.websocket })`),
 * or call `pairz.fetch(request, server)` from the app's for Pairz's paths.
 */
export function toBun(fetch: Fetch, options: { front?: BunFront } = {}): BunAttached {
  const { front } = options;
  return {
    async fetch(request: Request, server: BunServer): Promise<Response | undefined> {
      const peer = server.requestIP?.(request)?.address;
      if (peer) setClientAddress(request, peer);
      // Through the front, a signed copy goes to Pairz; Bun upgrades its own request.
      let asked = request;
      if (front) {
        const [person, unit] = [await front.person(request), await front.unit?.(request)];
        const address = front.address?.(request) ?? peer;
        asked = await vouch(request, {
          secret: front.secret,
          person,
          ...(unit ? { unit } : {}),
          ...(address ? { address } : {}),
        });
      }
      const response = await fetch(asked);
      const decision = upgradeOf(response);
      if (!decision) return response.status === 101 ? routeSocket() : response;
      const protocol = decision.protocol ?? "";
      const holder = { socket: undefined as unknown, decision, protocol };
      const upgraded = server.upgrade(request, {
        data: holder,
        ...(protocol ? { headers: { "sec-websocket-protocol": protocol } } : {}),
      });
      if (!upgraded) {
        decision.cancel("invalid_upgrade");
        return new Response("Invalid WebSocket upgrade", { status: 400 });
      }
      return undefined;
    },
    websocket: {
      open(ws: BunSocket) {
        const holder = ws.data as unknown as {
          socket: unknown;
          decision: NonNullable<ReturnType<typeof upgradeOf>>;
          protocol: string;
        };
        const socket = webSocketOf(ws, holder.protocol);
        holder.socket = socket;
        try {
          holder.decision.attach(adaptWebSocket(socket as never), holder.protocol || undefined);
        } catch {
          holder.decision.cancel("connection_rejected");
          ws.close(4400, "connection_rejected");
        }
      },
      message(ws: BunSocket, data: string | Uint8Array) {
        const socket = ws.data.socket;
        const message = typeof data === "string"
          ? data
          : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
        socket?.dispatchEvent(new MessageEvent("message", { data: message }));
      },
      close(ws: BunSocket, code: number, reason: string) {
        const socket = ws.data.socket;
        if (!socket) return;
        socket.readyState = 3;
        socket.dispatchEvent(new CloseEvent("close", { code, reason, wasClean: true }));
      },
    },
  };
}
