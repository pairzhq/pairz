---
title: "directory-web"
description: "The directory's web front end, for apps that serve many orgs behind one address: it fills the web shell's `orgs` slot, and draws the org's pages."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# directory-web

The directory's web front end, for apps that serve many orgs behind one address: it fills the web
shell's `orgs` slot, and draws the org's pages.

```ts
import { directoryWeb } from "@pairz/directory/web";
```

## How it works

Add it beside the web shell's, in the browser; without it, the shell has no org switcher.

- **The switcher** (`orgs.switcher`), at the top of the sidebar beside the app's mark: the org
  you're in and your standing there; opened, your orgs (Personal first), invitations to join or
  decline in place, a new org, the org's settings, and for staff, every org. On the rail, the
  sidebar folded (`orgs.rail`), the org's face under the app's mark, opening the same.
- **Beside every page** (`orgs.overlay`): the dialog that makes an org, the short transition while
  the page goes into another and the word once it's there, and, while in an org as platform staff, a
  line along the top.
- **The shell's menu and palette** (`useShellOrgs`, the slot's hook): the person's email, the org's
  page and (for staff) every org, and orgs to switch to, invitations and a new org in the palette.
- **The org's page** (`org`, at `/org`): its name, your standing, and the sections front ends add
  (the shell's `orgSettings` resource: spaces' About and Members, usage's Usage), each for the roles
  it names. An org that's a partner has a section of the directory's own (`partner.org`).
- **Staff's console** (`console`, at `/console`): every org, to enter, rename, suspend, move, export
  or delete, gift codes of credits, partners with their links, paying them, and the plugin versions
  approved to set prices.

Its browser half (`useOrgs`, `enterOrg`, `refreshOrgs`…) is in its contract.ts, for it and for other
features' front ends. Its words keep the keys they had in the shell (`shell.<key>`; see
lib/web/words.ts).

```ts
await web({ features: [webShell, chatWeb, spacesWeb, directoryWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `console`, `org`, `orgs.overlay`, `orgs.rail`, `orgs.switcher`, `partner.org`.
- **What it adds to resources:** `orgSettings` (`partner`), `orgs` (`overlay`, `rail`, `switcher`,
  `use`).

## What it needs

Nothing to set. It reads `orgSettings`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`web-shell`](web-shell.md): add it too.

It ships in a package of its own, `@pairz/directory@1.0.0-rc.121`, for `pairz` `1.0.0-rc.121`:
install it beside `pairz`.

## Listing

It keeps every listing rule.
