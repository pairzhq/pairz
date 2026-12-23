---
title: "work-pt-br"
description: "Work's words in Brazilian Portuguese (boards' and documents', `boards.*` and `documents.*`."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# work-pt-br

Work's words in Brazilian Portuguese (boards' and documents', `boards.*` and `documents.*`.

```ts
import { workPtBr } from "@pairz/work/web";
```

## How it works

Work's words in Brazilian Portuguese (boards' and documents', `boards.*` and `documents.*`: the
package's WORDS.md): a feature of the page's, after `boardsWeb` and `documentsWeb` and after Pairz's
`ptBR`, so an app's own feature after it still has the last word.

```ts
import { boardsWeb, documentsWeb, workPtBr } from "@pairz/work/web";
await web({ root, features: [ptBR, webShell, spacesWeb, boardsWeb, documentsWeb, workPtBr] });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `words` (`boards.tab`, `documents.tab`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

It builds on no other feature.

It ships in a package of its own, `@pairz/work@1.0.0-rc.119`, for `pairz` `1.0.0-rc.119`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
