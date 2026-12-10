---
title: "mcp"
description: "MCP: models outside the app (ChatGPT, Claude, any MCP client) call the app's tools."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# mcp

MCP: models outside the app (ChatGPT, Claude, any MCP client) call the app's tools.

```ts
import { mcp } from "pairz/features/interfaces";
```

## How it works

MCP: models outside the app (ChatGPT, Claude, any MCP client) call the app's tools: the same tools
its own agents use, run the same way, each conversation a chat in the app, so what's built for its
agents (a booking, its debugging, its queries) works for them too.

- **A server** is an MCP server the app declares in its settings (`resources.mcp.<name>`), at
  `POST /mcp/<name>` (under many orgs, `/o/<org>/mcp/<name>`): the space its conversations' chats
  live in, the tools it offers (`tools`, by name: only these, each with its `tool:<name>` View, what
  a model reads of it, without which the app doesn't start), how each is shown (its title, hints
  such as `readOnly`, what ChatGPT says while and after it runs), who calls (`client`, `ChatGPT`),
  its limits. Anyone may call it: no sign-in yet, and a person's developer key (`api`) doesn't sign
  them in either: with a key or without, every caller is a contact. So a member's own assistant
  doesn't act as them here: code acting for a person uses the REST API or the client with their key.
  In ChatGPT, the app's connector points at that URL.
- **A conversation** is a contact (someone outside the org) in a chat of its own in the server's
  space: they reach that chat and nothing else; the space's members read it. ChatGPT names its
  conversation in every call (`_meta["openai/session"]`, with its user, `openai/subject`); a client
  that names none is given a handle (`chat`, which the server's tools then take), said once at the
  end of its first answer (`chat: <handle>`), or, with `handles: false`, is refused. Ids come from
  these through an HMAC with the MCP key of the app's secret (the `links` resource's, `keyOf`):
  nothing maps them, and a stranger can't work out another's. With the secret before it
  (`links.previous`), a conversation made under that one goes on as itself (`mcp.conversation` says
  which). Erased (`contact.forget`, `chat.erase`), a conversation is over for good (see
  processors/).
- **A call** runs the tool through chat's runner, as the conversation's contact, where its chat is
  (`ctx.in`: the server's space), and is written in the chat as a step, as an agent's is; its answer
  is what the app's own agents read of it (the tool's View); an error says its message only when
  it's public (`failure(code, message, { public: true })`). A request sent again to a tool that
  changes things is answered from the first; a read-only tool always runs.
- **Limits** (a server's `limits`): calls at once (on the server, from one caller's address, in one
  conversation: the server is busy past them), how long the route waits for an answer (20 s: then
  the model is told it's still working, while few calls are, and asking again under any request id
  gets what it did, from its receipt) and a call may run (a minute: then it's stopped; tools should
  honour `ctx.signal`), calls a minute (by conversation, by caller's address, in all), new
  conversations an hour (by user, by address, in all), and sizes. Only calls taken count. The
  caller's address is believed only as the app's front says it (`caller`: its header, and its
  secret, without which a request is refused, or the proxies' hops); one that can't be read counts
  with every other such call, as one caller.
- **A public server** (`public: true`; see resources/public.ts and actions/public.ts) keeps nothing:
  each call runs its tool as the public (`{ kind: "public", id: "" }`, `publicCallers`), with no
  contact, chat, step, receipt or counter in the store, and, unrecorded, no event. It offers only
  the tools that only read (`annotations.readOnly`, which chooses what's listed; the public's reach
  is what keeps it from writing), and whose `offer` doesn't say no to the public. What they read is
  what the public reaches: the spaces that have it as a viewer (`member.set` with
  `{ kind: "public", id: "" }`), those alone, not what they draw on. No handle, no widgets. Its
  limits are calls at once (on the server, from an address), calls a minute from one address
  (`ipPerMinute`) and on the server (`linePerMinute`), counted in memory of a fixed size, and its
  `timeout`, past which a call is stopped. A caller's address is read as the app's front says it
  (the `caller` resource: its header, believed only with the front's secret or through its `hops`),
  so an address claimed around the front counts for nothing; behind a proxy, set `caller`, or every
  call counts as the proxy's. Each Action its tools call is asked its `allow` for the public
  (`publicCallers`, or `true`): make them unrecorded (`record: false`), or each call still leaves
  their events. A server is public or keeps conversations: an app that wants both declares two.
- **The protocol**: MCP's Streamable HTTP, JSON-RPC 2.0, with no session; 2026-07-28 and the
  versions with a handshake (2025-11-25, 2025-06-18, 2025-03-26). Tools are what it serves, and with
  widgets, their template.
- **Widgets** (see resources/widgets.ts; MCP Apps, and ChatGPT's Apps SDK): a tool's calls drawn by
  a web View of the app's (`tools.<name>.widget`: its kind), inside the assistant, with the app's
  widgets (its `widgets` resource: `resources: { widgets: widgetsOf({ code, features }) }`: the
  template, one page for the server, and snapshots). Its result says, in `_meta` (the host's for the
  widget, never the model's), what the widget draws: the View, the call, what the View reads
  answered as the conversation's contact, and the widget's grant. What only the widgets call
  (`visibility: ["app"]`; an Action, `{ action }`: what a person does by hand in the widget, never
  the model) is refused without that grant, and with another conversation's; the widgets read
  through the server's `pairz_read` (named queries, as the contact). The server's `widgets` say the
  template's domain (`ui.domain`, which ChatGPT requires at submission), border and description.

**Security notes** (to verify in ChatGPT's developer mode before a server offers more):

- **What names a conversation is a bearer value.** Whoever holds it reaches that chat as its
  contact. A handle is in the model's transcript (it has to be: a model reads only an answer's
  content, never its `_meta`), so it goes wherever the transcript goes (shared, exported).
  `openai/session` and `openai/subject` are ChatGPT's, sent only to us, but whether ChatGPT scopes
  `openai/session` to one connector (or the same id reaches every app in a conversation) isn't
  verified.
- **So, until it is,** a server shouldn't offer tools that read personal data back (a saved buyer's
  details, past orders): a leaked key would read them. A tool that only writes, or reads what the
  conversation itself said, risks only that conversation.
- **A tool's own Action calls** are asked their `allow` for the contact, as anywhere code acts for
  someone (an Action not open to contacts, `peopleOrContacts`, refuses it), and the rules keep what
  they read and write to the contact's chat. What still reaches past the contact is what its code
  chooses: Actions without an `allow` (internal: code calls them for anyone), a grant
  (`ctx.as(grant(…))`), and collections no rule speaks for (trusted code reads them whole). Those
  are what to review in a tool before a line offers it.
- **On a public server, the same, for anyone at all.** A tool there that goes past the public's
  reach (`ctx.as()`, an Action without an `allow`) hands whatever it reads to anyone who asks: only
  a deliberate declassifier should, scoped to what it's for, taking no free-form query that could
  widen it, and returning only what anyone may see.

```ts
features: [models, chat, ...access, mcp]
resources: {
  links: { origin, secret },   // the secret its ids are made with
  caller: { header: "cf-connecting-ip", front: env.FRONT_SECRET },
  spaces: { customers: { name: "ChatGPT", agents: ["booking"] } },
  mcp: {
    chatgpt: { in: "customers", client: "ChatGPT", handles: false, exempt: OPENAI_EGRESS,
      tools: { search_trips: { annotations: { readOnly: true }, invoking: "Buscando…" } } },
    // Anyone's, keeping nothing: tools that only read, what the public reaches.
    docs: { in: "docs", public: true, tools: { search_docs: {}, read_doc: {} } },
  },
}
views: { "tool:search_trips": tripsForModels }   // each offered tool's, in a feature

// A public server's readers: the public, a viewer of what its tools read (from trusted code).
await runtime.call("member.set", { space: "docs", member: { kind: "public", id: "" }, role: "viewer" });

// With widgets: a tool drawn by a View, an Action only the widget calls, the template's domain.
tools: {
  get_seats: { widget: "trips.seats" },
  hold_seats: { action: "trips.hold", title: "Hold the seats" },   // visibility ["app"]
},
widgets: { domain: "https://widgets.example.com", prefersBorder: true },
```

## What it keeps

It keeps 4 collections.

| Collection    | Kept as                    | Fields                                 |
| ------------- | -------------------------- | -------------------------------------- |
| `mcp_closed`  | documents                  | `at`                                   |
| `mcp_opening` | documents                  | `at`                                   |
| `mcp_rate`    | in memory, gone on restart | `until`, `count`                       |
| `mcp_receipt` | documents                  | `step`, `at`, `done`, `text`, `failed` |

## What it lets callers do

Of its 4 Actions, people, agents, contacts and someone signed out may call none.

| Action       | Person | Agent | Contact | Anyone | Key | What it does                                                                   |
| ------------ | ------ | ----- | ------- | ------ | --- | ------------------------------------------------------------------------------ |
| `mcp.call`   | no     | no    | no      | no     | no  | One call to one of the app's tools, from a model outside (MCP).                |
| `mcp.public` | no     | no    | no      | no     | no  | One call to one of a public server's tools, as the public (MCP): kept nowhere. |

An agent works for a person, and calls what both may. A key calls only what its scope names.

Only the app's own code calls `mcp.conversation` and `mcp.prune`: its features, its schedules and
the system.

| Action the app calls | What it does                                                            |
| -------------------- | ----------------------------------------------------------------------- |
| `mcp.conversation`   | Which of a conversation's ids under the app's secrets is the one there. |
| `mcp.prune`          | Drops MCP's counters, receipts and openings that are past.              |

What each Action takes (`features.json` has each whole schema):

| Action             | Required                              | Optional                           |
| ------------------ | ------------------------------------- | ---------------------------------- |
| `mcp.call`         | `line`, `tool`, `input`, `call`, `by` | `thread`, `user`, `address`, `app` |
| `mcp.conversation` | `conversations`                       |                                    |
| `mcp.prune`        | nothing                               |                                    |
| `mcp.public`       | `line`, `tool`, `input`               |                                    |

It answers 1 route over HTTP:

| Method | Path     |
| ------ | -------- |
| POST   | `/mcp/*` |

## Where it shows

Its Views show to the model.

- **To the model:** `mcp:offered`.

## What it needs

You set it in `resources.mcp`: 2 settings are required.

| Setting                   | Type                              | Required | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------- | --------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mcp.<name>.in`           | `string`                          | yes      | The space its conversations' chats live in (declared with the spaces feature's `spaces`, or not); on a public server, the space its tools work in (`ctx.in`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `mcp.<name>.tools`        | `Record<string, McpTool \| null>` | yes      | The tools it offers, by name (the `tools` resource's), each with how it's offered (`{}` as it is). Only these: an app lists what a model outside may call. Each needs its `tool:<name>` View (`llm`), what a model reads of it: without one, the app doesn't start.                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `mcp.<name>.title`        | `string`                          | no       | What it's called, and its version.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `mcp.<name>.version`      | `string`                          | no       | What it's called, and its version.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `mcp.<name>.instructions` | `string \| object`                | no       | What the model is told about using it: the words, or an Action that says them (`{ action }`: given `{ server }`, its name, answering the words or nothing), asked as each session starts (`initialize`, `server/discover`), so words the app changes reach new conversations without a restart.                                                                                                                                                                                                                                                                                                                                                                                          |
| `mcp.<name>.client`       | `string`                          | no       | Who calls (`ChatGPT`), as its chats show it: the sender of their steps, and their title. The server's name unless said.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `mcp.<name>.handles`      | `boolean`                         | no       | A client that names no conversation (no `openai/session`, which ChatGPT sends) gets a handle to name it with (`chat`, on every tool), so its calls go on in one chat. Off, a call that names no conversation is refused. On unless said; a server only ChatGPT uses turns it off, so its model isn't shown the field, and nobody else gets a chat there.                                                                                                                                                                                                                                                                                                                                 |
| `mcp.<name>.public`       | `boolean`                         | no       | A public server, which keeps nothing: each call runs its tool as the public (`{ kind: "public" }`, whom `publicCallers` lets in), with no contact, chat or step, and only the tools that only read (`annotations.readOnly`) are offered. What they read is what the public reaches: the spaces that have it as a viewer (`member.set` with `{ kind: "public" }`), those alone, and nothing it writes lands. No conversation, so no `chat` handle, no widgets, and calls are limited by the caller's address and on the whole server (`ipPerMinute`, `linePerMinute`), in memory of a fixed size. A server is public or keeps conversations: to offer both, declare two. Off unless said. |
| `mcp.<name>.origins`      | `string[]`                        | no       | The browser origins it answers (`Origin`, or `"*"` for any): none unless said (no browser calls MCP).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `mcp.<name>.widgets`      | `McpWidgets`                      | no       | Its widgets (with the app's `widgets` resource, `widgetsOf`): the template's options. A server whose tools name a `widget`, or that offers Actions, offers widgets, and the widgets' read tool (`READ`: what a widget reads that its snapshot didn't have).                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `mcp.<name>.limits`       | `Partial<McpLimits>`              | no       | What it takes before it says no, over the defaults (`MCP_LIMITS`): see `McpLimits`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `mcp.<name>.exempt`       | `string[]`                        | no       | Callers whose address is in these CIDR ranges (a shared proxy's: OpenAI's egress, every ChatGPT user's calls behind a few addresses) aren't limited by address; the server's other limits still hold. Only an address read through the app's `caller` resource counts.                                                                                                                                                                                                                                                                                                                                                                                                                   |

It also reads `caller`, `org` and `widgets`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md), [`spaces`](spaces.md) and
[`contacts`](contacts.md): add them too.

It ships with `pairz@1.0.0-rc.97`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `mcp.erased` runs on `thread.deleted`.
- `mcp.forgotten` runs on `contact.deleted`.
- `mcp.prune` calls `mcp.prune`, every 10m. Drops MCP's counters, receipts and openings that are
  past.

## Listing

It keeps every listing rule.
