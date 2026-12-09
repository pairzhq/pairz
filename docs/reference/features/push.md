---
title: "push"
description: "Push notifications (Web Push): the app reaches a person on their devices when something waits on them, the app closed or out of sight."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# push

Push notifications (Web Push): the app reaches a person on their devices when something waits on
them, the app closed or out of sight.

```ts
import { push } from "pairz/features/interfaces";
```

## How it works

- **Devices** (`pushSubscription`): a person turns notifications on in each browser they want them
  in (`push.subscribe`, from a tap: browsers ask permission only then), and off
  (`push.unsubscribe`). Endpoints and keys are private; each person lists their own devices
  (`mine`), nobody else's, agents included.
- **The app's key** (`resources.push`): a VAPID pair (RFC 8292), the app's own, made once and never
  changed once people subscribe. Without one, push is off and nothing is sent.
- **Sending** (`push.send`, the app's own code only): to each of a person's devices, encrypted for
  it (RFC 8291) and signed with the app's key (RFC 8292); a device its push service says is gone is
  forgotten.
- **When** (processors/): an agent asks for a person's yes, or a message is to them, and no tab of
  theirs shows the app (`push.looking`, which each tab says as it shows and hides).
- **The worker** shows what arrives, and a tap opens the app where the notification points, in a
  window already open when there is one.

Its web front end is `pushWeb`: Notifications, in the person's menu, where they turn them on for
this device and see their others.

```ts
features: [
  ...access,
  push,
  defineFeature({
    name: "app",
    resources: {
      push: {
        publicKey: secrets.vapidPublic,
        privateKey: secrets.vapidPrivate,
        contact: "mailto:ops@example.com",
      },
    },
  }),
];
```

## What it keeps

It keeps 2 collections, 1 of them on the record.

| Collection         | Kept as                    | Fields                                                |
| ------------------ | -------------------------- | ----------------------------------------------------- |
| `pushLooking`      | in memory, gone on restart | `at`, `person`, `visible`                             |
| `pushSubscription` | documents                  | `at`, `device`, `person`; private: `endpoint`, `keys` |

Its named queries read for callers, as the rules let them:

| Query                   | Who outside runs it                            |
| ----------------------- | ---------------------------------------------- |
| `pushSubscription.mine` | people, agents for a person, keys and routines |

## What it lets callers do

Of its 5 Actions, people may call 4; agents may call 1; contacts and someone signed out may call
none.

| Action             | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                    |
| ------------------ | ------ | ----- | ------- | ------ | --- | ------- | ------------------------------------------------------------------------------- |
| `push.key`         | yes    | yes   | no      | no     | yes | yes     | The app's public key for push notifications, or null when they're off.          |
| `push.looking`     | yes    | no    | no      | no     | no  | no      | Says whether a tab of yours shows the app now.                                  |
| `push.send`        | no     | no    | no      | no     | no  | no      | Sends a notification to a person's devices.                                     |
| `push.subscribe`   | yes    | no    | no      | no     | no  | no      | Turns notifications on for this device.                                         |
| `push.unsubscribe` | yes    | no    | no      | no     | no  | no      | Turns notifications off for one of your devices: this one, or one in your list. |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

What each Action takes (`features.json` has each whole schema):

| Action             | Required           | Optional                   |
| ------------------ | ------------------ | -------------------------- |
| `push.key`         | nothing            |                            |
| `push.looking`     | `tab`, `visible`   |                            |
| `push.send`        | `notice`, `person` | `ttl`                      |
| `push.subscribe`   | `endpoint`, `keys` | `device`, `expirationTime` |
| `push.unsubscribe` |                    | `endpoint`, `id`           |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

It has no Views of its own: its front ends show it, [`push-web`](push-web.md).

## What it needs

You set it in `resources.push`, and 1 is a secret, kept out of your code.

| Setting           | Type     | Required | What it is                                                                                    |
| ----------------- | -------- | -------- | --------------------------------------------------------------------------------------------- |
| `push.publicKey`  | `string` | no       | The VAPID public key, base64url (its 65-byte point): what browsers subscribe with.            |
| `push.privateKey` | `string` | no       | Secret. The VAPID private key, base64url (its 32-byte scalar). Without the pair, push is off. |
| `push.contact`    | `string` | no       | How push services reach the app's people: a `mailto:` or `https://` address.                  |

## What it requires

It builds on no other feature.

It ships with `pairz@1.0.0-rc.96`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `push.asked` runs on `approval.created`.
- `push.message` runs on `message.created`.

## Listing

It keeps every listing rule.
