/**
 * The site a request is for, and whether another site sent it: what
 * `runtime.fetch` decides once, before it dispatches anything.
 *
 * - **The front.** An app behind a front of its own (a Cloudflare worker)
 *   reaches the runtime at an internal address. The front vouches for a
 *   request with its secret (`x-pairz-front`, or the header it had before
 *   1.0, through 1.x), the same secret it gives
 *   callers' addresses with (`resources.caller.front`, see caller.ts); then
 *   the host it forwards (`x-forwarded-host`) is the request's. Without the
 *   secret, forwarded headers are anyone's, and ignored. Routes see the
 *   request without the front's header: what it said stays with the request
 *   (`frontOf`, which `vouched` and `callerFrom` read), and a route making a
 *   request from it keeps it with `carryFrom`; one passing a request on to
 *   another host drops it.
 * - **The site** (`siteOf`): the address as the browser asked for it, on the
 *   host the front says. Routes match it, and cookies are named and secured
 *   by it.
 * - **The app's own hosts** (`resources.hosts`, patterns: `app.example.com`,
 *   `*.run.app`): when the app names them, a request to any other host is
 *   answered only by routes that take its host (a preview's, or `*` for
 *   every other host: the hosts a directory's orgs claimed), never by the
 *   app's paths; and the app's own are never a host route's. Unnamed, every
 *   host is the app's, but a host route still takes the hosts it names (a
 *   preview's), and one for every other host (`*`) takes none.
 * - **Other sites** (`crossSite`): a browser says where a request comes from
 *   (`Origin` on every POST, `Sec-Fetch-Site`). A request that may change
 *   something (anything but GET, HEAD, OPTIONS and QUERY), sent from a page
 *   of another site, is refused unless it carries its own credential
 *   (`Authorization`, which no other site can make a browser send). So
 *   another site can't make its visitors arrive here, sign them in as
 *   someone it chose, or act with their cookies. Webhooks (Meta, Twilio,
 *   Stripe) send no `Origin`, and pass.
 */
import { carry, clientAddress, loopbackAddress } from "./address.ts";
import { UNIT_ID } from "./units.ts";

/** The header the app's front carries its secret in. */
export const FRONT = "x-pairz-front";
/**
 * The one it had before 1.0, taken too through 1.x, so a front moves to the
 * new one once the app runs 1.0, with no request turned away meanwhile. Any
 * route passing a request on drops both (`FRONTS`).
 */
export const FRONT_BEFORE = "x-copilotz-front"; // legacy name: the front's header before 1.0
export const FRONTS: readonly string[] = [FRONT, FRONT_BEFORE];

/**
 * The header a front signs the person a request is for in (`vouch`):
 * believed only where the app lets its front sign people in
 * (`caller.signIn`), on a request carrying its secret, signed for the unit
 * it reaches and not yet expired (see fetch.ts). Routes never see it.
 */
export const PERSON = "x-pairz-person";

/** An id a front may sign: letters, digits, `_`, `-` and `.`, 128 at most. */
export const FRONT_PERSON = /^[A-Za-z0-9_.-]{1,128}$/;

/** How long a front's signature lasts unless `vouch` says (60 s), and at most (10 minutes). */
const SIGNED_MS = 60_000;
const SIGNED_MOST_MS = 600_000;

const encoder = new TextEncoder();

/** An HMAC-SHA256 key of these bytes. */
const hmacKey = (bytes: Uint8Array<ArrayBuffer>) =>
  crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

/** Signing keys by secret: each derived from it, so the secret itself signs no one. */
const keys = new Map<string, Promise<CryptoKey>>();
const signingKey = (secret: string) => {
  let key = keys.get(secret);
  if (!key) {
    key = hmacKey(encoder.encode(secret))
      .then((base) => crypto.subtle.sign("HMAC", base, encoder.encode("pairz-person")))
      .then((derived) => hmacKey(new Uint8Array(derived)));
    if (keys.size > 16) keys.delete(keys.keys().next().value!);
    keys.set(secret, key);
  }
  return key;
};

/** What a front signs, HMAC-SHA256 under the key derived from its secret, base64url. */
async function signed(secret: string, person: string, unit: string, until: number) {
  const mac = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      await signingKey(secret),
      encoder.encode(`pairz-person\n${person}\n${unit}\n${until}`),
    ),
  );
  return btoa(String.fromCharCode(...mac)).replaceAll("+", "-").replaceAll("/", "_")
    .replace(/=+$/, "");
}

/** What a client may say of where a request came from: a front says it itself. */
const FORWARDING =
  /^(?:forwarded|via|x-forwarded-.+|x-real-ip|x-client-ip|x-cluster-client-ip|true-client-ip|cf-connecting-ip|fastly-client-ip)$/i;

/**
 * A request as the app's front says it: its secret, the person it's for (or
 * none), signed for one unit (`unit`: its id, as the app's own session says
 * it; "" for an app of one runtime, never one of a pool) for `ttl` ms, and
 * where it came from (`address`, in `x-forwarded-for`: read it with
 * `caller: { header: "x-forwarded-for", hops: 1 }`). Whatever the client
 * sent under these headers, or said of where it came from (`forwarded`,
 * `x-forwarded-*`…), goes. For the front's own code (a proxy, the app's own
 * server), never a browser's.
 */
export async function vouch(
  request: Request,
  front: { secret: string; person?: string; unit?: string; ttl?: number; address?: string },
): Promise<Request> {
  const headers = new Headers();
  for (const [name, value] of request.headers) {
    if (!FORWARDING.test(name) && !FRONTS.includes(name) && name !== PERSON) {
      headers.append(name, value);
    }
  }
  headers.set(FRONT, front.secret);
  if (front.address) headers.set("x-forwarded-for", front.address);
  if (front.person) {
    if (!FRONT_PERSON.test(front.person)) {
      throw new Error(`vouch: a person's id is letters, digits, _, - and . (128 at most)`);
    }
    const unit = front.unit ?? "";
    if (unit && !UNIT_ID.test(unit)) {
      throw new Error(`vouch: a unit's id is letters, digits, _, - and . (128 at most)`);
    }
    const until = Date.now() + Math.min(front.ttl ?? SIGNED_MS, SIGNED_MOST_MS);
    const mac = await signed(front.secret, front.person, unit, until);
    headers.set(PERSON, `${front.person};${unit};${until};${mac}`);
  }
  return carry(new Request(request, { headers }), request);
}

/**
 * The person a front signed a request for, if the signature is the
 * secret's, for this unit (`unit`: its id, "" for none), and not expired:
 * their id, and until when the front's word holds. Anything else: none.
 */
export async function signedPerson(
  request: Request,
  secret: string,
  unit: string,
): Promise<{ person: string; until: number } | undefined> {
  const [person, said, at, mac, more] = (request.headers.get(PERSON) ?? "").split(";");
  const until = Number(at);
  const now = Date.now();
  if (more !== undefined || !mac || said !== unit || !FRONT_PERSON.test(person)) return undefined;
  if (!Number.isSafeInteger(until) || until < now || until > now + SIGNED_MOST_MS) return undefined;
  return same(mac, await signed(secret, person, unit, until)) ? { person, until } : undefined;
}

/** The id a person a front signed in has: in a namespace of its own, `front:<id>`. */
export const frontId = (person: string): string => `front:${person}`;

/** Whether an actor is a person a front signed in (`front:<id>`): never one Pairz signed in. */
export const throughFront = (actor: { kind: string; id: string }): boolean =>
  actor.kind === "person" && actor.id.startsWith("front:");

/** What the front said on requests the runtime took its header off (routes see these). */
const fronted = new WeakMap<Request, string>();

/**
 * What the front said its secret is: under its header, or under the one
 * before 1.0; on a request routes see, what it said before the runtime took
 * the header off.
 */
export const frontOf = (request: Request): string | null =>
  request.headers.get(FRONT) ?? request.headers.get(FRONT_BEFORE) ?? fronted.get(request) ?? null;

/**
 * Whether a front's header came with a request, its secret right or not:
 * routes see it as this, never as the header (dev sign-in refuses such).
 */
export const hasFront = (request: Request): boolean => frontOf(request) !== null;

/**
 * Headers a proxy adds to say whom it forwards for, or that it did:
 * `forwarded`, `via`, any `x-forwarded-*`, the client-address headers
 * fronts set (`x-real-ip`, `x-client-ip`, `x-cluster-client-ip`,
 * `cf-connecting-ip`, `true-client-ip`, `fastly-client-ip`), Cloudflare's
 * `cf-ray`, and the app's own front's (`x-pairz-front`).
 */
const PROXIED =
  /^(?:forwarded|via|x-forwarded-.+|x-real-ip|x-client-ip|x-cluster-client-ip|cf-connecting-ip|cf-ray|true-client-ip|fastly-client-ip|x-pairz-front)$/;

/** Whether a request says a proxy forwarded it (see `PROXIED`), or came through a front. */
export const forwarded = (request: Request): boolean =>
  hasFront(request) ||
  [...request.headers.keys()].some((name) => PROXIED.test(name.toLowerCase()));

/**
 * Whether a request is this machine's, to this machine: what dev sign-in
 * answers, and all a runtime in test mode answers. The socket it came on is
 * loopback (its client address, as the listener saw it), and so is the host
 * it's for (the site the browser asked for), and nothing says a proxy
 * forwarded it (`forwarded`): one on this machine reaches the app over
 * loopback, and may rewrite `Host` to the app's own. No header makes it so
 * (`Host: localhost` from elsewhere isn't), nor does a page another site
 * served whose name now points here; a request whose address nobody set is
 * from nowhere known, never here. A proxy that says nothing of whom it
 * forwards for (nginx's `proxy_pass` as it comes) can't be told from this
 * machine: what goes by this refuses to start where the app's `links`
 * origin is public.
 */
export function fromHere(request: Request): boolean {
  if (!loopbackAddress(clientAddress(request))) return false;
  if (forwarded(request)) return false;
  return loopback(new URL(request.url).hostname);
}

/** Whether a request carries a front's header, for the runtime to take off. */
export const carriesFront = (request: Request): boolean =>
  FRONTS.some((name) => request.headers.has(name));

/**
 * A request made from another keeps where it came from: its address (as the
 * socket said it) and its front's word, which routes never see as a header.
 * For a route making a request on someone's behalf. Returns `to`.
 */
export function carryFrom(to: Request, from: Request): Request {
  const said = frontOf(from);
  if (said !== null && !to.headers.has(FRONT) && !to.headers.has(FRONT_BEFORE)) {
    fronted.set(to, said);
  }
  return carry(to, from);
}

/** Whether two strings are the same, taking as long whatever their first difference. */
const same = (a: string, b: string) => {
  let differ = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    differ |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return differ === 0;
};

/** Whether the front vouches for a request: it carries the front's secret. */
export const vouched = (request: Request, secret: string | undefined): boolean => {
  const said = frontOf(request);
  return !!secret && said !== null && same(said, secret);
};

/**
 * The address a request is for, as its browser asked for it: its URL, on
 * the host the front says when the front vouches for it. A front's request
 * is for a public host, though it reaches the app at a private address.
 */
export function siteOf(request: Request, secret: string | undefined): URL {
  const url = new URL(request.url);
  const host = vouched(request, secret)
    ? request.headers.get("x-forwarded-host")?.split(",")[0].trim().toLowerCase()
    : undefined;
  if (!host || host === url.host) return url;
  try {
    const said = new URL(`http://${host}`);
    url.hostname = said.hostname;
    url.port = said.port;
  } catch {
    // Not a host at all: the front's word is no one's.
  }
  return url;
}

/**
 * The `hosts` resource: the app's own hosts, an entry each (a pattern, see
 * `hostMatches`): `{ "app.example.com": true, "*.run.app": true }`. A later
 * feature adds one, or takes one away with `null`, as with any resource.
 */
export type HostsSettings = Record<string, true>;

/** A host pattern: a host (and maybe a port), or `*` then the rest of one (`*.run.app`). */
const HOST = /^\*?[a-z0-9.-]+(:\d{1,5})?$/;

const HOSTS_EXAMPLE = '{ "app.example.com": true, "*.run.app": true }';

/** What's wrong with the app's `hosts` resource, if anything (checked at start). */
export function hostsProblem(hosts: unknown): string | undefined {
  if (hosts === undefined) return undefined;
  if (
    typeof hosts !== "object" || hosts === null || Array.isArray(hosts) ||
    !Object.keys(hosts).length
  ) {
    return `hosts names the app's own hosts, an entry each: ${HOSTS_EXAMPLE}`;
  }
  for (const [pattern, own] of Object.entries(hosts)) {
    if (own !== true) {
      return `hosts: "${pattern}" is true, one of the app's own hosts (not ${
        JSON.stringify(own)
      }): ${HOSTS_EXAMPLE}`;
    }
    if (!HOST.test(pattern)) {
      return `hosts: "${pattern}" isn't a host (app.example.com), nor * and the rest of one (*.run.app)`;
    }
  }
  return undefined;
}

/**
 * Whether a host matches a pattern: exactly, or `*<suffix>` for any one
 * first label then the suffix (`*.run.app`: `x.run.app`, not `a.b.run.app`).
 * Without a port in the pattern, the host's is ignored. Case doesn't matter.
 */
export function hostMatches(pattern: string, host: string): boolean {
  const wanted = pattern.toLowerCase();
  const plain = host.toLowerCase().replace(/\.$/, "");
  const asked = /:\d+$/.test(wanted) ? plain : plain.replace(/:\d+$/, "");
  if (!wanted.startsWith("*")) return asked === wanted;
  const suffix = wanted.slice(1);
  const first = asked.slice(0, asked.length - suffix.length);
  return asked.endsWith(suffix) && first.length > 0 && !first.includes(".");
}

/**
 * Whether a host is the app's own, as its `hosts` resource names them:
 * undefined when it names none (every host is then the app's).
 */
export function ownHost(hosts: unknown, host: string): boolean | undefined {
  if (!hosts || typeof hosts !== "object") return undefined;
  return Object.keys(hosts).some((pattern) => hostMatches(pattern, host));
}

/**
 * Whether a host name is this machine's own: `localhost` and any name under
 * it (`acme.localhost`, which browsers send here, RFC 6761), 127.0.0.0/8,
 * `::1`. So one app tried by host on one machine (a brand each) is at home
 * on each.
 */
export const loopback = (hostname: string): boolean => {
  const name = hostname.toLowerCase().replace(/\.$/, "");
  return name === "localhost" || name.endsWith(".localhost") || loopbackAddress(hostname);
};

/**
 * Whether a host name is this machine's or one on its network: loopback, a
 * private or link-local address (10/8, 172.16/12, 192.168/16, 169.254/16,
 * fc00::/7, fe80::/10), or a `.local` name. Plain http there is a LAN's.
 */
export function nearby(hostname: string): boolean {
  const name = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (loopback(name) || name.endsWith(".local")) return true;
  const four = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(name);
  if (four) {
    const [a, b] = [Number(four[1]), Number(four[2])];
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 169 && b === 254);
  }
  if (!name.includes(":")) return false;
  const first = parseInt(name.split(":")[0] || "0", 16);
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80;
}

/**
 * Methods that change nothing, which any site may send. QUERY is HTTP's safe
 * read with a body: a page sends one to another site only after a preflight,
 * and never with its cookies unless that site's answer lets it.
 */
const SAFE = new Set(["GET", "HEAD", "OPTIONS", "QUERY"]);

/**
 * Whether a request is another site's, and refused: it may change something
 * (not GET, HEAD, OPTIONS or QUERY), carries no `Authorization`, and its browser
 * says it comes from elsewhere: `Sec-Fetch-Site` other than `same-origin`
 * (or `none`, typed by the person), or an `Origin` that isn't `site`'s host
 * over https (http only to this machine or one on its network). A sibling
 * host under the same domain is another site. Without either header, it's
 * not a browser's (or an old one's), and nothing a page does can send it.
 */
export function crossSite(request: Request, site: URL): boolean {
  if (SAFE.has(request.method) || request.headers.has("authorization")) return false;
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin" && fetchSite !== "none") return true;
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  let from: URL;
  try {
    from = new URL(origin);
  } catch {
    return true;
  }
  if (from.origin !== origin) return true;
  if (from.protocol !== "https:" && !(from.protocol === "http:" && nearby(from.hostname))) {
    return true;
  }
  return from.host !== site.host;
}
