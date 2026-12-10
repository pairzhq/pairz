/**
 * A test's client of a running app (`testClient(url)`): the app as its web
 * page drives it, with no browser and no DOM. It is the page's own code, not
 * a copy: it signs in by posting what the sign-in page posts (`post`), trades
 * the session's cookie for a ticket at `/connect` (`ticketFrom`), connects
 * over the app's socket (`connect`, the page's client), and runs Views here,
 * their reads from the app, as the page does. So what a test sends is what a
 * person's browser sends, and an end-to-end suite runs at the speed of the
 * protocol, not of a browser.
 *
 * Cookies are kept as a browser keeps them for one app: what each answer
 * sets is sent with every request after, and a cookie set to expire goes.
 * A POST says where it comes from (`Origin`: the app's own), as a page's
 * does. Redirects aren't followed, so no cookie set on the way is missed.
 *
 * ```ts
 * import { testClient } from "pairz/testing";
 * import { ordersWeb } from "#pairz/features/orders/web.ts";
 *
 * const ana = testClient(server.url, { features: [ordersWeb] });
 * try {
 *   await ana.signIn({ identifier: "ana", password: "a long password" });
 *   const open = ana.observe<number>("orders.count");
 *   await ana.call("order.place", { item: "tea" });
 *   await open.until((count) => count === 1);
 *   assert.equal(await ana.query("order.mine"), …);
 *   await ana.signOut();
 * } finally {
 *   await ana.close();
 * }
 * ```
 *
 * A server that signs in more often than a person would (a suite's every
 * test) runs in test mode, `createRuntime({ testMode: true })`.
 *
 * Its limits: it holds one app's cookies (paths and domains aren't told
 * apart); a sign-in that leaves the page (Google's) isn't one it makes; and
 * signing out ends that person's connections everywhere, as the page's
 * sign-out does: another client signed in as them connects again on its own.
 */
import { type Client, connect } from "../runtime/client.ts";
import type { Features, Observation, Viewer, ViewName } from "../runtime/mod.ts";
import type { AppName } from "../runtime/names.ts";
import { ticketFrom } from "../hosts/web/ticket.ts";
import { post, type SignedIn } from "../hosts/web/signin-post.ts";
import { shownOf, viewerOf } from "../hosts/web/session.ts";

/** How a test client connects to its app. */
export type TestClientOptions = {
  /**
   * The app's web front ends, as its page's code lists them (each feature's
   * `web.ts`): the Views `observe` runs here. None: it observes no Views.
   */
  features?: Features;
  /** What it calls the app with: the platform's `fetch` unless said. */
  fetch?: typeof fetch;
};

/**
 * How it signs in, as the sign-in page's forms do: with an identifier and a
 * password (password sign-in's, `POST /signin/password`), an email and a
 * password (email sign-in's, `/signin/email`), or a name, on this machine
 * (dev sign-in's, `/signin/dev`).
 */
export type SignInWith =
  | { identifier: string; password: string }
  | { email: string; password: string }
  | { name: string };

/** Who a test client is signed in as: a person by their id. */
export type TestActor = { kind: string; id: string };

/** A View observed by a test client, and a way to wait for what it shows. */
export type TestView<R = unknown> = Observation<R> & {
  /**
   * Resolves with what the View shows once `test` passes on it, now or after
   * a change; rejects after `ms` (5 000) with what it showed last.
   */
  until(test: (value: R) => boolean, ms?: number): Promise<R>;
};

export type TestClient = {
  /** Who it's signed in as; undefined before signing in and after signing out. */
  readonly actor: TestActor | undefined;
  /**
   * Signs in as the sign-in page does, keeps the session's cookie, and
   * connects as that person, as the page does once signed in. Signed in as
   * someone already, it leaves that connection first. Who it is now. A
   * refusal throws with the route's words and its code (`unauthorized`,
   * `too_many`…).
   */
  signIn(how: SignInWith): Promise<TestActor>;
  /**
   * Calls an Action as the person, as the page's handlers do. With `id`
   * (theirs alone), sent again it answers what the first did. With `in`,
   * where the page that calls is (a space).
   */
  call<R = unknown>(
    action: AppName<"actions">,
    input?: unknown,
    options?: { id?: string; in?: string },
  ): Promise<R>;
  /** Runs a named query as the person (`"order.mine"`: the collection's, then the query's name). */
  query<R = unknown>(name: AppName<"queries">, params?: unknown): Promise<R>;
  /**
   * Observes a View here, as the page does (its front end, from `features`):
   * its reads come from the app, and it runs again as they change. With
   * `in`, from a space's page. Close it when done; `close()` closes all.
   */
  observe<R = unknown>(view: ViewName, item?: unknown, options?: { in?: string }): TestView<R>;
  /** Collections as the person reads and writes them from the page (a plain save, a watch). */
  db: Client["db"];
  /**
   * A request to the app with the client's cookies, as the page's own
   * `fetch` sends it: a path is the app's (`/me`), a URL anyone's.
   */
  fetch(path: string, init?: RequestInit): Promise<Response>;
  /** Signs out as the page does (`POST /signout`): the session ends, and its cookie goes. */
  signOut(): Promise<void>;
  /** Leaves the app: its connection closes, and the Views it observes with it. */
  close(): Promise<void>;
};

/** How many times a ticket is asked for, the busy moments between waited out, before it fails. */
const TICKET_TRIES = 8;

/** What a View showed, briefly, for a test's failure. */
function shown(output: ReturnType<Observation["get"]>): string {
  if (output.status === "loading") return "nothing yet (loading)";
  if (output.status === "failed") {
    return `a failure: ${(output.error as Error)?.message ?? String(output.error)}`;
  }
  try {
    const text = JSON.stringify(output.value) ?? String(output.value);
    return text.length > 500 ? `${text.slice(0, 500)}…` : text;
  } catch {
    return String(output.value);
  }
}

/** Waits until an observed View shows what passes `test` (see `TestView.until`). */
function until<R>(observation: Observation<R>, test: (value: R) => boolean, ms = 5_000) {
  return new Promise<R>((resolve, reject) => {
    let stop = () => {};
    const timer = setTimeout(() => {
      stop();
      reject(
        new Error(`The View didn't show it in ${ms} ms: it shows ${shown(observation.get())}`),
      );
    }, ms);
    const check = () => {
      const now = observation.get();
      if (now.status !== "ready" || !test(now.value)) return;
      clearTimeout(timer);
      stop();
      resolve(now.value);
    };
    stop = observation.subscribe(check);
    check();
  });
}

/** A browser's cookies for one app: what its answers set, sent with each request after. */
function cookieJar() {
  const kept = new Map<string, string>();
  return {
    header: () => [...kept].map(([name, value]) => `${name}=${value}`).join("; "),
    keep(response: Response) {
      for (const line of response.headers.getSetCookie()) {
        const [pair, ...attributes] = line.split(";");
        const at = pair.indexOf("=");
        if (at < 1) continue;
        const name = pair.slice(0, at).trim();
        const expired = attributes.some((attribute) => {
          const [key, value = ""] = attribute.split("=").map((part) => part.trim());
          const what = key.toLowerCase();
          return (what === "max-age" && Number(value) <= 0) ||
            (what === "expires" && Date.parse(value) <= Date.now());
        });
        if (expired) kept.delete(name);
        else kept.set(name, pair.slice(at + 1).trim());
      }
    },
  };
}

/**
 * A client of the app at `url` (`http://127.0.0.1:8080`, or an org's
 * `…/o/acme`), as its web page is: see the module's header. It connects
 * once it signs in.
 */
export function testClient(url: string, options: TestClientOptions = {}): TestClient {
  const base = url.replace(/\/+$/, "");
  if (!/^https?:\/\//.test(base)) throw new Error("testClient takes the app's http(s) address");
  const { origin } = new URL(base);
  const platform = options.fetch ?? globalThis.fetch.bind(globalThis);
  const cookies = cookieJar();

  /** What the page's `fetch` sends from the app's page: its cookies, and on a POST its origin. */
  const send = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const target = input instanceof Request ? input.url : String(input);
    const headers = new Headers(init.headers);
    const cookie = cookies.header();
    if (cookie) headers.set("cookie", cookie);
    const method = (init.method ?? "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") headers.set("origin", origin);
    const response = await platform(target, { ...init, headers, redirect: "manual" });
    cookies.keep(response);
    return response;
  }) as typeof fetch;

  let client: Client | undefined;
  let actor: TestActor | undefined;
  let viewer: Viewer | undefined;
  const observing = new Set<Observation>();

  const connected = (): Client => {
    if (!client) throw new Error("Sign in first: the client isn't connected");
    return client;
  };

  /** Leaves the connection it has, if any. */
  const leave = async () => {
    for (const observation of observing) observation.close();
    observing.clear();
    const was = client;
    client = undefined;
    actor = undefined;
    viewer = undefined;
    await was?.close();
  };

  /** Connects as whoever the cookie is, as the page does once it's signed in. */
  const enter = async (): Promise<TestActor> => {
    const first = await ticketFrom(base, send, TICKET_TRIES);
    if (!first) throw new Error("Signed in, but /connect says this client is nobody (401)");
    // Their name and email, as the page shows them to Views (`ctx.viewer`).
    const me = first.actor.kind === "person" ? await shownOf(base, send) : {};
    let fresh: string | undefined = first.ticket;
    const made = connect({
      transport: {
        type: "websocket",
        config: { url: `${base.replace(/^http/, "ws")}/oxian`, allowInsecureLoopback: true },
      },
      // The first connection takes the ticket in hand; a new one asks again.
      ticket: async () => {
        const kept = fresh;
        fresh = undefined;
        const next = kept ?? (await ticketFrom(base, send, TICKET_TRIES))?.ticket;
        if (!next) throw new Error("Signed out");
        return next;
      },
      features: options.features ?? [],
    });
    try {
      await made.ready;
    } catch (error) {
      await made.close().catch(() => {});
      throw error;
    }
    client = made;
    actor = first.actor;
    viewer = viewerOf(first.actor, me);
    return first.actor;
  };

  return {
    get actor() {
      return actor;
    },
    async signIn(how) {
      await leave();
      // The sign-in page posts at the site's root, as each form does.
      const [path, body] = "identifier" in how
        ? ["/signin/password", { identifier: how.identifier, password: how.password }]
        : "email" in how
        ? ["/signin/email", { email: how.email, password: how.password }]
        : ["/signin/dev", { name: how.name }];
      await post<SignedIn>(`${origin}${path}`, body, send);
      return await enter();
    },
    call: async (action, input, callOptions) => await connected().call(action, input, callOptions),
    query: async (name, params) => {
      const dot = name.lastIndexOf(".");
      return await connected().db.collection(name.slice(0, dot) as never)
        .query(name.slice(dot + 1) as never, params);
    },
    observe<R>(view: ViewName, item: unknown = {}, observeOptions: { in?: string } = {}) {
      const observation = connected().observe<R>(view, item, {
        ...(viewer ? { viewer } : {}),
        ...(observeOptions.in !== undefined && actor
          ? { actor: { ...actor, in: observeOptions.in } }
          : {}),
      });
      observing.add(observation as Observation);
      const close = observation.close.bind(observation);
      return Object.assign(observation, {
        close: () => {
          observing.delete(observation as Observation);
          close();
        },
        until: (test: (value: R) => boolean, ms?: number) => until(observation, test, ms),
      });
    },
    db: { collection: (name) => connected().db.collection(name) },
    fetch: (path, init) => send(/^https?:\/\//.test(path) ? path : `${base}${path}`, init),
    async signOut() {
      await leave();
      // As the page's sign-out: at the site's root.
      const response = await send(`${origin}/signout`, { method: "POST" });
      await response.body?.cancel();
      if (!response.ok) throw new Error(`Signing out: /signout answered ${response.status}`);
    },
    close: leave,
  };
}
