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

- **What it adds to resources:** `cookies` (`names`, `suffix`), `directory` (`cancel`, `claimCode`,
  `claimHost`, `claimName`, `invite`, `invites`, `leave`, `nameFree`, `partner`, `pluginApproved`,
  `releaseHost`, `releaseName`, `rename`), `org` (`base`, `id`, `kind`, `name`).

## What it needs

Nothing to set. It reads `hosts`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`identity`](identity.md): add it too.

It ships in a package of its own, `@pairz/directory@1.0.0-rc.119`, for `pairz` `1.0.0-rc.119`:
install it beside `pairz`.

## Listing

It breaks 1 listing rule as it is:

- Route "/enter" isn't under /directory-member.
