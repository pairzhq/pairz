---
title: "voice"
description: "Voice: people call the app's phone number and talk to its agents, through Twilio's ConversationRelay (Twilio hears them and speaks for the agent; the app gets and sends text)."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# voice

Voice: people call the app's phone number and talk to its agents, through Twilio's ConversationRelay
(Twilio hears them and speaks for the agent; the app gets and sends text).

```ts
import { voice } from "pairz/features/interfaces";
```

## How it works

- **A number** is a Twilio number the app declares in its settings (`resources.voice.<name>`: the
  space its chats live in, Twilio's account SID and auth token, the app's public address, its agent,
  language, voice, greeting and limits), open to anyone who calls. In Twilio's console, the number's
  "a call comes in" webhook is `POST <origin>/hooks/voice/<name>`.
- **A caller** is a contact (someone outside the org), in a chat of their own in the number's space,
  answered by its agent. A number isn't proof of who's calling, so a caller is the same contact, in
  the same chat (until the number's `gap`, 12 hours, and never one with another call on), only when
  Twilio verified their number (STIR/SHAKEN), or the number trusts numbers (`trustCallerId`); else,
  and for a hidden number, each call is a new contact. Its managers block a caller (`voice.block`,
  for good or so many days), by a hash of their number, and lift it (`voice.unblock`). Erasing a
  contact (`contact.forget`) erases its number here too, and erasing a chat what was kept of it;
  calls' records go after the number's `keep` days (30), once they're over.
- **A call** (see routes/hook.ts, actions/ring.ts and routes/relay.ts): Twilio's webhook is checked
  against Twilio's signature, taken within its caller's limits and the number's (else rejected as
  busy: nothing is spent), and told to open the number's socket with a ticket good once, for a
  minute. On the socket, what the caller says goes to the agent as theirs, one turn at a time (a new
  prompt stops the turn still answering the one before), and what the agent writes for them is said
  as it writes it; a caller speaking over it stops it there. A failed or too slow answer says a
  short sentence in the number's language, never the error; a too long one is cut. Silence, a call
  too long or too many prompts end it with a goodbye; the agent ends it too, once it said goodbye
  (the `end_call` tool, offered to the agent answering a call while it goes on). A call that ends
  stops its agent's turn. Each call is a small record (`voice_call`): when, how long, why it ended.
- **The phone has Views of its own:** what an agent writes is said through its `voice.message` View
  (the words, without Markdown), which an app may replace; the caller's chat is read as theirs, so
  only what they may read is said, and only of the turns their own words started.

```ts
features: [models, chat, ...access, voice]
resources: {
  spaces: { line: { name: "Support", agents: ["phone"] } },
  voice: { support: { in: "line", account, token, origin, agent: "phone", language: "pt-BR" } },
}
```

The socket needs a listener that takes a route's socket: `listen` from `pairz/web/node` (with or
without a page), or `Deno.serve(runtime.fetch)`.

## What it keeps

It keeps 3 collections.

| Collection      | Kept as   | Fields                                                                                                                                                                                                        |
| --------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `voice_blocked` | documents | `line`, `in`, `thread`, `key`, `until`, `at`; private: `key`                                                                                                                                                  |
| `voice_call`    | documents | `line`, `in`, `from`, `to`, `verified`, `erased`, `state`, `ticket`, `until`, `session`, `contact`, `thread`, `cut`, `end`, `reason`, `seconds`, `twilio`, `at`, `started`, `over`; private: `from`, `ticket` |
| `voice_phone`   | documents | `line`, `phone`, `contact`, `thread`, `at`; private: `phone`                                                                                                                                                  |

The access rules cover `voice_blocked`: each document is in a space, and only those who reach the
space reach it.

## What it lets callers do

Of its 9 Actions, people may call 2; agents, contacts and someone signed out may call none.

| Action          | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                  |
| --------------- | ------ | ----- | ------- | ------ | --- | ------- | ----------------------------------------------------------------------------- |
| `voice.block`   | yes    | no    | no      | no     | no  | no      | Blocks the caller behind a phone call's chat (for so many days, or for good). |
| `voice.unblock` | yes    | no    | no      | no     | no  | no      | Lifts a block on a caller, by its id.                                         |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `voice.admit`, `voice.hangup`, `voice.heard`, `voice.over`,
`voice.prune`, `voice.ring` and `voice.start`: its features, its schedules and the system.

| Action the app calls | What it does                                                                     |
| -------------------- | -------------------------------------------------------------------------------- |
| `voice.admit`        | Uses a call's socket ticket, once.                                               |
| `voice.hangup`       | A call's relay is over, as Twilio says.                                          |
| `voice.heard`        | A caller cut an answer short: what they heard of it.                             |
| `voice.over`         | A call ended, and why.                                                           |
| `voice.prune`        | Removes calls' records older than their number's `keep` days, once they're over. |
| `voice.ring`         | A call comes in on a line: taken, with a ticket for its socket, or not.          |
| `voice.start`        | A call is on: its caller's contact and chat.                                     |

What each Action takes (`features.json` has each whole schema):

| Action          | Required                   | Optional                    |
| --------------- | -------------------------- | --------------------------- |
| `voice.admit`   | `line`, `ticket`           |                             |
| `voice.block`   | `thread`                   | `days`                      |
| `voice.hangup`  | `call`                     | `status`, `error`, `reason` |
| `voice.heard`   | `call`, `message`, `heard` |                             |
| `voice.over`    | `call`, `reason`           |                             |
| `voice.prune`   | nothing                    |                             |
| `voice.ring`    | `line`, `call`             | `from`, `to`, `verstat`     |
| `voice.start`   | `call`                     | `session`                   |
| `voice.unblock` | `block`                    |                             |

Agents act through its tool, as whoever they work for:

| Tool       | What it does                                                                    | Calls | Offered to                          |
| ---------- | ------------------------------------------------------------------------------- | ----- | ----------------------------------- |
| `end_call` | Ends the phone call once the caller has what they need and you've said goodbye. |       | every agent, where its `offer` says |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It answers 3 routes over HTTP:

| Method | Path                       |
| ------ | -------------------------- |
| POST   | `/hooks/voice/:name`       |
| POST   | `/hooks/voice/:name/over`  |
| GET    | `/hooks/voice/:name/relay` |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

Its Views show to the model and elsewhere.

- **To the model:** `context:voice`.
- **Elsewhere:** `voice.message`, `voice_call`.
- **Agents' tools:** `end_call`.
- **What it adds to resources:** `context` (`voice`).

## What it needs

You set it in `resources.voice`: 4 settings are required, and 1 is a secret, kept out of your code.

| Setting                      | Type              | Required | What it is                                                                                                                                                                                                                                           |
| ---------------------------- | ----------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `voice.<name>.in`            | `string`          | yes      | The space its callers' chats live in (declared with the spaces feature's `spaces`, or not).                                                                                                                                                          |
| `voice.<name>.account`       | `string`          | yes      | Twilio's account SID (`AC…`).                                                                                                                                                                                                                        |
| `voice.<name>.token`         | `string`          | yes      | Secret. Twilio's auth token: it signs Twilio's requests.                                                                                                                                                                                             |
| `voice.<name>.origin`        | `string`          | yes      | The app's public address, as Twilio reaches it (`https://calls.example.com`): the signatures cover it, and the socket's address is made from it.                                                                                                     |
| `voice.<name>.agent`         | `string`          | no       | Who answers its callers: an agent of its space (else who answers new chats there).                                                                                                                                                                   |
| `voice.<name>.language`      | `string`          | no       | What callers speak and hear: a BCP-47 tag (`pt-BR`; `en-US` by default).                                                                                                                                                                             |
| `voice.<name>.tts`           | `string`          | no       | Twilio's text-to-speech provider (`ElevenLabs`, `Google`, `Amazon`).                                                                                                                                                                                 |
| `voice.<name>.voice`         | `string`          | no       | The voice it speaks in, as that provider names it.                                                                                                                                                                                                   |
| `voice.<name>.stt`           | `string`          | no       | Twilio's speech-to-text provider (`Deepgram`, `Google`).                                                                                                                                                                                             |
| `voice.<name>.texts`         | `Partial<Texts>`  | no       | Lines said to callers, instead of the language's own (see `VOICE_TEXTS`); `greeting: ""` says none.                                                                                                                                                  |
| `voice.<name>.waiting`       | `string`          | no       | Said once when a turn starts running tools before any answer ("One moment, let me check"), so a caller doesn't hear silence meanwhile. None by default; never said for an answer without tools.                                                      |
| `voice.<name>.gap`           | `number`          | no       | Hours of quiet after which a caller's next call starts a new chat (`VOICE_GAP`, 12). Calling back goes on in the same chat only when Twilio verified the number (STIR/SHAKEN), or with `trustCallerId`: a number alone isn't proof of who's calling. |
| `voice.<name>.trustCallerId` | `boolean`         | no       | A caller's number is who they are, verified or not: their calls go on in one chat.                                                                                                                                                                   |
| `voice.<name>.keys`          | `boolean`         | no       | Keys pressed on the phone come to the agent too (Twilio's `dtmfDetection`).                                                                                                                                                                          |
| `voice.<name>.limits`        | `Partial<Limits>` | no       | How much calls may cost, over the defaults (`VOICE_LIMITS`): see `VoiceLimits`.                                                                                                                                                                      |
| `voice.<name>.keep`          | `number`          | no       | Days its calls' records are kept, once they're over (`VOICE_KEEP`, 30; 1 at least).                                                                                                                                                                  |

## What it requires

The runtime doesn't start without [`chat`](chat.md), [`spaces`](spaces.md) and
[`contacts`](contacts.md): add them too.

It ships with `pairz@1.0.0-rc.95`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `voice.erased` runs on `thread.deleted`.
- `voice.forget` runs on `contact.deleted`.
- `voice.prune` calls `voice.prune`, cron 40 3 * * * (UTC). Removes calls' records older than their
  number's `keep` days, once they're over.

## Listing

It breaks 3 listing rules as it is:

- Route "/hooks/voice/:name" isn't under /voice.
- Route "/hooks/voice/:name/over" isn't under /voice.
- Route "/hooks/voice/:name/relay" isn't under /voice.
