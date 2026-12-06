---
title: "email-sign-in"
description: "Email sign-in: people make an account, sign in and set a new password with their email address, or a code sent to it (with identity and `email`)."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the plugin itself: run it again rather than edit this page. -->

# email-sign-in

Email sign-in: people make an account, sign in and set a new password with their email address, or a
code sent to it (with identity and `email`).

```ts
import { emailSignIn } from "pairz/plugins/access";
```

## How it works

- **Making an account:** `email.sign-up` sends a six-digit code, its password waiting for it;
  `email.verify` with the code makes the account and signs in. An address that has one gets a word
  saying so instead, with the same answer. `signUp: false` leaves only invitations.
- **Signing in:** `email.sign-in`, refused with `unverified` (and a new code sent) for an address
  not confirmed yet, the page's cue to ask for the code. With `signInByCode`, by a code instead:
  `email.code` sends one to an address someone has (with sign-up, to any), and `email.enter` signs
  in with it, confirming the address.
- **A new password:** `email.forgot` sends a code, answering the same for an address nobody has;
  `email.reset` with it sets the password, ends every other session and signs in.
- **Invitations:** trusted code (a webhook, once someone bought) calls `email.invite` for an
  address: its person, answered at once, and a link that works once for a day
  (`/#email-invite=<token>`), where they choose a password and arrive signed in (`email.accept`).
- **Moving in:** `email.import` brings a person with their password's hash as another app kept it
  (bcrypt's `$2a$`, `$2b$` or `$2y$`, as Rails, PHP and Parse keep it; Pairz 0.x's `salt:hash` hex,
  PBKDF2-SHA256 at 100,000), hashed again our way at their first sign-in.

- **Per host:** an app serving brands on hosts of their own says, per host, its name, sender, words
  and where links go (`hosts`); the page's steps say the host it was served on, and an invitation
  takes one.

Passwords are hashed with PBKDF2-SHA256 on WebCrypto, in six stages of 100,000 (workerd's most for
one): `pbkdf2-sha256$6x100000$<salt>$<hash>`. Codes and links' tokens are kept only as HMACs under
the app's secret (`links.secret`), each used once, codes for 15 minutes and five wrong tries.
Messages to an address, tries at it, and what one caller asks are limited (`too_many`). Hashes are a
private field (no event, no actor's read), and every Action whose input or answer holds a secret is
unrecorded. Only the system reads the plugin's collections.

Its routes are `GET /signin/email`, which tells the page it's here, `POST /signin/email` and its
steps under it, each one that ends signed in setting the session's cookie (identity's `signedIn`).
The page's sign-in screen offers it.

## What it keeps

It keeps 3 collections, 1 of them on the record.

| Collection    | Kept as                    | Fields                                                                                                       |
| ------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `email_code`  | documents                  | `email`, `purpose`, `hash`, `pending`, `name`, `tries`, `expires`, `until`, `at`; private: `hash`, `pending` |
| `email_login` | documents                  | `person`, `verified`, `hash`, `changed`, `at`; private: `hash`                                               |
| `email_rate`  | in memory, gone on restart | `count`, `until`                                                                                             |

## What it lets callers do

Only the app's own code calls its 12 Actions, `email.accept`, `email.code`, `email.enter`,
`email.forgot`, `email.import`, `email.invitation`, `email.invite`, `email.prune`, `email.reset`,
`email.sign-in`, `email.sign-up` and `email.verify`: its plugins, its schedules and the system.
Nobody outside does.

| Action the app calls | What it does                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------- |
| `email.accept`       | Uses an invitation's link: the password chosen, and a session.                              |
| `email.code`         | Sends a code to sign in with to an address, if it's someone's (or, with sign-up, anyone's). |
| `email.enter`        | Signs in with the code sent to the address: the person, and a new session.                  |
| `email.forgot`       | Sends a code to choose a new password, if the address has an account.                       |
| `email.import`       | Brings in a person with a confirmed address and their password's hash as it is.             |
| `email.invitation`   | Which address an invitation's link is for, while it works.                                  |
| `email.invite`       | The person for an address, sent a link to choose a password when they have none.            |
| `email.prune`        | Drops email sign-in's codes, links and counters that are past.                              |
| `email.reset`        | Sets a new password with the code sent to the address: a new session.                       |
| `email.sign-in`      | Signs in with an email and a password: the person, and a new session.                       |
| `email.sign-up`      | Starts an account: a code to the address, its password waiting for it.                      |
| `email.verify`       | Confirms an address with its code: the account, and a session.                              |

What each Action takes (`plugins.json` has each whole schema):

| Action             | Required                    | Optional                  |
| ------------------ | --------------------------- | ------------------------- |
| `email.accept`     | `token`, `password`         | `name`, `address`         |
| `email.code`       | `email`                     | `address`, `host`         |
| `email.enter`      | `email`, `code`             | `name`, `address`         |
| `email.forgot`     | `email`                     | `address`, `host`         |
| `email.import`     | `person`, `email`, `hash`   | `name`, `at`              |
| `email.invitation` | `token`                     | `address`                 |
| `email.invite`     | `email`                     | `name`, `person`, `host`  |
| `email.prune`      | nothing                     |                           |
| `email.reset`      | `email`, `code`, `password` | `address`                 |
| `email.sign-in`    | `email`, `password`         | `address`, `host`         |
| `email.sign-up`    | `email`, `password`         | `name`, `address`, `host` |
| `email.verify`     | `email`, `code`             | `address`                 |

It answers 9 routes over HTTP:

| Method    | Path                       |
| --------- | -------------------------- |
| GET, HEAD | `/signin/email`            |
| POST      | `/signin/email/accept`     |
| POST      | `/signin/email/code`       |
| POST      | `/signin/email/enter`      |
| POST      | `/signin/email/forgot`     |
| POST      | `/signin/email/invitation` |
| POST      | `/signin/email/reset`      |
| POST      | `/signin/email/sign-up`    |
| POST      | `/signin/email/verify`     |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

It has no Views: it shows nowhere on its own.

## What it needs

You set it in `resources.emailSignIn` and `resources.links`: 1 setting is required.

| Setting                    | Type                              | Required | What it is                                                                                                                                                                                                                                                                                                |
| -------------------------- | --------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `emailSignIn.signUp`       | `boolean`                         | no       | Whether people make an account themselves (`POST /signin/email/sign-up`); else only an invitation makes one (`email.invite`). Yes unless said.                                                                                                                                                            |
| `emailSignIn.signInByCode` | `boolean`                         | no       | Whether people may sign in with a code sent to their address, with no password (`email.code`, then `email.enter`); with `signUp`, that makes an account too. No unless said.                                                                                                                              |
| `emailSignIn.app`          | `string`                          | no       | What messages call the app (`{app}`): the host of the `links` origin unless said.                                                                                                                                                                                                                         |
| `emailSignIn.messages`     | `EmailSignInMessages`             | no       | The messages, by what they're for: a sign-up's code (`verify`), a new password's (`reset`), an invitation's link (`invite`), a sign-up for an address that has an account already (`exists`), and a code to sign in with (`signin`). English unless the app says; a later plugin patches one word of one. |
| `emailSignIn.hosts`        | `Record<string, EmailSignInHost>` | no       | Per host the page is served on (a brand's: `"brand.example"`), what changes there: its name, sender, words and links. The route says the host; a host not here says what the rest does.                                                                                                                   |
| `emailSignIn.limits`       | `object`                          | no       | How much one address, and one caller, may ask (`too_many` past it): messages to an address an hour (`sends`, 5); tries at a password, a code or a link for an address in 15 minutes (`tries`, 10); and everything one caller (by network address) asks in 15 minutes (`address`, 30).                     |
| `links`                    |                                   | yes      | emailSignIn needs the links resource ({ origin, secret }): its links go to the origin, and its codes are kept sealed with the secret.                                                                                                                                                                     |

Until it's set, the runtime doesn't start. With nothing set, its check says: "emailSignIn needs the
links resource ({ origin, secret }): its links go to the origin, and its codes are kept sealed with
the secret."

It also reads `email`, resource kinds the app and other plugins fill.

## What it requires

The runtime doesn't start without [`identity`](identity.md) and [`email`](email.md): add them too.

It ships with `pairz@1.0.0-rc.89`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `email.prune` calls `email.prune`, every 10m. Drops email sign-in's codes, links and counters that
  are past.

## Listing

It breaks 9 listing rules as it is:

- Route "/signin/email" isn't under /email-sign-in.
- Route "/signin/email/accept" isn't under /email-sign-in.
- Route "/signin/email/code" isn't under /email-sign-in.
- Route "/signin/email/enter" isn't under /email-sign-in.
- Route "/signin/email/forgot" isn't under /email-sign-in.
- Route "/signin/email/invitation" isn't under /email-sign-in.
- Route "/signin/email/reset" isn't under /email-sign-in.
- Route "/signin/email/sign-up" isn't under /email-sign-in.
- Route "/signin/email/verify" isn't under /email-sign-in.
