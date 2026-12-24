---
title: "plugins-pt-br"
description: "Plugins' words in Brazilian Portuguese (`plugins.*`."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# plugins-pt-br

Plugins' words in Brazilian Portuguese (`plugins.*`.

```ts
import { pluginsPtBr } from "@pairz/plugins/web";
```

## How it works

Plugins' words in Brazilian Portuguese (`plugins.*`: the package's WORDS.md): a feature of the
page's, after `pluginsWeb` and after Pairz's `ptBR`, so an app's own feature after it still has the
last word.

```ts
import { pluginsPtBr, pluginsWeb } from "@pairz/plugins/web";
await web({ root, features: [ptBR, webShell, spacesWeb, pluginsWeb, pluginsPtBr] });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `words` (`plugins.adds`, `plugins.agents`, `plugins.arriving`,
  `plugins.ask`, `plugins.atMost`, `plugins.boardFields`, `plugins.boardHas`, `plugins.boards`,
  `plugins.by`, `plugins.cantInstall`, `plugins.charges`, `plugins.choose`, `plugins.confirmNote`,
  `plugins.confirmPrices`, `plugins.confirmReaches`, `plugins.confirmTitle`, `plugins.connect`,
  `plugins.couldntLoad`, `plugins.empty`, `plugins.emptyTitle`, `plugins.everywhere`,
  `plugins.failed`, `plugins.first`, `plugins.follows`, `plugins.free`, `plugins.goOn`,
  `plugins.hasPrices`, `plugins.install`, `plugins.installed`, `plugins.installing`,
  `plugins.integrationTools`, `plugins.integrations`, `plugins.intro`, `plugins.kindAgent`,
  `plugins.kindBoard`, `plugins.kindIntegration`, `plugins.kindRoutine`, `plugins.kindSkill`,
  `plugins.kindTools`, `plugins.kindUses`, `plugins.look`, `plugins.managersInstall`,
  `plugins.noCharge`, `plugins.noMatch`, `plugins.notOffered`, `plugins.nothingReached`,
  `plugins.offered`, `plugins.open`, `plugins.others`, `plugins.perEvent`, `plugins.perOnce`,
  `plugins.perUse`, `plugins.progress`, `plugins.reaches`, `plugins.removing`,
  `plugins.routinePaused`, `plugins.routines`, `plugins.search`, `plugins.skills`,
  `plugins.startNote`, `plugins.startTitle`, `plugins.startWith`, `plugins.startWithout`,
  `plugins.startedNone`, `plugins.stopped`, `plugins.tab`, `plugins.tryAgain`, `plugins.turnOn`,
  `plugins.turnOnNote`, `plugins.uses`, `plugins.usual`, `plugins.version`, `plugins.welcomeAbout`,
  `plugins.welcomeTitle`, `plugins.whoCame`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

It builds on no other feature.

It ships in a package of its own, `@pairz/plugins@1.0.0-rc.119`, for `pairz` `1.0.0-rc.119`: install
it beside `pairz`.

## Listing

It keeps every listing rule.
