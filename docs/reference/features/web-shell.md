---
title: "web-shell"
description: "The web shell: the web's root View, which the web host observes for the address it's at."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# web-shell

The web shell: the web's root View, which the web host observes for the address it's at.

```ts
import { webShell } from "pairz/features/web-shell";
```

## How it works

A sidebar of what features put there (the `sidebar` resource: `{ title?, view, order? }`, each shown
as its View, under its title if it has one), who's signed in, and the main area: the address
`/<kind>/<id>` shows that kind's View for that document, `/` the `home` View, with the address's
parameters as `hints.query` (`?tab=files`). What's shown hears where the person works (`hints.in`,
from `?in=`; on a space's page, `/space/<id>`, that space); the sidebar's Views, the address too
(`hints.path`). On a phone, the sidebar is a drawer. Any kind without a web View of its own shows
field by field.

On a wide screen the sidebar folds to a rail of icons, and back: from the button at its top, with ⌘B
(Ctrl+B elsewhere), or from the palette. The rail has the app's mark, unfolding, Search, what
sections offer there (a section's `rail`: a View of the toolkit's `RailItem`s, given the sidebar's
hints, read only while the rail shows: chat's new chat, spaces' faces), and the person's face with
their menu. This browser keeps it as the person left it; until they choose, the `shell` resource
says how it starts (`{ sidebar: "rail" }`; whole by default).

The shell owns one side panel, beside the pages that offer it (the `panel` resource): its View gets
item `{ _id }` and hints `{ in, mode: "panel" }`, the space the person works in, and is shown only
while it's open. A button at the page's top right opens and closes it (a page keeps its header clear
of it by `--pairz-inset-end`); the person drags it wider, and this browser keeps it as they left it.
On a phone, it's a sheet.

And the command palette (⌘K, Ctrl+K elsewhere, or Search in the sidebar), which front ends fill
through the `palette` resource: a View each, given hints `{ search, in, path, page, query }` (what's
typed; the space; the address; the page open, `{ kind, id }`; its parameters), that returns the
groups of items it offers there (`PaletteGroup[]`, from `hosts/web`): a place to go, something to do
(an Action), or a step of its own, such as "Move to…" then a space. Groups with the same heading are
one. By custom, their `order`: 10 for what's open ("This chat", "This space"), 20 and 30 for where
to go ("Spaces", "Chats"), 40 for making something ("Create"), 90 for the shell's own ("General":
the panel, the sidebar, signing out).

Who's signed in shows by their name (with none, their email; never their id), and has a menu: their
name, which they change or clear there (identity's `person.rename`), what front ends put there (the
`userMenu` resource: `{ label, icon?, href, order? }`, pages of the person's own, such as Connected
accounts), then signing out.

Where the page comes in several languages, the `languages` resource gives Settings (`/settings`) the
choice: each by its code, with its own name and the page that shows it
(`{ label, href, current? }`). With fewer than two, or without it, there's none.

The shell knows no orgs. Where the app serves many, the front end that knows them fills the `orgs`
slot (`@pairz/directory`'s `directoryWeb`): its switcher at the top of the sidebar, beside the app's
mark (and on the rail, its `rail`, under the mark); its overlay beside every page; and, from its
hook, groups in the palette and the person's email. The org's own pages are its switcher's to link,
never the person's menu's: that front end draws the org's page (`/org`), made of sections front ends
add (the `orgSettings` resource: `{ title, view, icon?, order?, roles? }`, each a View given item
`{ _id }` and hints `{ org, role, staff, mode }`), and staff's console (`/console`). The person's
standing in the org (spaces' `org.me`) is `useStanding`, for any front end. The resource kinds'
shapes are in contract.ts.

```ts
resources: {
  sidebar: { spaces: { title: "Spaces", view: "web.spaces", rail: "spaces.rail" } },
  shell: { sidebar: "rail" },
  panel: { view: "space.panel", on: ["thread"], title: "Space" },
  palette: { spaces: { view: "spaces.palette", order: 10 } },
  orgSettings: { members: { title: "Members", view: "org.members", icon: "users", order: 20 } },
  orgs: { switcher: "orgs.switcher", rail: "orgs.rail", overlay: "orgs.overlay", use: useShellOrgs },
  userMenu: { accounts: { label: "Connected accounts", icon: "lock", href: "/accounts" } },
  languages: {
    en: { label: "English", href: "/?lang=en", current: true },
    pt: { label: "Português", href: "/?lang=pt" },
  },
}
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `settings`, `web.default`, `web.shell`.

## What it needs

Nothing to set: it works as it comes.

## What it requires

It builds on no other feature.

It ships with `pairz@1.0.0-rc.131`.

## Listing

It keeps every listing rule.
