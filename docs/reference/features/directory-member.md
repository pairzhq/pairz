---
title: "directory-member"
description: "What an org's runtime is given of the directory: `dir`, the directory's runtime, and the org."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# directory-member

What an org's runtime is given of the directory: `dir`, the directory's runtime, and the org.

The directory gives each org's runtime this feature: `directoryMember(dir, org)`. This page
describes it for an org named Acme.

```ts
import { directoryMember } from "@pairz/directory";
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Of its 4 Actions, people may call all 4; agents may call 2; contacts and someone signed out may call
none.

| Action           | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                     |
| ---------------- | ------ | ----- | ------- | ------ | --- | ------- | -------------------------------------------------------------------------------- |
| `partner.choose` | yes    | no    | no      | no     | no  | no      | Chooses the plugin the orgs its link brings start with; null: the app's default. |
| `partner.is`     | yes    | yes   | no      | no     | yes | yes     | Whether this org is a partner, for those who run it and platform staff.          |
| `partner.mine`   | yes    | yes   | no      | no     | yes | yes     | The org as a partner: its link, plugins, counts and earnings, for who runs it.   |
| `partner.payee`  | yes    | no    | no      | no     | no  | no      | The payout provider's page where the partner says how it's paid.                 |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

What each Action takes (`features.json` has each whole schema):

| Action           | Required | Optional          |
| ---------------- | -------- | ----------------- |
| `partner.choose` | `plugin` |                   |
| `partner.is`     | nothing  |                   |
| `partner.mine`   | nothing  |                   |
| `partner.payee`  |          | `country`, `kind` |

It answers 1 route over HTTP:

| Method | Path     |
| ------ | -------- |
| POST   | `/enter` |

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `cookies` (`names`, `suffix`), `org` (`base`, `id`, `kind`,
  `name`).

## What it needs

You set it in `resources.directory`.

| Setting                 | Type               | Required | What it is                                                                                                                                                         |
| ----------------------- | ------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `directory.pool`        | `string`           | no       | The schema new orgs share (`"orgs"` unless said): a big org is placed apart by changing its placement.                                                             |
| `directory.staff`       | `string[]`         | no       | The emails of platform staff to start with.                                                                                                                        |
| `directory.partners`    | `object`           | no       | The share a new partner gets unless staff say another; none: staff say each one's.                                                                                 |
| `directory.payouts`     | `PayoutSettings`   | no       | How partners are paid; none: the app doesn't pay any (it also needs `operations.shares`).                                                                          |
| `directory.orgs`        | `Runtimes`         | no       | The orgs' runtimes (`runtimes(open)`), each opened with the org's own store and features, and `directoryMember(dir, org)`: the directory's routes forward to them. |
| `directory.lobby`       | `object`           | no       | What answers someone signed in nowhere, the sign-in page: a runtime with the page (`webPage`), or any fetch handler; without one, they're told to sign in (401).   |
| `directory.mcpRegistry` | `RegistrySettings` | no       | Keeps a copy of the MCP registry's list, for the orgs to search; none: it doesn't.                                                                                 |
| `directory.operations`  | `Operations`       | no       | What staff may do to an org's rows: move them to another placement, export them, drop them.                                                                        |

It also reads `hosts`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`identity`](identity.md): add it too.

It ships in a package of its own, `@pairz/directory@1.0.0-rc.120`, for `pairz` `1.0.0-rc.120`:
install it beside `pairz`.

## Listing

It breaks 1 listing rule as it is:

- Route "/enter" isn't under /directory-member.
