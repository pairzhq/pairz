---
title: "directory-member"
description: "`member(dir, org)`: the plugin each org's runtime gets from the directory (`dir`, its runtime) that serves it, beside the app's own plugins."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the plugin itself: run it again rather than edit this page. -->

# directory-member

`member(dir, org)`: the plugin each org's runtime gets from the directory (`dir`, its runtime) that
serves it, beside the app's own plugins.

The directory gives each org's runtime this plugin: `directory.member(dir, org)`. This page
describes it for an org named Acme.

```ts
import { directory } from "@pairz/directory";
```

## How it works

- **Which org it is** (`resources.org`: its id, name, kind and address, `/o/<org>`), and **where
  it's served** (`page.base`: its page, its `/connect` and its socket at its address).
- **Its cookies' names** (`resources.cookies`): identity's session goes by `s_<org>`, any other
  cookie by `<name>_<org>` (`visitor_<org>`), so one org's never reads another's. Today's names.
- **The app's own hosts** (`resources.hosts`, the directory's): a host an org claimed reaches only
  its host routes.
- **How it reaches the directory** (`resources.directory`): invitations, who leaves, its name, the
  hosts and names it claims, and gift codes.
- **Its `/enter`**, which only the directory's handoff opens.

## What it keeps

It keeps nothing of its own.

## What it lets callers do

It answers 1 route over HTTP:

| Method | Path     |
| ------ | -------- |
| POST   | `/enter` |

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `cookies` (`names`, `suffix`), `directory` (`cancel`, `claimCode`,
  `claimHost`, `claimName`, `invite`, `invites`, `leave`, `nameFree`, `releaseHost`, `releaseName`,
  `rename`), `org` (`base`, `id`, `kind`, `name`), `page` (`base`).

## What it needs

Nothing to set. It reads `hosts`, resource kinds the app and other plugins fill.

## What it requires

The runtime doesn't start without [`identity`](identity.md): add it too.

It ships in a package of its own, `@pairz/directory@1.0.0-rc.89`, for `pairz` `1.0.0-rc.89`: install
it beside `pairz`.

## Listing

It breaks 1 listing rule as it is:

- Route "/enter" isn't under /directory-member.
