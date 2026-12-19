---
title: "tiers"
description: "Tiers: how hard an app's agents think, chosen by budget rather than model by model."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# tiers

Tiers: how hard an app's agents think, chosen by budget rather than model by model.

```ts
import { tiers } from "@pairz/team";
```

## How it works

Agents don't hold models here: each does a kind of work, and a tier is a template giving each kind a
model chain (a model, its effort, and what's tried after it when it fails). Every conversation runs
on a tier.

- **The app** declares its tiers (`tiers`: each a title, what it's good for, an order, and a chain
  for each kind, as an agent's `model` takes one) and names its kinds (`tierKinds`:
  `{ north: { title: "Decides" } }`; the kinds are the tiers' keys, and an app agent of that name
  does that kind). Any other agent says which kind it does (`like`), else it does the app's first.
- **An org** keeps its own version of each tier (kinds' chains changed, a title), takes tiers away,
  makes new ones (`tiers.save`, `tiers.remove`, `tiers.restore`; `tierTemplate`), and adds kinds of
  work of its own, each based on one of the app's (`tiers.kind`; `tierKind`). Its owners and admins
  do; everyone in it reads them.
- **Which tier, first that applies:** the conversation's, the person's own default for new chats,
  the space's, the org's, then the tier the org's plan gives (the `planTier` resource, which credits
  fills) (`tiers.choose`; `modelChoice`, by name, never copies). The org says what its members may
  use (`tiers.cap`): every tier, tiers up to one (its owners and admins aren't bound by that), or
  only its default (every chat runs on it). Its budget bounds what anyone spends. Its tiers' order
  is its own to change (`tiers.order`).
- **Every turn:** chat asks `tiers.model` through its `agentModel` resource, for every agent, with
  the kind it works like. A change applies from each conversation's next reply.
- **On people's plans:** where the app has people's plans (providers with `harness`: Claude Code,
  ChatGPT…), a turn's chain goes with the plans its person has connected now (each `connectedPlans`
  source says), in one order for everyone (theirs: a maker's own plan before Cursor;
  `modelChoice.harnesses` lists them), by the models a plan said it runs, where it said (`served`).
  The tier's models run in its order, each on their plans that run it, then on credits. An org that
  wants members' subscriptions used whenever possible says so (`tiers.plansFirst`): every model on
  their plans before any on credits, then the tier's `fallbacks` (one model per maker) on their
  plans only. A tier names models; an entry naming a plan (`claude-plan/…`) stands for its model on
  plans only. `plansFor` is what a turn goes with, and `models.check` what a chain would try.

Its queries (`modelChoice.offered`, `modelChoice.agent`) show the tiers with what a typical message
comes to at the org's prices (the app's `typicalMessage`, measured, else a plain reply), and how far
the plan's credits go (`planCredits`).

```ts
features: [
  models,
  chat,
  ...access,
  tiers,
  defineFeature({
    name: "app",
    resources: {
      tierKinds: { north: { title: "Decides" }, east: { title: "Builds" } },
      tiers: {
        everyday: {
          title: "Everyday",
          description: "Quick answers, routine work, volume",
          order: 1,
          agents: { north: "anthropic/claude-haiku-5-5", east: "openai/gpt-6-luna" },
        },
        expert: {
          title: "Expert",
          description: "Hard problems, decisions that matter",
          order: 3,
          agents: {
            north: [{ model: "anthropic/claude-opus-5-5", effort: "medium" }, "openai/gpt-6.1-sol"],
            east: { model: "anthropic/claude-sonnet-5-5", effort: "high" },
          },
          // On members' plans only, where the org uses them whenever possible.
          fallbacks: ["anthropic/claude-opus-5-5", "openai/gpt-6.2-sol"],
        },
      },
    },
  }),
];
```

## What it keeps

It keeps 3 collections, each on the record: every change to one is an event.

| Collection     | Kept as   | Fields                                                                      |
| -------------- | --------- | --------------------------------------------------------------------------- |
| `modelChoice`  | documents | `at`, `cap`, `fixed`, `person`, `plansFirst`, `space`, `thread`, `tier`     |
| `tierKind`     | documents | `at`, `base`, `description`, `title`                                        |
| `tierTemplate` | documents | `agents`, `at`, `description`, `fallbacks`, `made`, `off`, `order`, `title` |

Its named queries read for callers, as the rules let them:

| Query                   | Who outside runs it                            |
| ----------------------- | ---------------------------------------------- |
| `modelChoice.agent`     | people, agents for a person, keys and routines |
| `modelChoice.harnesses` | people, agents for a person, keys and routines |
| `modelChoice.offered`   | people, agents for a person, keys and routines |

## What it lets callers do

Of its 9 Actions, people may call 8; agents, contacts and someone signed out may call none.

| Action             | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                           |
| ------------------ | ------ | ----- | ------- | ------ | --- | ------- | -------------------------------------------------------------------------------------- |
| `tiers.cap`        | yes    | no    | no      | no     | no  | no      | Sets what the org's members may use: every tier, tiers up to one, or only the default. |
| `tiers.choose`     | yes    | no    | no      | no     | no  | no      | Chooses the tier for the org, a space, a conversation or your new chats.               |
| `tiers.kind`       | yes    | no    | no      | no     | no  | no      | Adds or renames a kind of work of the org's own.                                       |
| `tiers.order`      | yes    | no    | no      | no     | no  | no      | Puts the org's tiers in order, lowest first.                                           |
| `tiers.plansFirst` | yes    | no    | no      | no     | no  | no      | Sets whether members' subscriptions are used whenever possible.                        |
| `tiers.remove`     | yes    | no    | no      | no     | no  | no      | Takes one of the app's tiers away from the org, or deletes one it made.                |
| `tiers.restore`    | yes    | no    | no      | no     | no  | no      | Puts one of the app's tiers back as the app has it.                                    |
| `tiers.save`       | yes    | no    | no      | no     | no  | no      | Saves one of the org's tiers: its version of the app's, or a new one.                  |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `tiers.model`: its features, its schedules and the system.

| Action the app calls | What it does                                            |
| -------------------- | ------------------------------------------------------- |
| `tiers.model`        | The model chain an agent thinks with in a conversation. |

What each Action takes (`features.json` has each whole schema):

| Action             | Required        | Optional                                                     |
| ------------------ | --------------- | ------------------------------------------------------------ |
| `tiers.cap`        |                 | `fixed`, `tier`                                              |
| `tiers.choose`     | `tier`          | `mine`, `space`, `thread`                                    |
| `tiers.kind`       | `base`, `title` | `description`, `kind`                                        |
| `tiers.model`      | `agent`         | `space`, `thread`                                            |
| `tiers.order`      | `tiers`         |                                                              |
| `tiers.plansFirst` | `on`            |                                                              |
| `tiers.remove`     | `tier`          |                                                              |
| `tiers.restore`    | `tier`          |                                                              |
| `tiers.save`       |                 | `description`, `fallbacks`, `from`, `kinds`, `tier`, `title` |

## Where it shows

It has no Views of its own: its front ends show it, [`tiers-web`](tiers-web.md).

- **What it adds to resources:** `agentModel` (`tiers`).

## What it needs

Nothing to set. It reads `agentSources`, `model`, `planCredits`, `planTier`, `provider`,
`tierKinds`, `tiers`, `typicalMessage` and `usage`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md) and [`spaces`](spaces.md): add them too.

It ships in a package of its own, `@pairz/team@1.0.0-rc.108`, for `pairz` `1.0.0-rc.108`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
