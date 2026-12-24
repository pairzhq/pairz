---
title: "models"
description: "Models: talking to models, one way for every kind."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# models

Models: talking to models, one way for every kind.

Its settings are the `provider` and `model` resources: each provider the app calls
(`resources.provider.<name>`: `apiKey`, `baseURL`, `headers`, `adapter`, `catalog`, `retry`…) and
aliases for models (`resources.model.<alias>`).
[Models and providers](../../reference.md#models-and-providers) has each field.

```ts
import { models } from "pairz/features/models";
```

## How it works

`llm` (text and tools), `embeddings` (text to vectors), `transcription` (speech to text) and `image`
(pictures from words and pictures) all name a model as `"provider/model"` with the settings to call
it with, declare each provider once as a `provider` resource, and let the models.dev catalog fill in
what it leaves out (see `lib/choice.ts`).

- **llm:** settings `effort`, `maxTokens`, `temperature`, `options`. Other features call it by name:
  `llm.stream` (chunks as they come, from a job) or `llm.generate` (the whole answer). Adapters by
  protocol: `openai` (Responses), `openai-compatible` (Chat Completions: DeepSeek, Groq, OpenRouter,
  Ollama…), `anthropic`, `gemini`, and `fake` for offline runs (`"fake/echo"`).
- **embeddings:** settings `dimensions`, `options`. `embeddings.embed`, from jobs, queries and
  Views. Adapters: `openai`, `openai-compatible`, and `hash` (offline, word overlap only:
  `"hash/words"`).
- **transcription:** settings `options` (extra form fields). `transcription.transcribe` (audio as
  base64). Adapters: `openai`, `openai-compatible`, and `fake` for offline runs.
- **image:** settings `options` (into the request as they are). `image.generate` { model, prompt,
  references?, count?, aspectRatio?, size?, tags? }: images from a prompt and images to work from
  (one made here, a file the caller may read, or inline), kept in the `image` collection and
  answered by id, media type and size, with what the model said. It's recorded, so a job run again
  doesn't pay twice. A model that refuses (its safety rules) fails `image_refused`, for good; one
  that makes nothing fails `no_image`, after the next has tried. Adapters: `gemini`
  (generateContent, `gemini-3-pro-image`…), `openai` (`gpt-image-2`…), and `fake` for offline runs
  (`"fake/image"`).

Other features' startup checks ask `models.check` about the models they're configured with; the
usage feature asks `models.price` what the catalog says a model costs. `models.offered` lists what
an agent can be given, `models.efforts` the efforts a model takes, and `models.plans` the app's
plans, each with the models it pays for.

Where another feature keeps orgs' own keys (the `modelKeys` resource), any provider in the catalog
with an address of its own and a protocol we speak can be chosen, and an org's key for a provider
goes on its calls, over the app's (`lib/choice.ts`). Those uses are tagged `paid: "own-key"`.

A list of models is tried in order. Given a person's plans (`harnesses`: providers with `harness`,
like `claude-plan` or `chatgpt`), each model runs on theirs that serve it, then on its API, model by
model; with `plansFirst`, on every plan before any API, and `planFallbacks` after the list, on plans
only. A `connectedPlans` resource says which they have, and which models those that said so run
(`served`).

Any feature adds adapters of its own under `adapters.llm`, `adapters.embeddings`,
`adapters.transcription` or `adapters.image`.

Before every call, of any port, whoever plugs into the `modelUse` resource may refuse it, and so may
the `spending` check (an org's limits: it's told the call's `type`, `subject` and `tags`) unless the
org's own key pays; after it, they hear what it used, in the job that made it (the usage feature
rates it, and keeps it on that job's event).

## What it keeps

It keeps 1 collection.

| Collection | Kept as   | Fields                                        |
| ---------- | --------- | --------------------------------------------- |
| `image`    | documents | `at`, `data`, `model`, `size`, `tags`, `type` |

## What it lets callers do

Of its 12 Actions, people may call 3; agents may call 2; contacts and someone signed out may call
none.

| Action           | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                      |
| ---------------- | ------ | ----- | ------- | ------ | --- | ------- | --------------------------------------------------------------------------------- |
| `llm.test`       | yes    | no    | no      | no     | no  | no      | Tries one model your own plan pays for with a short question, to show it answers. |
| `models.offered` | yes    | yes   | no      | no     | yes | yes     | The providers and models an agent can be given.                                   |
| `models.plans`   | yes    | yes   | no      | no     | yes | yes     | The app's plans, in their order, each with the models it pays for.                |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `embeddings.embed`, `image.generate`, `llm.generate`, `llm.stream`,
`models.check`, `models.efforts`, `models.keyable`, `models.price` and `transcription.transcribe`:
its features, its schedules and the system.

| Action the app calls       | What it does                                                                   |
| -------------------------- | ------------------------------------------------------------------------------ |
| `embeddings.embed`         | Vectors for texts.                                                             |
| `image.generate`           | Images from a prompt and images to work from, kept and named by id.            |
| `llm.generate`             | One model call: the whole answer (and its deltas on a channel, when named).    |
| `llm.stream`               | One model call, streamed: for a job in the same process.                       |
| `models.check`             | Throws what's wrong with a model for a port; for llm, the models it would try. |
| `models.efforts`           | The efforts the catalog says a model takes; null when it doesn't say.          |
| `models.keyable`           | Whether a key can be brought for a provider.                                   |
| `models.price`             | A model's price in the catalog, by its catalog id.                             |
| `transcription.transcribe` |                                                                                |

What each Action takes (`features.json` has each whole schema):

| Action                     | Required                 | Optional                                             |
| -------------------------- | ------------------------ | ---------------------------------------------------- |
| `embeddings.embed`         | `input`, `model`         | `tags`                                               |
| `image.generate`           | `model`, `prompt`        | `aspectRatio`, `count`, `references`, `size`, `tags` |
| `llm.generate`             | `messages`, `model`      | `instructions`, `stream`, `tags`, `tools`            |
| `llm.stream`               | `messages`, `model`      | `instructions`, `tags`, `tools`                      |
| `llm.test`                 | `model`                  |                                                      |
| `models.check`             | `model`, `port`          |                                                      |
| `models.efforts`           | `model`                  |                                                      |
| `models.keyable`           | `provider`               |                                                      |
| `models.offered`           |                          | `model`, `plans`, `provider`, `search`               |
| `models.plans`             | nothing                  |                                                      |
| `models.price`             | `catalog`                |                                                      |
| `transcription.transcribe` | `audio`, `model`, `type` | `filename`, `language`, `prompt`, `tags`             |

Other features call it through its adapters: `embeddings` (`hash`, `openai`, `openai-compatible`),
`image` (`fake`, `gemini`, `openai`), `llm` (`anthropic`, `fake`, `gemini`, `openai`,
`openai-compatible`), `transcription` (`fake`, `openai`, `openai-compatible`).

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `provider` (`fake`, `hash`).

## What it needs

Nothing to set. It reads `connectedPlans`, `model`, `modelKeys`, `modelUse`, `provider`, `spending`
and `usage`, resource kinds the app and other features fill.

## What it requires

It builds on no other feature.

It ships with `pairz@1.0.0-rc.119`.

## Listing

It keeps every listing rule.
