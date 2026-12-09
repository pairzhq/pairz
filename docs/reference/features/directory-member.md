---
title: "directory-member"
description: "`member(dir, org)`: the feature each org's runtime gets from the directory (`dir`, its runtime) that serves it, beside the app's own features."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# directory-member

`member(dir, org)`: the feature each org's runtime gets from the directory (`dir`, its runtime) that
serves it, beside the app's own features.

The directory gives each org's runtime this feature: `directory.member(dir, org)`. This page
describes it for an org named Acme.

```ts
import { directory } from "@pairz/directory";
```

## How it works

- **Which org it is** (`resources.org`: its id, name, kind and address, `/o/<org>`, where what needs
  no browser's session reaches it: a computer). Where its page is served comes with each request,
  the base the directory's way to it says.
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
  `rename`), `org` (`base`, `id`, `kind`, `name`).

## What it needs

Nothing to set. It reads `hosts`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`identity`](identity.md): add it too.

It ships in a package of its own, `@pairz/directory@1.0.0-rc.95`, for `pairz` `1.0.0-rc.95`: install
it beside `pairz`.

## Listing

It breaks 1 listing rule as it is:

- Route "/enter" isn't under /directory-member.
