---
title: "whatsapp"
description: "WhatsApp: people talk to their agents from WhatsApp, through Meta's Cloud API."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# whatsapp

WhatsApp: people talk to their agents from WhatsApp, through Meta's Cloud API.

```ts
import { whatsapp } from "pairz/features/interfaces";
```

## How it works

- **A number** (a WhatsApp Business number) is connected to a space, an org's or a team's, by those
  who manage it (`whatsapp.connect`: its phone number id, an access token and the Meta app's
  secret), and gets a webhook of its own to set up in Meta's dashboard (`whatsapp.webhook`).
- **A phone** is linked to a person in that space: they ask the app for a code (`whatsapp.link`) and
  send it to the number from WhatsApp. Anyone else who writes is told how, once a day, and nothing
  more, unless the number is open to anyone.
- **An open number:** those who manage the space open it to anyone (`whatsapp.set`), or the app
  declares one in its settings (`resources.whatsapp.<name>`: the space, Meta's ids, token and
  secret, its verify token, its webhook's path, its agent, gap and fallback), kept as they say with
  no person, and changed only there. A stranger who writes is then a contact (someone outside the
  org), in a chat of their own in the number's space, answered by its agent: they reach that chat
  and nothing else; the space's members read it. A chat quiet for the number's `gap` (12 hours) is
  over, and their next message starts a new one. Its managers block a customer's phone
  (`whatsapp.block`); a customer sending more than the number's `rate` a minute (20) goes
  unanswered. Erasing a contact (`contact.forget`) erases its phone here too.
- **What they send** becomes `chat.send`, as them, in their WhatsApp conversation, in the space they
  choose (their Personal space unless they say: `whatsapp.move`, or `/space <name>` from the phone);
  photos, documents and voice notes too (chat transcribes audio). `/new` starts a new conversation.
  Meta delivering a message again changes nothing.
- **What's said there to them** goes back to the phone, as WhatsApp formats it, a long one in
  several messages, with its files: agents' answers, the app's fixed messages (`chat.say`), and what
  the space's people say when they take a customer's chat over (`chat.send` with
  `to: ["contact:<id>"]`, or to nobody in particular, `to: []`). Their own words never come back to
  them; what's private, or said to an agent alone, stays in the app. "Typing…" shows while agents
  work, and nothing says "please wait".
- **Meta's 24 hours:** a business writes to a phone freely only in the 24 hours after it last wrote
  (the feature keeps when, `wrote`); past them, only a template message reaches it. The app declares
  its templates, as Meta approved them (`resources.whatsappTemplates.<name>`: Meta's name, its
  language, its body), and people who may write in a chat, agents working for them and the app's
  code send one there (`whatsapp.template`, its parameters checked against its body): it's said in
  the chat as its body, filled, and goes to the phone as the template. Anything else that finds the
  24 hours past goes as the number's `fallback` template, once, its `{name}` and `{text}` filled;
  with none, it fails once, plainly (`window_closed`, on the record), and stays in the app.
- **WhatsApp has Views of its own:** a `whatsapp.*` View returns parts, each one WhatsApp message,
  built with the toolkit in the contract (`text`, `buttons`, `list`, `carousel`, `image`,
  `document`), which checks Meta's limits. A message shows through its `whatsapp.message` View (this
  feature's: its text). After an answer come the features' additions (chat's `additions` resource,
  an `addition:<name>` View here): each goes once per chat per key, the answer's text in the first
  one's body when there's room (one message, not two: Meta charges each), and its fallback when Meta
  refuses it, or later says it couldn't deliver it (a picture it failed to fetch). A tap comes back
  as its title, with its id. Pictures and files go as links (public ones; signed ones to the app's
  routes and files, with its `links` resource), or uploaded to Meta.
- **The webhook** (`/hooks/whatsapp/<number>`, `routes/hook.ts`) checks Meta's signature before
  anything else. Credentials are kept where no event and no reader outside reaches them.

```ts
features: [models, chat, ...access, whatsapp]
resources: {
  whatsapp: {
    vendas: {
      in: "customers", phoneId, token, secret, verify, agent: "mobi",
      fallback: { template: "retomar", params: ["{name}"] },
    },
  },
  whatsappTemplates: {
    retomar: { name: "retomar_conversa", language: "pt_BR", body: "Olá {{1}}! Temos novidades." },
  },
}
```

## What it keeps

It keeps 10 collections, 3 of them on the record.

| Collection          | Kept as                             | Fields                                                                                                                                      |
| ------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `whatsapp_blocked`  | documents                           | `number`, `at`                                                                                                                              |
| `whatsapp_code`     | documents                           | `number`, `code`, `person`, `expires`, `at`                                                                                                 |
| `whatsapp_number`   | documents                           | `in`, `phoneId`, `phone`, `name`, `url`, `by`, `problem`, `open`, `agent`, `gap`, `rate`, `quiet`, `language`, `fallback`, `declared`, `at` |
| `whatsapp_phone`    | documents                           | `number`, `phone`, `name`, `person`, `linked`, `space`, `thread`, `contact`, `wrote`, `told`, `tries`, `since`, `at`                        |
| `whatsapp_rate`     | in memory, gone on restart          | `minute`, `count`                                                                                                                           |
| `whatsapp_secret`   | documents                           | `token`, `secret`, `verify`; private: `secret`, `token`, `verify`                                                                           |
| `whatsapp_sent`     | records, appended and never changed | `message`, `thread`, `key`, `wamid`, `at`                                                                                                   |
| `whatsapp_template` | documents                           | `thread`, `template`, `name`, `language`, `components`, `at`                                                                                |
| `whatsapp_thread`   | documents                           | `number`, `phone`, `person`, `contact`, `at`                                                                                                |
| `whatsapp_typing`   | in memory, gone on restart          | `number`, `wamid`, `at`                                                                                                                     |

The access rules cover `whatsapp_number`: each document is in a space, and only those who reach the
space reach it.

## What it lets callers do

Of its 13 Actions, people may call 10; agents may call 1; contacts and someone signed out may call
none.

| Action                 | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                                                                               |
| ---------------------- | ------ | ----- | ------- | ------ | --- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `whatsapp.block`       | yes    | no    | no      | no     | no  | no      | Blocks the phone behind a WhatsApp chat, or lets it in again.                                                                              |
| `whatsapp.connect`     | yes    | no    | no      | no     | no  | no      | Connects a WhatsApp Business number to a space you manage.                                                                                 |
| `whatsapp.credentials` | yes    | no    | no      | no     | no  | no      | Replaces a connected WhatsApp number's access token or app secret.                                                                         |
| `whatsapp.disconnect`  | yes    | no    | no      | no     | no  | no      | Disconnects a WhatsApp number from its space.                                                                                              |
| `whatsapp.link`        | yes    | no    | no      | no     | no  | no      | A code to send a WhatsApp number from your phone, to link it to you.                                                                       |
| `whatsapp.move`        | yes    | no    | no      | no     | no  | no      | Where your messages from WhatsApp go: a space you may write in.                                                                            |
| `whatsapp.set`         | yes    | no    | no      | no     | no  | no      | Opens a WhatsApp number to anyone (a customer line) or closes it, and sets who answers there, its gap, rate, quiet, language and fallback. |
| `whatsapp.template`    | yes    | yes   | no      | no     | yes | yes     | Sends a WhatsApp template message in a WhatsApp chat.                                                                                      |
| `whatsapp.unlink`      | yes    | no    | no      | no     | no  | no      | Unlinks your phone from a WhatsApp number.                                                                                                 |
| `whatsapp.webhook`     | yes    | no    | no      | no     | no  | no      | Where a WhatsApp number's webhook is, and its verify token, for Meta's dashboard.                                                          |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `whatsapp.number`, `whatsapp.receive` and `whatsapp.typing`: its
features, its schedules and the system.

| Action the app calls | What it does                                                          |
| -------------------- | --------------------------------------------------------------------- |
| `whatsapp.number`    | Which number a webhook path is, and what checks Meta's calls to it.   |
| `whatsapp.receive`   | A delivery from Meta to a number's webhook, signed: what people sent. |
| `whatsapp.typing`    | Shows "typing…" again on WhatsApp while an agent works on the chat.   |

What each Action takes (`features.json` has each whole schema):

| Action                 | Required                           | Optional                                                        |
| ---------------------- | ---------------------------------- | --------------------------------------------------------------- |
| `whatsapp.block`       | `thread`, `blocked`                |                                                                 |
| `whatsapp.connect`     | `in`, `phoneId`, `token`, `secret` | `url`                                                           |
| `whatsapp.credentials` | `number`                           | `token`, `secret`                                               |
| `whatsapp.disconnect`  | `number`                           |                                                                 |
| `whatsapp.link`        | `number`                           |                                                                 |
| `whatsapp.move`        | `number`, `space`                  |                                                                 |
| `whatsapp.number`      | `path`                             |                                                                 |
| `whatsapp.receive`     | `number`, `payload`                |                                                                 |
| `whatsapp.set`         | `number`                           | `open`, `agent`, `gap`, `rate`, `quiet`, `language`, `fallback` |
| `whatsapp.template`    | `thread`, `template`               | `params`, `components`, `id`, `from`                            |
| `whatsapp.typing`      | `thread`                           |                                                                 |
| `whatsapp.unlink`      | `number`                           |                                                                 |
| `whatsapp.webhook`     | `number`                           |                                                                 |

It answers 1 route over HTTP:

| Method    | Path                |
| --------- | ------------------- |
| GET, POST | `/hooks/whatsapp/*` |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

Its Views show elsewhere.

- **Elsewhere:** `whatsapp.message`.
- **Front ends:** [`whatsapp-web`](whatsapp-web.md).

## What it needs

You set it in `resources.whatsapp` and `resources.whatsappTemplates`: 8 settings are required, and 2
are secrets, kept out of your code.

| Setting                             | Type           | Required | What it is                                                                                                                                                                                                                                                                                         |
| ----------------------------------- | -------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `whatsapp.<name>.in`                | `string`       | yes      | The space its customers' chats live in: one the app declares too (the spaces feature's `spaces` resource) is made and kept with the number.                                                                                                                                                        |
| `whatsapp.<name>.phoneId`           | `string`       | yes      | Meta's id for the number.                                                                                                                                                                                                                                                                          |
| `whatsapp.<name>.token`             | `string`       | yes      | Secret. The number's access token, Meta's.                                                                                                                                                                                                                                                         |
| `whatsapp.<name>.secret`            | `string`       | yes      | Secret. The Meta app's secret: what signs its webhook's calls.                                                                                                                                                                                                                                     |
| `whatsapp.<name>.verify`            | `string`       | yes      | What Meta shows to check its webhook, the app's own.                                                                                                                                                                                                                                               |
| `whatsapp.<name>.path`              | `string`       | no       | Where its webhook is: `/hooks/whatsapp/<name>` unless the app routes another path to the feature's `hookRoute` (its `routes` field).                                                                                                                                                               |
| `whatsapp.<name>.agent`             | `string`       | no       | Who answers its customers: an agent of its space (else who answers new chats there).                                                                                                                                                                                                               |
| `whatsapp.<name>.gap`               | `number`       | no       | Hours of quiet after which a customer's next message starts a new chat (`GAP`, 12).                                                                                                                                                                                                                |
| `whatsapp.<name>.rate`              | `number`       | no       | Messages a customer may send a minute (20): more go unanswered.                                                                                                                                                                                                                                    |
| `whatsapp.<name>.quiet`             | `number`       | no       | Seconds a customer may write on before the agent answers them all at once (`QUIET`, 4).                                                                                                                                                                                                            |
| `whatsapp.<name>.language`          | `"en" \| "pt"` | no       | What customers are told things in: `en` (unless said) or `pt`.                                                                                                                                                                                                                                     |
| `whatsapp.<name>.phone`             | `string`       | no       | The number as people dial it, as shown.                                                                                                                                                                                                                                                            |
| `whatsapp.<name>.name`              | `string`       | no       | The business's name, as shown.                                                                                                                                                                                                                                                                     |
| `whatsapp.<name>.fallback`          | `TemplateSend` | no       | The template that goes in a message's place once Meta's 24 hours since the phone last wrote are past: one of `whatsappTemplates`, whose parameters may say `{name}` (the phone's WhatsApp name) and `{text}` (what the message said). Without it, that message stays in the app (`window_closed`). |
| `whatsappTemplates.<name>.name`     | `string`       | yes      | Meta's name for it, as approved: `order_update`.                                                                                                                                                                                                                                                   |
| `whatsappTemplates.<name>.language` | `string`       | yes      | Its language, as Meta's code says it: `pt_BR`, `en_US`.                                                                                                                                                                                                                                            |
| `whatsappTemplates.<name>.body`     | `string`       | yes      | Its body, as approved, its parameters where they go: numbered (`{{1}}`, `{{2}}`…) or named (`{{customer}}`). What chats show of it, filled.                                                                                                                                                        |

It also reads `additions`, `links` and `spaces`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md), [`spaces`](spaces.md) and
[`contacts`](contacts.md): add them too.

It ships with `pairz@1.0.0-rc.95`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `whatsapp.forget` runs on `contact.deleted`.
- `whatsapp.receive` runs on `whatsapp.received`.
- `whatsapp.reply` runs on `message.created`.
- `whatsapp.undelivered` runs on `whatsapp.undelivered`.
- It emits `whatsapp.received`. Someone sent a connected WhatsApp number a message.
- It emits `whatsapp.undelivered`. A message a connected WhatsApp number sent wasn't delivered.

## Listing

It breaks 1 listing rule as it is:

- Route "/hooks/whatsapp/*" isn't under /whatsapp.
