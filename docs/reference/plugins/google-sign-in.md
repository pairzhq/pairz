---
title: "google-sign-in"
description: "Google sign-in: `google.sign-in` turns a Google ID token into a person and a session (with the identity plugin)."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the plugin itself: run it again rather than edit this page. -->

# google-sign-in

Google sign-in: `google.sign-in` turns a Google ID token into a person and a session (with the
identity plugin).

```ts
import { googleSignIn } from "pairz/plugins/access";
```

## How it works

The `google` resource's `clientId` is your OAuth client's (or several): tokens issued for another
app are refused. Its routes: `GET /google` gives the page the first client id, for Google's button,
and `POST /signin/google` `{ idToken }` (what the button posts) sets the session's cookie.

```ts
plugins: [
  spaces,
  identity,
  googleSignIn,
  definePlugin({
    name: "app",
    resources: { google: { clientId: "1234.apps.googleusercontent.com" } },
  }),
];
const { session } = await runtime.call("google.sign-in", { idToken });
// Set-Cookie: __Host-session=<session>; HttpOnly; SameSite=Lax; Path=/; …; Secure
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Only the app's own code calls its 1 Action, `google.sign-in`: its plugins, its schedules and the
system. Nobody outside does.

| Action the app calls | What it does                                                    |
| -------------------- | --------------------------------------------------------------- |
| `google.sign-in`     | Signs in with a Google ID token: the person, and a new session. |

What each Action takes (`plugins.json` has each whole schema):

| Action           | Required  | Optional |
| ---------------- | --------- | -------- |
| `google.sign-in` | `idToken` |          |

It answers 2 routes over HTTP:

| Method    | Path             |
| --------- | ---------------- |
| GET, HEAD | `/google`        |
| POST      | `/signin/google` |

Other plugins call it through its adapters: `googleKeys` (`google`).

## Where it shows

It has no Views: it shows nowhere on its own.

## What it needs

You set it in `resources.google`: 1 setting is required.

| Setting           | Type                 | Required | What it is                                                                      |
| ----------------- | -------------------- | -------- | ------------------------------------------------------------------------------- |
| `google.clientId` | `string \| string[]` | yes      | Your OAuth client's id (or several): tokens issued for another app are refused. |

Until it's set, the runtime doesn't start. With nothing set, its check says: "set the google
resource's clientId."

## What it requires

The runtime doesn't start without [`identity`](identity.md): add it too.

It ships with `pairz@1.0.0-rc.89`.

## Listing

It breaks 2 listing rules as it is:

- Route "/google" isn't under /google-sign-in.
- Route "/signin/google" isn't under /google-sign-in.
