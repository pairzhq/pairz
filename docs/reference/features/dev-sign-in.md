---
title: "dev-sign-in"
description: "Dev sign-in: people sign in by the name they type, from this machine only, for trying an app out (with the identity feature)."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# dev-sign-in

Dev sign-in: people sign in by the name they type, from this machine only, for trying an app out
(with the identity feature).

```ts
import { devSignIn } from "pairz/features/dev-sign-in";
```

## How it works

Its route, `/signin/dev`, is there only from a loopback address, to a loopback host, with nothing
saying a proxy forwarded it: `GET` tells the page to show a field for the name, and `POST`
`{ name }` sets the session's cookie. In an app whose `links` origin is public (not this machine,
nor one on its network) it's off, said at start: its route answers 404 and its Action refuses, since
a proxy on its machine that says nothing of whom it forwards for would make anyone this machine. So
an app lists it always.

```ts
features: [...access, devSignIn];
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Only the app's own code calls its 1 Action, `dev.sign-in`: its features, its schedules and the
system. Nobody outside does.

| Action the app calls | What it does                                                      |
| -------------------- | ----------------------------------------------------------------- |
| `dev.sign-in`        | Signs in by name, on this machine: the person, and a new session. |

What each Action takes (`features.json` has each whole schema):

| Action        | Required | Optional |
| ------------- | -------- | -------- |
| `dev.sign-in` | `name`   |          |

It answers 1 route over HTTP:

| Method    | Path          |
| --------- | ------------- |
| GET, POST | `/signin/dev` |

## Where it shows

It has no Views: it shows nowhere on its own.

## What it needs

Nothing to set. It reads `links`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`identity`](identity.md): add it too.

It ships with `pairz@1.0.0-rc.118`.

## Listing

It breaks 1 listing rule as it is:

- Route "/signin/dev" isn't under /dev-sign-in.
