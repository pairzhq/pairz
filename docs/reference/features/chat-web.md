---
title: "chat-web"
description: "Chat's web front end, for the browser: home (a new chat), how a chat looks with what agents are writing right now, a message and its files, where you type, and at the top of the sidebar, starting one."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# chat-web

Chat's web front end, for the browser: home (a new chat), how a chat looks with what agents are
writing right now, a message and its files, where you type, and at the top of the sidebar, starting
one.

```ts
import { chatWeb } from "pairz/features/agents/web";
```

## How it works

With spaces' front end, a space's chats: its Chats tab (`chats`, searchable; the archived ones apart
at its end, folded, `chats.archived`) and, under it in the sidebar, its latest (`chats.recent`),
through spaces' `spaceTabs` and `spaceSidebar` resources (named here; chat imports nothing of
spaces'). A chat's header, a list's row and the palette rename, move, archive and restore it
(`chat.archive`); archived, its page says so, with Restore. In the command palette (the web shell's
`palette`): chats to go to, a new one, and moving the one open to another space, through spaces'
picker (`space.pick`, by name), as each chat's menu does; before it moves, who'll see it there and
what it drew on (`chat.moving`, from `thread.moving`).

A chat shared with someone outside its space (a contact) has staff notes beside it (`chat.notes`:
its team's alone, in a lane opened from its header, or a switch on a phone), where agents look
things up and draft replies that go on to the chat, reviewed, as the person's own.

In a chat, what agents wait on you for shows over where you type, once their turn is over
(`chat.asks`): a card each, with only the answers it takes (`chat.approve`), and keys for them (the
arrows move between its answers; 1, 2, 3… answer); in other chats, at the top of the sidebar
(`chat.waiting`). On the rail, the sidebar folded, starting a chat and what waits on you are an icon
each (`new-thread.rail`, `chat.waiting.rail`).

In a chat, agents show as they're named, with their emoji (`thread.agents`), each name a link to its
page (`/agent/<id>`, another front end's: team's), and `@` lists those answering in its space. Add
it beside the web shell:

```ts
await web({ features: [webShell, chatWeb], root });
```

Home offers a few ways to start: the `suggestions` resource, which an app adds to, or `null`s out
(`{ suggestions: { week: null, dice: "Roll a die" } }`).

Other front ends add to a conversation, and to home, through resource kinds (their shapes are in
contract.ts):

- `conversation`: Views it shows over where you type, with hints
  `{ thread, in, side, working, busy }`: what to answer there, once the agents' turn is over (chat's
  own asks: `{ asks: { view: "chat.asks" } }`); and what a front end does before the box sends
  (`beforeSend`, given the words, the files, the conversation and how to call Actions): take the
  chat over first, or check it, holding the message (`false`) or failing with words that show;
- `home`: Views home shows over its greeting, with hints `{ in }` (invitations to join a space);
- `toolViews`: by tool, the View that shows a call to it, instead of the call as data
  (`{ terminal: "computer.step" }`), while it runs and after;
- `askViews`: by a kind of ask (an approval's `work`), the View that says what's asked on its card,
  and its icon, instead of chat's own words
  (`{ terminal: { view: "computer.ask", icon: "terminal" } }`); it gets the approval and hints
  `{ agent, aside }`, and chat draws the card and the answers around it (a share, an answer handed
  back: chat's own words);
- `refusals`: by the code a send was refused with, the View shown over where you type instead of the
  error, with what was typed and a way to send it again (`{ not_here: { view: "space.not-here" } }`:
  adding the agents it named to the space);
- `composerNotes`: by key, Views it shows over where you type, in a conversation and on home, with
  hints `{ thread?, in?, working }`: what to know before sending, or nothing
  (`{ billing: { view: "billing.composer" } }`: that the org is out of credits).

A front end puts words in a conversation's box itself with `handDraft` (chat's contract): typed in
after what's there, for the person to send.

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `chat.asks`, `chat.moving`, `chat.notes`, `chat.palette`, `chat.replies`,
  `chat.waiting`, `chat.waiting.rail`, `chats`, `chats.archived`, `chats.others`, `chats.recent`,
  `file`, `home`, `new-thread`, `new-thread.rail`, `web.live`, `web.message`, `web.thread`.
- **What it adds to resources:** `conversation` (`asks`), `palette` (`chats`), `sidebar` (`asks`,
  `start`), `spaceSidebar` (`chats`), `spaceTabs` (`chats`), `suggestions` (`draft`, `explain`,
  `names`, `week`).

## What it needs

You set it in `resources.threads`.

| Setting           | Type                           | Required | What it is                                                                                                                                                                                                                                                   |
| ----------------- | ------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `threads.create`  | `"header" \| "list" \| "none"` | no       | Where a person makes one (`"header"` unless said): `"header"` (the sidebar's top, a chat's header, a space's header, home), `"list"` ("Add" in a space's list of them, and its header), `"none"` (agents and Actions only).                                  |
| `threads.named`   | `boolean`                      | no       | Whether one is named before it opens, and so listed as a channel (`thread.channel`): no unless said.                                                                                                                                                         |
| `threads.landing` | `"new" \| "last"`              | no       | What home opens on (`"new"` unless said): `"new"`, an empty chat to start, or `"last"`: in the space it's in, the thread last opened on this device there, else the latest channel, else the space's starter, made then.                                     |
| `threads.starter` | `string`                       | no       | The thread every space starts with, by its title (`"general"`): none by default.                                                                                                                                                                             |
| `threads.replies` | `"inline" \| "folded"`         | no       | Where a thread hanging from a message shows, a subthread (`"inline"` unless said): `"inline"`, its messages beside the conversation's, or `"folded"`, under the message as "3 replies", opened beside it, with "Reply in thread" on every message (Slack's). |

It also reads `agentSources`, `agents`, `askViews`, `composerControls`, `composerNotes`,
`conversation`, `home`, `refusals`, `suggestions`, `toolViews` and `welcome`, resource kinds the app
and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md) and [`web-shell`](web-shell.md): add them too.

It ships with `pairz@1.0.0-rc.95`.

## Listing

It breaks 1 listing rule as it is:

- Setting "threads" (ThreadsSettings) isn't in its contract.
