---
title: "web-lines"
description: "Web lines: sites the app declares (`resources.web.<name>`), where anyone with a browser talks to the site's agent as a visitor, in a chat of their own."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# web-lines

Web lines: sites the app declares (`resources.web.<name>`), where anyone with a browser talks to the
site's agent as a visitor, in a chat of their own.

```ts
import { webLines } from "pairz/features/web-lines";
```

## How it works

Each needs the app's secret (`links`): a front door for browsers that aren't anyone, as WhatsApp's
numbers, the phone's and MCP's servers are for theirs. Without it, the sites are off (said once at
start): `/web/<name>` answers 404. A page that comes in by one (`web({ arrive: { name } })`, which
posts to `/web/<name>`, this feature's route) is a visitor, its browser keeping a secret in an
httpOnly cookie (`visitor`, which this feature's `who` reads) that is the same visitor while it
lasts (`days`, 30). Coming in makes and keeps nothing: the secret is signed. Its first message makes
it a contact (the contacts feature's) in the site's space, with a chat of its own answered by the
site's agent (`contact.sending`, chat's `contactSend` hook). New visitors an hour are limited by the
caller's address (as the app's front says it: the `caller` resource, as MCP's; else as the socket's)
and its wider networks (an IPv4 /24, an IPv6 /56 and /48), and a visitor's messages a minute and a
day, its networks', and the site's (some of it kept for those who spoke before); past any, it's
refused plainly (429), only that caller. A site may have a budget (what its visitors' turns cost a
day, as the usage feature prices them: `contact.spent`, through `modelUse`) and a challenge (an
Action of the app's a newcomer passes first). Files only when the site takes them, transcribed only
when it says. A visitor reaches what any contact does: their chat, never its agents' private steps,
and what's shared with them. Erasing the contact ends its cookie and its connections with it (a
processor of `contact.deleted`); what's past is collected every ten minutes (`contact.prune`), a
contact never heard from too.

```ts
features: [models, chat, ...access, webLines]
resources: {
  spaces: { visitors: { name: "Website", agents: ["guide"] } },
  caller: { header: "cf-connecting-ip", front: env.FRONT_SECRET },
  web: { site: { in: "visitors", agent: "guide" } },
  links: { origin: "https://example.com", secret: env.LINKS_SECRET },
}
```

## What it keeps

It keeps 2 collections, 1 of them on the record.

| Collection        | Kept as                    | Fields                                                      |
| ----------------- | -------------------------- | ----------------------------------------------------------- |
| `contact_rate`    | in memory, gone on restart | `closed`, `count`, `holds`, `spent`, `until`, `v`           |
| `contact_visitor` | documents                  | `at`, `ended`, `expires`, `line`, `spoke`, `tags`, `thread` |

Its named queries read for callers, as the rules let them:

| Query                   | Who outside runs it |
| ----------------------- | ------------------- |
| `contact_visitor.actor` | the app's code      |

## What it lets callers do

Only the app's own code calls its 5 Actions, `contact.arrive`, `contact.budget`, `contact.prune`,
`contact.sending` and `contact.spent`: its features, its schedules and the system. Nobody outside
does.

| Action the app calls | What it does                                                                      |
| -------------------- | --------------------------------------------------------------------------------- |
| `contact.arrive`     | Lets a newcomer in by one of the app's web lines: the visitor, and its secret.    |
| `contact.budget`     | Whether a web line's visitors may still spend today.                              |
| `contact.prune`      | Drops web visitors' counters and records that are past, and contacts never heard. |
| `contact.sending`    | Lets a contact's message in: a web visitor's limits, and its own chat.            |
| `contact.spent`      | Charges a web line's visitor's model call against its budget, or closes the day.  |

What each Action takes (`features.json` has each whole schema):

| Action            | Required | Optional                       |
| ----------------- | -------- | ------------------------------ |
| `contact.arrive`  | `line`   | `address`, `challenge`         |
| `contact.budget`  | `line`   |                                |
| `contact.prune`   | nothing  |                                |
| `contact.sending` |          | `files`, `thread`, `to`        |
| `contact.spent`   | `line`   | `contact`, `price`, `unpriced` |

It answers 1 route over HTTP:

| Method | Path         |
| ------ | ------------ |
| POST   | `/web/:name` |

It also says who a request is (`who`) and adds rules every read and write keeps to (`guard`).

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `contactSend` (`web`), `modelUse` (`webLines`).

## What it needs

You set it in `resources.web`: 1 setting is required.

| Setting                 | Type                 | Required | What it is                                                                                                                                                                                                                                                                                                                                  |
| ----------------------- | -------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web.<name>.in`         | `string`             | yes      | The space its visitors' chats live in: one the app declares too (the spaces feature's `spaces` resource) is made and kept with the site.                                                                                                                                                                                                    |
| `web.<name>.agent`      | `string`             | no       | Who answers its visitors (an agent's name); else whoever answers new chats in the space.                                                                                                                                                                                                                                                    |
| `web.<name>.title`      | `string`             | no       | What its visitors' chats are called, as the space's people see them (the site's name).                                                                                                                                                                                                                                                      |
| `web.<name>.days`       | `number`             | no       | How long a visitor stays the same one (their browser's cookie), in days: 30.                                                                                                                                                                                                                                                                |
| `web.<name>.limits`     | `Partial<WebLimits>` | no       | What it takes before it says no, over the defaults (`WEB_LIMITS`): see `WebLimits`.                                                                                                                                                                                                                                                         |
| `web.<name>.files`      | `WebFiles`           | no       | Files its visitors may send (none unless said): `{}` for one of 5 MB a message, or how many and how large.                                                                                                                                                                                                                                  |
| `web.<name>.transcribe` | `boolean`            | no       | Whether what visitors' audio files say is transcribed for the agent (a model's call, paid): not unless said. Without it, audio goes as it is.                                                                                                                                                                                               |
| `web.<name>.budget`     | `number`             | no       | What its visitors' model use may be charged a day (UTC), in the usage ledger's prices (the app's currency): what the turns working for them cost, as the usage feature rates it. Past it, its visitors' messages wait for the next day. None: no budget. Needs the usage feature.                                                           |
| `web.<name>.challenge`  | `string`             | no       | An Action of the app's that a newcomer must pass to be let in (a CAPTCHA's check: Turnstile's, hCaptcha's): asked as the system with `{ line, answer }`, where `answer` is what the page sent coming in (`web({ arrive: { name, challenge } })`'s `challenge`), it answers true to let them in. One back with its cookie isn't asked again. |

It also reads `agents`, `caller` and `org`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`contacts`](contacts.md): add it too.

It ships with `pairz@1.0.0-rc.120`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `web.forget` runs on `contact.deleted`.
- `contact.prune` calls `contact.prune`, every 10m. Drops web visitors' counters and records that
  are past, and contacts never heard.

## Listing

It breaks 1 listing rule as it is:

- Route "/web/:name" isn't under /web-lines.
