---
title: "identity"
description: "Identity: who people are and what proves it."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# identity

Identity: who people are and what proves it.

```ts
import { identity } from "pairz/features/identity";
```

## How it works

People sign in with a method (a feature, such as Google's), which makes a session. (Code acting as
someone calls with a developer key, the api feature's: every key has a scope.) Who a secret proves
is `credential.actor`: this feature's `who` asks it for a request's session cookie (the runtime
keeps the answer a few seconds), and trusted code may ask it too, then act as that:

```ts
const actor = await runtime.query("credential.actor", { secret }); // null: nobody
await runtime.call("chat.send", { text }, { actor });
```

A browser keeps its session in an httpOnly, Secure cookie (`session`, `__Host-session` wherever it's
Secure): a sign-in route sets it from a sign-in's session (`signedIn`), this feature's `who` says
who it is (`credential.actor`), and `POST /signout` ends it. It lasts 30 days, and again from each
`session.renew`, for an app that renews a session in use (the directory does). Secrets are kept only
as hashes; deleting a credential revokes it. People and credentials change only through these
Actions, never directly from outside (`direct`): a session proves someone, and an email is what
invitations find people by.

A sign-in method keeps what it verified about someone (`person.set`: their email), and features that
match people by email ask for it (`person.email`). A person sets the name they go by themselves
(`person.rename`), or clears it; sign-ins then leave it so. Each person reads only their own: nobody
learns who else has an account.

## What it keeps

It keeps 2 collections, each on the record: every change to one is an event.

| Collection   | Kept as   | Fields                                                |
| ------------ | --------- | ----------------------------------------------------- |
| `credential` | documents | `at`, `expires`, `hint`, `kind`, `person`, `staff`    |
| `person`     | documents | `accounts`, `at`, `email`, `name`, `named`, `picture` |

Its named queries read for callers, as the rules let them:

| Query              | Who outside runs it |
| ------------------ | ------------------- |
| `credential.actor` | the app's code      |
| `person.profile`   | the app's code      |

## What it lets callers do

Of its 7 Actions, people may call 2; agents, contacts and someone signed out may call none.

| Action          | Person | Agent | Contact | Anyone | Key | Routine | What it does                                     |
| --------------- | ------ | ----- | ------- | ------ | --- | ------- | ------------------------------------------------ |
| `person.rename` | yes    | no    | no      | no     | no  | no      | Sets the name you go by; an empty one clears it. |
| `session.end`   | yes    | no    | no      | no     | no  | no      | Ends the session whose secret is shown.          |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `credential.revoke`, `person.email`, `person.set`, `session.renew` and
`session.start`: its features, its schedules and the system.

| Action the app calls | What it does                                                                      |
| -------------------- | --------------------------------------------------------------------------------- |
| `credential.revoke`  | Ends every session of a person: they're out, wherever they're signed in.          |
| `person.email`       | The email a person proved when they signed in, if any.                            |
| `person.set`         | Keeps what a sign-in verified about a person: their email, their name.            |
| `session.renew`      | Renews a session in use, once a day at most: it lasts again as long as a new one. |
| `session.start`      | Starts a session for a verified person; its secret is returned once.              |

What each Action takes (`features.json` has each whole schema):

| Action              | Required | Optional                   |
| ------------------- | -------- | -------------------------- |
| `credential.revoke` | `person` |                            |
| `person.email`      | `person` |                            |
| `person.rename`     | `name`   |                            |
| `person.set`        | `person` | `email`, `name`, `picture` |
| `session.end`       | `secret` |                            |
| `session.renew`     | `secret` |                            |
| `session.start`     | `person` | `ms`, `staff`              |

It answers 2 routes over HTTP:

| Method | Path       |
| ------ | ---------- |
| GET    | `/me`      |
| POST   | `/signout` |

It also says who a request is (`who`) and adds rules every read and write keeps to (`guard`).

## Where it shows

It has no Views: it shows nowhere on its own.

## What it needs

Nothing to set: it works as it comes.

## What it requires

It builds on no other feature.

It ships with `pairz@1.0.0-rc.134`.

## Listing

It breaks 2 listing rules as it is:

- Route "/me" isn't under /identity.
- Route "/signout" isn't under /identity.
