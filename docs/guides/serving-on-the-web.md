---
title: "Serving on the web"
description: "The runtime answers HTTP itself: runtime.fetch, features' routes and who, the page on Node and in the browser, sign-in and its page's words, and apps with no page at all."
section: Guides
order: 1
---

# Serving on the web

The runtime answers HTTP itself, so a host only listens and calls it.

## One fetch handler

`runtime.fetch(request)` takes a web-standard `Request` and returns a `Response`, for every request
the app gets. A host knows none of the app's features:

```ts
Deno.serve({ port: 8080 }, runtime.fetch); // Deno
const server = await listen(runtime.fetch, { port: 8080 }); // Node and Bun: pairz/web/node
```

On Cloudflare Workers the owner lives in a Durable Object, through `pairz/workers` (see
[On Cloudflare Workers](#on-cloudflare-workers)). A store has one owner, and a Worker runs in many
isolates, so `export default { fetch: runtime.fetch }` alone would start an owner in each.

What it answers comes from the app's features. The same call serves a signed-in workspace, a public
site where visitors chat with an agent, or a WhatsApp app with no page at all:

| Part                                                       | Comes from                                                                                   |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `POST /connect`, the socket (`/oxian`), `/api/`, `/health` | the runtime itself                                                                           |
| Webhooks, APIs, sockets of their own                       | features' `routes`                                                                           |
| Who a request is (if nobody says, it's anonymous)          | features' `who`: identity's sessions, the api feature's keys, site visitors                  |
| The page and its code (without it, there's no page)        | the page feature (`webPage`) and the `page` resource                                         |
| Signing in and out (without them, nobody signs in)         | `googleSignIn`, `emailSignIn`, `passwordSignIn`, `devSignIn` (this machine), `POST /signout` |

A runtime whose store another process opened has stopped serving, and every request gets a 503 with
`retry-after` (see [One instance per store](../architecture/topology.md#one-instance-per-store)).
`listen`, serving `runtime.fetch` itself, then exits the process with code 1, so the platform starts
it again. With `Deno.serve`, add `runtime.lost.then(() => Deno.exit(1))`.

## Routes

A route is a plain function on a feature, keyed by a URL pattern. Routes deal with HTTP, and Actions
do the work, given plain data:

```ts
import { defineAction, defineFeature, type Route } from "pairz";

const ping: Route = async (request, { runtime }) => {
  if (request.method !== "POST") return new Response("Only POST", { status: 405 });
  return Response.json(await runtime.call("relay.ping", { body: await request.text() }));
};

const relay = defineFeature({
  name: "relay",
  actions: {
    "relay.ping": defineAction({
      input: { type: "object", properties: { body: { type: "string" } } },
      run: (_ctx, input) => ({ pong: input.body ?? null }),
    }),
  },
  routes: { "/hooks/ping": ping },
});
```

A route gets the request as the browser sent it, on the site it asked for. The app's base is taken
off its path: under an org's `/o/acme`, the path `/o/acme/x` is `/x`. The base is the one a router
in front set on the request (see [many stores behind one address](many-stores.md)), else the
`page.base` resource.

Beside the request, a route gets 6 things:

- `runtime`, the runtime as trusted code. What it calls runs as the system, or as the actor it
  names.
- `actor`, who the request is.
- `params`, the pattern's parameters: `/hooks/whatsapp/:name` gives `params.name`.
- `base`, the path the app is under for this request (`/o/acme`), or `""` at the root.
- `cookies`, the request's cookies, and the route's to set and clear.
- `upgrade`, which takes the request's WebSocket (see [Apps without a page](#apps-without-a-page)).

What a route throws is answered by its code: `invalid` is a 400, `unauthorized` a 401, `forbidden` a
403, `not_found` a 404 and `too_many` a 429. Anything else is a 500.

Patterns are matched in a fixed order. The more specific pattern comes first, and the catch-all `/*`
comes last. A later feature's route replaces an earlier one with the same pattern, and `null`
removes it.

A key can also be a whole URL pattern with a host, such as a preview's. It then takes every request
to the hosts it matches, whatever the path.

No route may take `/connect`, `/oxian` or anything under `/api`. Those are the runtime's.

## Who a request is

Each feature may have a `who`: a function from the request to an actor, or nothing, so the next
feature can say. The runtime asks each in the order the app lists them, once per request. If none
answers, the request is anonymous, `{ kind: "anonymous", id: "" }`.

What a `who` queries is kept for 5 seconds, so a page's burst of requests asks once.

Apps rarely write one. Identity, the api feature and the site chat each have theirs. Identity's is
the whole of it:

```ts
who: (_request, { cookies, query }) => {
  const secret = cookies.get("session");
  return secret ? query("credential.actor", { secret }) : null;
},
```

## Cookies

The runtime names and sets cookies. A route sets and clears its credential's cookie through
`ctx.cookies`: `get(name)`, `set(name, secret, { days, sameSite })` and `clear(name)`. No feature
writes `Set-Cookie` itself.

Every cookie is `HttpOnly`, on the whole site (`Path=/`), and never has a `Domain`. Over https it's
`Secure` and named `__Host-<name>`, so no other host under the domain, such as a preview's, can set
one in its place. Only over plain http to this machine (`localhost`, or a name under it such as
`acme.localhost`), or to one on its network (a private address, a `.local` name), does it keep its
plain name.

A cookie is `SameSite=Lax` unless its feature asks for `Strict`, as a site visitor's does. A
response that sets one is never cached.

The app renames cookies with a `cookies` resource, such as
`{ names: { session: "dir" }, suffix: "_acme" }`. That's how runtimes that share a host keep theirs
apart.

## How the page connects

The page trades its cookie for a one-time ticket at `POST /connect`. It then talks to the owner over
its socket, `/oxian`, as an untrusted worker bound to that actor, under the access rules.

The page also says where it is. A space's page, `/space/<id>`, is in that space. Any other page is
where the person works: the space `start` gave, or the one `?in=` names. What its Views call is done
there, as the work's `in`. Code of the page's own says it with `client.call(…, { in })`.

The page says it, and nothing proves it. It's what the record shows, and where the work a call sets
going is. A person's own reach isn't narrowed by it: they reach what they reach from any page. An
agent's turn works where its chat is, which the turn reads itself, so a page can't move what an
agent reaches.

Requests from other sites are refused. A request that may change something (anything but GET, HEAD
and OPTIONS), sent by another site's page, without an `Authorization` header, gets a 403. The
browser's `Origin` or `Sec-Fetch-Site` header says where it came from. So another site can't sign
its visitors in, or act with their cookies. Webhooks send no `Origin`, and pass. A route marked
`crossOrigin: true` checks `Origin` itself instead, and reads no session cookie (its `actor` is
anonymous): a protocol route with no cookies, such as MCP's, answers the origins it chooses. Over
plain http, only this machine's pages and its network's are the app's own: `localhost`, any name
under it (browsers send `*.localhost` here, so `http://acme.localhost:8100` tries one brand of an
app by its host), loopback and private addresses, and `.local` names.

Behind a front of the app's own, such as a Cloudflare worker, the `caller` resource's `front` secret
says which requests the front vouches for. The host it forwards (`x-forwarded-host`) is then the
request's. Where the app lets it (`caller.signIn: true`), the front may also sign people in: a
request it signed with `vouch` (the person, the unit and an expiry, under its secret) is that
person, `front:<id>`, for routes, REST and `/connect`, with no sign-in of Pairz's own. An unsigned,
forged or expired header is ignored and taken off. See
[sign-in through the app's front](inside-an-app.md#sign-in-through-the-apps-front).

## A web app on Node

The server composes the app's features with the page feature, and listens:

```ts
// server.ts
import process from "node:process";
import { createRuntime, defineFeature } from "pairz";
import { memoryStore } from "pairz/stores/memory";
import { devSignIn } from "pairz/features/dev-sign-in";
import { webPage } from "pairz/web/server";
import { themeOf } from "pairz/web/theme";
import { bundle, listen } from "pairz/web/node";
import { features } from "./app.ts"; // models, chat, access, … and the app's own

// This machine alone, unless HOST says (0.0.0.0: everyone's).
const hostname = process.env.HOST ?? "127.0.0.1";
const runtime = await createRuntime({
  store: memoryStore(),
  features: [
    ...features,
    // Sign in by name: only from this machine (off where the links origin is public).
    devSignIn,
    webPage,
    defineFeature({
      name: "page",
      resources: {
        // The browser's code, bundled once, on the page's first request.
        page: { title: "Notes", code: () => bundle(new URL("./browser.tsx", import.meta.url)) },
        theme: themeOf([]), // Pairz's look; a brand passes the features that set its theme
      },
    }),
  ],
});
const server = await listen(runtime.fetch, { hostname, port: 8080 });
console.log(`${server.url}`);
// A deploy's SIGTERM: stop listening, give running turns a while, close the runtime.
process.once("SIGTERM", async () => {
  await server.shutdown();
  await runtime.close({ drain: 8_000 });
});
```

The browser's code runs the web host with the front ends it shows:

```tsx
// browser.tsx
import { web } from "pairz/web";
import { webShell } from "pairz/features/web-shell";
import { chatWeb } from "pairz/features/chat/web";
import { memoryWeb } from "pairz/features/memory/web";
import { teamWeb } from "@pairz/team/web";
import { spacesWeb } from "pairz/features/spaces/web";

await web({
  root: document.getElementById("app")!,
  features: [webShell, chatWeb, spacesWeb, teamWeb, memoryWeb],
  start: async (client) => ({
    space: (await client.call<{ space: string }>("space.personal", {})).space,
  }),
});
```

On Node, `bundle` needs `esbuild` installed beside Pairz, and the front ends' types need
`@types/react`.

The page feature serves 4 kinds of things:

- the code under `/app/`, split where it imports lazily (math, a terminal);
- the app's own files under `/assets/` (`page.assets`);
- the manifest and the service worker;
- the page itself, for any other GET a browser navigates to.

Its `page` resource is `{ code, title?, lang?, assets?, base? }`. `code` is the bundle, or a
function that bundles it once, so remote executors never hold it. `base` is where the app is under
its host when no router says, such as a proxy's prefix.

`listen` serves any fetch handler with Node's HTTP server, through Oxian's Node adapter, sockets
included. It tells the runtime the address each request came from. Bun runs it too.

On Deno, `Deno.serve({ hostname, port }, runtime.fetch)` is the whole host, and `deno bundle` makes
the code, as `examples/terminal-agent/web.ts` does. The Node example is `examples/web-node/`, run
with `node examples/web-node/server.ts`.

## On Cloudflare Workers

On Workers, the owner lives in a Durable Object, and the Worker sends it the requests. That's
`pairz/workers`:

- `unitObject` is the Durable Object class. It runs one unit's runtime, with its store on the
  object's own SQLite (`durableStore`, from `pairz/stores/durable`) and its timers on the object's
  alarm.
- `unitWorker` is the Worker. It sends each request to its unit's object, by the same `unitOf` as a
  pool of runtimes, and one unit for the whole app is `unitOf: () => "app"`.

workerd can't bundle while it serves, so the page's code is built ahead:
`pairz bundle browser.tsx --out dist/page.json` writes what `page.code` takes, and the Worker
imports it. Blobs go to R2 (`r2Blobs`, from `pairz/blobs/r2`).

`wrangler dev` runs it on this machine with no account, and `examples/workers` is such an app.
[Many stores behind one address](many-stores.md#a-durable-object-each-on-cloudflare-workers) has the
code, its `wrangler.jsonc`, and what's different there.

## Signing in

Each way to sign in is a feature. Add the ones the app uses.

- **By name, on this machine** (`devSignIn`). It's for trying an app out. The socket's address and
  the host must both be this machine's (`localhost`, a name under it, or a loopback address), with
  no header a proxy adds. In an app whose `links` origin is public it's off: its route answers 404,
  and the app says so at start. Online, keep the `links` secret (32 bytes or more) the same across
  restarts: MCP's conversations are named with it, and a new one starts them over (unless the old
  one stays, as `links.previous`).
- **With Google** (`googleSignIn`). Give the `google` resource your OAuth `clientId`, and the page
  shows Google's button.
- **With an email and a password** (`emailSignIn`). It needs `email`, which says how mail goes, and
  the `links` resource. The page shows its form, and its screens for making an account, the code, a
  new password and an invitation's link. With `signInByCode: true`, people may sign in with a code
  sent to their address instead, with no password: the page offers "Email me a code instead".
- **With a username and a password** (`passwordSignIn`). For staff and back-office apps, whose
  accounts an admin or an import makes: nobody signs up, and there's no email to reset by. The
  identifier is anything the app chooses (a username, a badge number, a CPF). The page shows its
  form, or, beside email sign-in, a link to it.

When someone signs in by an email a person already has, such as a person who moved in from another
app under an id of their own, they sign in as that person, as they are.

Email sign-in, with Resend sending the mail:

```ts
features: [
  ...features,
  email,
  emailSignIn,
  defineFeature({
    name: "app",
    resources: {
      links: { origin: "https://app.example.com", secret: process.env.LINKS_SECRET },
      email: {
        adapter: "resend",
        from: "App <noreply@example.com>",
        apiKey: process.env.RESEND_API_KEY,
      },
      // On a laptop: email: { adapter: "console" } writes each message to the log.
    },
  }),
];
```

Email goes through Resend (`adapter: "resend"`), a mail server (`adapter: "smtp"`), a sendmail
program (`adapter: "sendmail"`, with `sendmail: { path?, args?, timeout? }`: the message goes on its
stdin, never through a shell), or, on a laptop, the log (`adapter: "console"`). The `smtp` adapter
speaks over `node:net` and `node:tls`, so it runs on Node, Deno and Bun, not on workerd. It moves to
TLS before it says anything: from the start with `secure: true` (port 465), else with STARTTLS (port
587), and it refuses a server that doesn't offer STARTTLS unless `starttls: false` says it's one on
this machine:

```ts
email: {
  adapter: "smtp",
  from: "Loja <loja@example.com>",
  smtp: { host: "smtp.example.com", user: "loja", password: process.env.SMTP_PASSWORD },
},
```

Trusted code sends its own mail with `email.send`, from the app's `from` or another address the
`email` resource's `senders` allow, with where replies go and files in base64 (10 MiB in all):

```ts
await ctx.call("email.send", {
  to: customer.email,
  from: "Billing <billing@example.com>", // listed in email.senders
  replyTo: "help@example.com",
  subject: `Your invoice ${invoice.number}`,
  text: "Your invoice is attached.",
  attachments: [{ filename: `${invoice.number}.pdf`, content: pdfBase64 }],
});
```

A file with an `id` is inline: the HTML points to it as `cid:logo` (`<img src="cid:logo">`), so a
big logo needn't be a data URL in the 500,000 characters of `html`. It needs `html`, and goes as a
`multipart/related` part with a `Content-ID`. `mime` (exported by the email feature) writes a
message's source, for an adapter of your own.

```ts
attachments: [{ filename: "logo.png", content: logoBase64, id: "logo" }],
```

Accounts by username are trusted code's. An admin's screen calls `password.set` through an Action of
the app's that says who may, and an import brings people with the hashes another app kept (bcrypt's
`$2a$`, `$2b$` and `$2y$` too: hashed again Pairz's way at the first sign-in), all or nothing
([Importing existing users](#importing-existing-users)). `email.import` takes them as well:

```ts
features: [
  ...features,
  passwordSignIn,
  defineFeature({
    name: "app",
    // A CPF typed with its dots and dash is the same CPF.
    resources: { passwordSignIn: { ignore: ".-/" } },
  }),
];

// An Action of the app's, for whoever it lets manage staff.
await ctx.call("password.set", {
  person: employee._id,
  identifier: employee.username,
  password: input.password, // optional: 8 characters at least; a new one ends their sessions
  name: employee.name,
});
// A migration, as the system.
await runtime.call("password.import", { person: "emp-7", identifier: "ana", hash: row.password });
```

A person signed in changes their own with `POST /signin/password/change` `{ password, new }`.
`password.remove` `{ person }` takes an account away, and ends its sessions.

Signing out is `POST /signout`. It ends the session, disconnects its browsers and clears the cookie.

## Importing existing users

An app that replaces another brings its people: who they are, what they are there (an employee, a
customer, a supplier, an admin) and the passwords they sign in with. Bring them in one Action of the
app's with `transaction: true`, so they all come or none does. Identity's Actions are atomic: called
in it, they join its transaction, and so do the app's own writes.

- **Who they are:** `person.set` `{ person, name?, email? }`, under the id the app gives them (the
  old system's, often).
- **How they sign in:** `password.import` `{ person, identifier, hash, name?, at? }`, by username,
  with the hash the old system kept; `email.import` `{ person, email, hash, name?, at? }`, by email,
  confirmed. `password.set` `{ person, identifier, password? }` makes an account with a new
  password, or none yet.
- **Their roles:** `org.join` `{ person, role? }` lets them into the org as an `owner`, `admin`,
  `finance`, `member` or `guest`; `member.set`, called as the system, seats them in a space with a
  role. What they are in the app (an employee, a customer) is the app's own records, written with
  `ctx.db` in the same transaction.

```ts
// features/people/actions/people.import.ts
import { defineAction, inPerson } from "pairz";
import { must, ORG } from "pairz/features/spaces/contract";

type Legacy = {
  id: string; // their id in the old system, kept as theirs here
  name: string;
  email?: string;
  username: string;
  hash: string; // as the old system kept it
  roles: ("employee" | "customer" | "supplier")[];
  admin?: boolean;
};

export default defineAction({
  description: "Brings in the old system's people, with their roles and passwords, all or nothing",
  allow: inPerson,
  transaction: true,
  // The hashes stay off the record; everything it writes is on it.
  private: ["people"],
  run: async (ctx, input: { people: Legacy[] }) => {
    await must(ctx, "manage", ORG, "Only the org's owners and admins import people.");
    for (const p of input.people) {
      await ctx.call("person.set", { person: p.id, name: p.name, email: p.email });
      await ctx.call("password.import", { person: p.id, identifier: p.username, hash: p.hash });
      await ctx.call("org.join", { person: p.id, role: p.admin ? "admin" : "member" });
      for (const role of p.roles) {
        // Run again, it updates what it made.
        await ctx.db.collection(role).replaceOne(
          { _id: p.id },
          { _id: p.id, person: p.id, name: p.name },
          { upsert: true },
        );
      }
    }
    return { imported: input.people.length };
  },
});
```

An admin's screen calls it, as them, or a script, as the system
(`runtime.call("people.import", { people })`). Anything that fails midway, a hash it can't read, an
identifier that's someone else's or a write of the app's, rolls it all back: no person, no account,
no role, no record of the app's. Fix the input and run it again.

**The hashes it reads.** `password.import` and `email.import` keep a hash as it is, and make it
again Pairz's way the first time its person signs in:

| Format    | How it looks                                                         | Kept by                                                   |
| --------- | -------------------------------------------------------------------- | --------------------------------------------------------- |
| bcrypt    | `$2a$`, `$2b$` or `$2y$`, cost 04 to 15: `$2y$10$…` (60 characters)  | PHP's `password_hash`, Laravel, Rails, Parse              |
| Pairz 0.x | `<salt>:<hash>`: 32 and 64 hex digits, PBKDF2-SHA256, 100,000 rounds | apps on Pairz 0.x                                         |
| Pairz     | `pbkdf2-sha256$<stages>x<iterations>$<salt>$<hash>`, base64url       | another Pairz app (what `password.set` and sign-ups keep) |

Any other (an unsalted MD5 or SHA-1, argon2, scrypt, another app's PBKDF2) is refused (`invalid`),
and with it the whole import. Check the hashes before importing. For people whose hash Pairz can't
read, make an account with no password (`password.set` without `password`), and an admin gives them
one later; with email sign-in, someone whose email you kept (`person.set`) chooses one with "Forgot
your password?".

**On the record.** The import is a business write: keep it recorded, and name what mustn't be in the
log in `private` (here, the list, with its hashes). `password.import` is unrecorded itself, since
its input holds a hash, but what it writes is on the record without it, as the import's.

**Limits.**

- In the transaction, `ctx.call` reaches only atomic Actions: identity's above, and the app's own
  declared `atomic: true`. A welcome message isn't one: send it once the import has committed, from
  a Processor hearing an event the import emits.
- One transaction holds the store's writer while it runs, and other writes wait for it. Bring a
  large set in batches, each all or nothing.
- A new password for someone who had one (`password.set`) ends their sessions once the transaction
  commits, and none if it rolls back.

## The sign-in page's words

The sign-in page is the app's, in every word. Beside the form it shows the app's logo (its theme's
`logo`), its name (the page's title) and its own pitch.

Both come from the `signInPage` resource of the browser's features, the ones `web({ features })`
runs. It merges over Pairz's, as the theme does:

- `words` patch one by one, by key. `SIGN_IN_WORDS`, from `pairz/web`, lists them all, with their
  blanks such as `{email}` and `{seconds}`.
- `about` is a headline, its quieter end and a few points. It's given whole, so no Pairz pitch stays
  beside the app's own. `null` leaves the form alone.
- `legal` names the app's terms of service and privacy policy, `{ terms, privacy }` (URLs:
  `https://…` or a path on the app). The page links them under the ways in, in a tab of their own:
  "By continuing, you agree to the Terms of service and Privacy policy." Google's review of an app's
  OAuth sign-in asks for them there. Without it, nothing shows. Its words are `legal`, `legalTerms`
  and `legalPrivacy` (for one alone), `terms` and `privacy`.

An app that says nothing shows Pairz's words and pitch. Refusals are said in these words, by their
code, never in the server's. In Brazilian Portuguese, they're all said already: `ptBR`, from
`pairz/web/pt-br`, first among the page's features, gives every word of the sign-in page, Pairz's
pitch, and every word of the front ends (hosts/web/WORDS.md).

What the app's own data says, the server sends as the app declared it: its tiers' descriptions, its
kinds of work, its agents' descriptions, the events that start routines, and what its plugins say
(their descriptions, first words and prices' titles). Front ends show it through `sayText`, so the
app gives it in another language among its `words`, under `text.` and the English word for word
(`"text.Quick answers.": "Respostas rápidas."`). Text it gives none for, one an org wrote itself,
shows as written.

The messages email sign-in sends are the server's `emailSignIn.messages`. Setting a message's `html`
to `null` sends it as text alone. `page.lang` says the page's language, and Google's button follows
it.

An app that serves brands on hosts of their own says, per host, what changes there:
`emailSignIn.hosts`, by the host the page was served on, gives its name, its sender (one the `email`
resource's `senders` allow), its messages' words and where its links go (`https://<host>` unless its
`origin` says). Trusted code inviting someone for a brand passes its host to `email.invite`:

```ts
emailSignIn: {
  app: "Abordo",
  hosts: {
    "passaromarron.com.br": {
      app: "Pássaro Marron",
      from: "Pássaro Marron <nao-responda@passaromarron.com.br>",
      messages: { verify: { subject: "{code} é o seu código no {app}" } },
    },
  },
},
email: { adapter: "resend", from: "Abordo <nao-responda@abordo.com.br>", senders: ["@passaromarron.com.br"], apiKey },
```

An app in Portuguese, with its own pitch and a few words its own way (the rest are `ptBR`'s):

```tsx
// browser.tsx
const brand = defineFeature({
  name: "brand",
  resources: {
    theme: { light: { primary: "#0F172A" }, logo: { mark: myMark } },
    signInPage: {
      about: {
        headline: "Seus projetos,",
        quiet: "sempre em dia.",
        points: [{ icon: "sparkles", title: "Agentes que ajudam", text: "Respostas em segundos." }],
      },
      legal: {
        terms: "https://exemplo.com.br/termos",
        privacy: "https://exemplo.com.br/privacidade",
      },
      words: {
        signIn: "Acessar",
        codeLede: "Mandamos um código de 6 dígitos para {email}.",
        // … any key of SIGN_IN_WORDS the app says its own way
      },
    },
  },
});
// ptBR (from pairz/web/pt-br) first: the brand, after it, has the last word.
await web({ root, features: [ptBR, webShell, chatWeb, spacesWeb, brand] });
// server: page: { title: "Exemplo", lang: "pt-BR", code }, theme: themeOf([brand]),
//         emailSignIn: { app: "Exemplo", messages: { verify: { subject: "{code} é o seu código" } } }
```

## Apps without a page

An app people use on WhatsApp or on the phone needs no page. Leave the page feature out, and
`runtime.fetch` answers 4 things: its features' routes (Meta's webhook, Twilio's), the runtime's own
paths, `GET /health` for whatever watches it, and a 404 for anything else.

Nobody signs in there. A webhook's request is anonymous, so its route checks the request's
signature. It then calls its Actions as trusted code, the system, and they act for the person the
message is from with `ctx.as`.

```ts
import process from "node:process";
import { createRuntime } from "pairz";
import { listen } from "pairz/web/node";

const runtime = await createRuntime({ store, features });
const server = await listen(runtime.fetch, { hostname: "0.0.0.0", port: 8080 });
process.once("SIGTERM", async () => {
  await server.shutdown();
  await runtime.close({ drain: 8_000 });
});
```

Deno and Bun run it too.

Run one instance of it per store: on Cloud Run, maximum instances 1. If a second one opens the store
anyway, this one answers every webhook with a 503 from then on and its process exits, so the
provider's retries reach the owner, instead of this one taking messages it can't record. A deploy
still starts the new process beside the old one: `serve`, from `pairz/web/node`, listens first,
takes PostgreSQL's lease and hands over between them (see
[One instance per store](../architecture/topology.md#one-instance-per-store)).

A route may take a WebSocket of its own, such as a voice call's relay, with `ctx.upgrade()`. It
answers with the response that gives, and it can refuse first, with a 403, before any handshake. The
socket behaves like a browser's `WebSocket` for its events, `send`, `close` and `bufferedAmount`.
`upgrade({ protocol })` speaks one of the subprotocols the request offers. `listen` and
`Deno.serve(runtime.fetch)` complete the upgrade, on Node, Bun and Deno. Under `listen`, a message
is 256 KiB at most, and the socket closes (1009) when more than 1 MiB waits to reach a slow client:
a route relaying from something faster waits for `bufferedAmount` to fall before sending more.

```ts
routes: {
  "/voice/relay": (request, { runtime, upgrade }) => {
    if (!signed(request)) return new Response("Forbidden", { status: 403 });
    const { socket, response } = upgrade();
    socket.onmessage = async (event) => socket.send(await answer(runtime, event.data));
    return response;
  },
},
```

A route that took a socket with Oxian's `upgradeWebSocket` still works under `listen`, but not under
`Deno.serve`.

Remote executors connect to the runtime's own socket, `/oxian`, with its key, through the same
`runtime.fetch`. The example is `examples/web-node/routes.ts`.

## Tests

Tests need no listener:

```ts
await runtime.fetch(new Request("http://localhost/hooks/ping", init));
```

To connect a client in the process as someone, add `testWho` from `pairz/testing` to the runtime's
features, and take its tickets from `/connect` with `ticketFor(runtime, actor)`.

An end-to-end test serves the app on a port in test mode (`createRuntime({ testMode: true })`) and
drives it as its page does, with `testClient(url)` from `pairz/testing`: signing in, Actions,
queries and Views over the same socket, with no browser
([end to end](the-compiler.md#end-to-end-the-app-as-its-page-drives-it)).

## Related

- [Many stores behind one address](many-stores.md): one `fetch` for many units, on SQLite,
  PostgreSQL or Durable Objects.
- [Pairz inside an app you already have](inside-an-app.md): calls in the process, the app's own
  server (`toNode`, `toBun`), and sign-in through its front.
- [Many orgs behind one address](many-orgs.md): one `fetch` for every org.
- [Visitors](visitors.md): a public site where anyone chats with the app's agent.
- [The REST API and the client](rest-and-the-client.md): `/api/`, and scripts that use it.
