---
title: "password-sign-in"
description: "Password sign-in: people sign in by an identifier (a username, a badge number, a CPF) and a password, with the identity feature."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# password-sign-in

Password sign-in: people sign in by an identifier (a username, a badge number, a CPF) and a
password, with the identity feature.

```ts
import { passwordSignIn } from "pairz/features/password-sign-in";
```

## How it works

For staff and back-office apps, whose accounts an admin makes, or an import brings: nobody signs up,
and there's no email to reset by.

- **Accounts** are trusted code's: `password.set` `{ person, identifier,
  password?, name? }` makes
  or changes one (an admin's screen calls it through an Action of the app's that says who may),
  `password.import` brings one with the hash another app kept (bcrypt's `$2a$`, `$2b$`, `$2y$`;
  hashed again our way at the first sign-in), and `password.remove` takes one away, with every
  session. Each is atomic: an import calls them in its transaction, with identity's `person.set` and
  the app's own records, all or nothing.
- **Signing in:** `password.sign-in` `{ identifier, password }`, one refusal for anything wrong
  (`unauthorized`), as slow for an identifier nobody has. An identifier is read without spaces and
  case, and without what the `passwordSignIn` resource says to `ignore` (`".-/"` for a CPF).
- **A new password:** the person signed in changes theirs (`password.change`, with the one they
  have); an admin sets one (`password.set`). Either ends their other sessions.

Email sign-in shares its password hashing (PBKDF2-SHA256 in stages) and its limits, from its
contract: here, tries at an identifier, and what one caller asks, in 15 minutes
(`passwordSignIn.limits`). Hashes are a private field; Actions whose input or answer holds a secret
are unrecorded; only the system reads its collections. Its routes: `GET /signin/password` (it's
here, for the page, which then offers it) and `POST /signin/password`, which sets the session's
cookie, and `POST /signin/password/change`.

```ts
features: [
  ...access,
  passwordSignIn,
  defineFeature({
    name: "app",
    resources: { passwordSignIn: { ignore: ".-/" } },
  }),
];
await runtime.call("password.set", { person: "emp-7", identifier: "ana", password, name: "Ana" });
```

## What it keeps

It keeps 2 collections, 1 of them on the record.

| Collection       | Kept as                    | Fields                                             |
| ---------------- | -------------------------- | -------------------------------------------------- |
| `password_login` | documents                  | `at`, `changed`, `hash`, `person`; private: `hash` |
| `password_rate`  | in memory, gone on restart | `count`, `until`                                   |

## What it lets callers do

Of its 6 Actions, people may call 1; agents, contacts and someone signed out may call none.

| Action            | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                           |
| ----------------- | ------ | ----- | ------- | ------ | --- | ------- | ---------------------------------------------------------------------- |
| `password.change` | yes    | no    | no      | no     | no  | no      | Changes your password, with the one you have: your other sessions end. |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `password.import`, `password.prune`, `password.remove`, `password.set`
and `password.sign-in`: its features, its schedules and the system.

| Action the app calls | What it does                                                                       |
| -------------------- | ---------------------------------------------------------------------------------- |
| `password.import`    | Brings in someone by identifier with their password's hash as another app kept it. |
| `password.prune`     | Drops password sign-in's counters that are past.                                   |
| `password.remove`    | Removes someone's account by identifier: they sign in that way no more.            |
| `password.set`       | Makes or changes someone's account by identifier, and their password when given.   |
| `password.sign-in`   | Signs in with an identifier and a password: the person, and a new session.         |

What each Action takes (`features.json` has each whole schema):

| Action             | Required                       | Optional           |
| ------------------ | ------------------------------ | ------------------ |
| `password.change`  | `new`, `password`              | `address`          |
| `password.import`  | `hash`, `identifier`, `person` | `at`, `name`       |
| `password.prune`   | nothing                        |                    |
| `password.remove`  | `person`                       |                    |
| `password.set`     | `identifier`, `person`         | `name`, `password` |
| `password.sign-in` | `identifier`, `password`       | `address`          |

It answers 2 routes over HTTP:

| Method    | Path                      |
| --------- | ------------------------- |
| GET, HEAD | `/signin/password`        |
| POST      | `/signin/password/change` |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

It has no Views: it shows nowhere on its own.

## What it needs

You set it in `resources.passwordSignIn`.

| Setting                 | Type     | Required | What it is                                                                                                                                                                                   |
| ----------------------- | -------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `passwordSignIn.ignore` | `string` | no       | Characters an identifier is read without, wherever it's typed or set: `".-/"` for a CPF typed with its dots. Spaces never count, nor case.                                                   |
| `passwordSignIn.limits` | `object` | no       | How much one identifier, and one caller, may try (`too_many` past it): tries at an identifier's password in 15 minutes (`tries`, 10), and all one caller asks in 15 minutes (`address`, 30). |

## What it requires

The runtime doesn't start without [`identity`](identity.md): add it too.

It ships with `pairz@1.0.0-rc.113`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `password.prune` calls `password.prune`, every 10m. Drops password sign-in's counters that are
  past.

## Listing

It breaks 2 listing rules as it is:

- Route "/signin/password" isn't under /password-sign-in.
- Route "/signin/password/change" isn't under /password-sign-in.
