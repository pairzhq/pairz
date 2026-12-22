---
title: "accounts"
description: "Connected accounts: a person connects an outside account once, and agents working for them use it."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# accounts

Connected accounts: a person connects an outside account once, and agents working for them use it.

```ts
import { accounts } from "pairz/features/accounts";
```

## How it works

The first is their ChatGPT plan, as a model provider: agents run on it instead of the app's API key.

- **Accounts** (`account`): one per person and provider: who it is there (a label, a plan), how it
  stands (`connected`, `needs_reconnect`, `revoked`), when it was signed in and renewed. Its tokens
  are a private field, sealed with the app's `accounts.key` when it has one: no actor's read, no
  View and no event gets them, only this feature's Actions. Each person reads their own; nobody
  else, agents included, reaches anyone's.
- **Providers** are a resource (`accountProviders`): OAuth's endpoints, the client, its scopes, how
  to tell who the account is, the headers its token goes in, and the model providers it pays for.
  ChatGPT is declared; GitHub, Google and others are more of the same.
- **Connecting** (`account.connect`) is OAuth's code flow with PKCE, the state bound to the person
  who started it, used once, within ten minutes. The provider sends them back to the app's callback
  (this feature's route, `/accounts/callback/<provider>`: `account.callback`), or, for one that only
  sends people to a fixed address the app can't serve (ChatGPT's), they paste that address back
  (`account.complete`).
- **Renewing:** each account's timer renews its tokens before they run out (`account.refresh`), and
  a token used too close to its end is renewed first; one renewal at a time, never over a newer one.
  A refused refresh token leaves the account needing to be signed in again.
- **Disconnecting** (`account.disconnect`) asks the provider to end its tokens and removes the
  account.
- **Using it:** `account.token`, for trusted code only, answers the token (and headers) of whom a
  call is for: the person, or the person an agent works for. The `chatgpt` model provider asks it on
  every request; without a connection the call fails `account_missing`, and a list of models moves
  on. Its uses are metered as the person's plan's (`paid: "subscription"`), at no cost to the app.
  It's a plan (`harness`): a model list given the person's plans runs OpenAI's models on it first,
  and `account.connected` (trusted code only, the `connectedPlans` resource) says who has it.
- **An org's own keys for model providers** (`modelKey`, the models feature's `modelKeys` resource):
  its owners and admins add one (`modelKey.set`) for any provider that can take one; each is sealed
  as tokens are, kept per org and shows only its last characters; its agents' calls to that provider
  use it (`modelKey.open`, trusted code only), over the app's.
- `account.changed` says when an account is connected, lost or disconnected: the audit trail, with
  nothing secret in it.

Its web front end is `accountsWeb`: the Connected accounts page, and in a chat, a quiet word when
its agents run on your plan. Other front ends add sections to that page, below the providers, with
an `accountSections` resource (`{ <key>: { view, order } }`): computers' plans, signed in on the
person's own computers, are one.

```ts
features: [
  ...access,
  accounts,
  defineFeature({
    name: "app",
    resources: {
      accounts: { key: secrets.accountsKey },
      agents: { lead: { instructions, model: ["chatgpt/gpt-6.1-sol", "openai/gpt-6.1-sol"] } },
    },
  }),
];
```

## What it keeps

It keeps 3 collections, 1 of them on the record.

| Collection    | Kept as                    | Fields                                                                                                                    |
| ------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `account`     | documents                  | `connected`, `expires`, `label`, `person`, `plan`, `problem`, `provider`, `refreshed`, `rev`, `status`; private: `tokens` |
| `accountFlow` | in memory, gone on restart | `expires`, `person`, `provider`, `redirect`, `verifier`                                                                   |
| `modelKey`    | documents                  | `at`, `by`, `hint`, `person`, `provider`; private: `sealed`                                                               |

Its named queries read for callers, as the rules let them:

| Query               | Who outside runs it                            |
| ------------------- | ---------------------------------------------- |
| `account.providers` | people, agents for a person, keys and routines |
| `modelKey.mine`     | people, agents for a person, keys and routines |

## What it lets callers do

Of its 12 Actions, people may call 7; agents may call 1; contacts and someone signed out may call
none.

| Action               | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                |
| -------------------- | ------ | ----- | ------- | ------ | --- | ------- | --------------------------------------------------------------------------- |
| `account.callback`   | yes    | no    | no      | no     | no  | no      | Finishes connecting an account, once its provider sent the person back.     |
| `account.complete`   | yes    | no    | no      | no     | no  | no      | Finishes connecting an account from the address its sign-in ended at.       |
| `account.connect`    | yes    | no    | no      | no     | no  | no      | Starts connecting one of your accounts: where to sign in.                   |
| `account.disconnect` | yes    | no    | no      | no     | no  | no      | Disconnects one of your accounts, and asks its provider to end its sign-in. |
| `modelKey.may`       | yes    | yes   | no      | no     | yes | yes     | Whether you may change the org's keys for model providers.                  |
| `modelKey.remove`    | yes    | no    | no      | no     | no  | no      | Removes a key for a model provider: the org's, or your own (`mine`).        |
| `modelKey.set`       | yes    | no    | no      | no     | no  | no      | Adds or replaces a key for a model provider: the org's, or your own (mine). |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `account.connected`, `account.refresh`, `account.token`,
`modelKey.list` and `modelKey.open`: its features, its schedules and the system.

| Action the app calls | What it does                                                               |
| -------------------- | -------------------------------------------------------------------------- |
| `account.connected`  | The plans the person a call is for has connected (trusted code only).      |
| `account.refresh`    | Renews an account's tokens before they run out (its timer calls it).       |
| `account.token`      | The access token whom a call is for has at a provider (trusted code only). |
| `modelKey.list`      |                                                                            |
| `modelKey.open`      |                                                                            |

What each Action takes (`features.json` has each whole schema):

| Action               | Required              | Optional                 |
| -------------------- | --------------------- | ------------------------ |
| `account.callback`   | `provider`            | `code`, `error`, `state` |
| `account.complete`   | `address`, `provider` |                          |
| `account.connect`    | `provider`            | `origin`                 |
| `account.connected`  | nothing               |                          |
| `account.disconnect` | `provider`            |                          |
| `account.refresh`    | `account`             |                          |
| `account.token`      | `provider`            | `person`                 |
| `modelKey.list`      | nothing               |                          |
| `modelKey.may`       | nothing               |                          |
| `modelKey.open`      | `provider`            | `person`                 |
| `modelKey.remove`    | `provider`            | `mine`                   |
| `modelKey.set`       | `key`, `provider`     | `mine`                   |

It answers 1 route over HTTP:

| Method | Path                           |
| ------ | ------------------------------ |
| GET    | `/accounts/callback/:provider` |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

It has no Views of its own: its front ends show it, [`accounts-web`](accounts-web.md).

- **What it adds to resources:** `accountProviders` (`chatgpt`), `connectedPlans` (`accounts`),
  `cost` (`chatgpt/*`), `modelKeys` (`list`, `may`, `open`), `provider` (`chatgpt`).

## What it needs

You set it in `resources.accounts`, and 1 is a secret, kept out of your code.

| Setting        | Type     | Required | What it is                                                                                                                               |
| -------------- | -------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `accounts.key` | `string` | no       | Secret. Seals people's tokens and the org's model keys at rest: any long secret, from the app's own (without it, they're kept unsealed). |
| `accounts.url` | `string` | no       | The app's address, for providers that send people back to it (else the page's own origin).                                               |

It also reads `accountProviders` and `org`, resource kinds the app and other features fill.

## What it requires

It builds on no other feature.

It ships with `pairz@1.0.0-rc.113`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- It emits `account.changed`. An account was connected, lost or disconnected.

## Listing

It keeps every listing rule.
