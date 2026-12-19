---
title: "openapi"
description: "OpenAPI: an HTTP API's operations as Actions and as tools for agents, made from its OpenAPI 3 spec."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# openapi

OpenAPI: an HTTP API's operations as Actions and as tools for agents, made from its OpenAPI 3 spec.

Its Actions and tools come from your API's spec. This page describes
`openapi({ name: "trips", spec })` for a spec with 2 operations, `listTrips` and `getTrip`.

```ts
import { openapi } from "pairz/features/openapi";
```

## How it works

`openapi({ name, spec })` returns an ordinary feature with, for each operation:

- **an Action**, `<name>.<operationId>`, that makes the call: recorded, so a turn tried again after
  a failure gets the result of a call it already made rather than calling the API twice. Code calls
  it like any Action (`ctx.call("trips.getTrip", { tripId })`). A failed call says
  `HTTP <status>: <what the API said>` and carries `status`.
- **a tool**, `<name>_<operationId>`, that calls that Action. Agents get the ones they list in their
  `tools`; one no agent lists stays for code. Its input is one object: the path, query, header and
  cookie parameters and the JSON body's properties side by side (a body that isn't an object is
  `body`); its description, the operation's summary and description.

Its settings are the `openapi` resource, one entry per API, which an app patches per deployment:
`baseUrl` (the spec's first server otherwise), `headers` (static, or a hook computing them for each
call: auth), `query`, `timeout` (30 s), `maxBytes` (100 KB: a larger response fails rather than
flood a prompt), and `files`: fields holding a file (an image, as a data URL or base64), which a
tool keeps as a `file` of the conversation, giving the agent a reference instead (`maxFileBytes`,
`fileTypes`). A response that is a file is one too.

```ts
const trips = openapi({ name: "trips", spec, files: { getMap: ["image"] } });
features: [models, chat, trips, defineFeature({
  name: "app",
  resources: {
    openapi: { trips: { baseUrl: "https://api.example.com/v2", headers: { authorization } } },
    agents: { planner: { instructions, model, tools: ["trips_listTrips", "trips_getMap"] } },
    // A tool of its own, over the same Action.
    tools: { trips_getTrip: { ...trips.tools.getTrip, run: (input, ctx) => ctx.call(…) } },
  },
})]
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Only the app's own code calls its 2 Actions, `trips.getTrip` and `trips.listTrips`: its features,
its schedules and the system. Nobody outside does.

| Action the app calls | What it does                         |
| -------------------- | ------------------------------------ |
| `trips.getTrip`      | Reads a trip.                        |
| `trips.listTrips`    | Lists the trips that match a search. |

What each Action takes (`features.json` has each whole schema):

| Action            | Required | Optional |
| ----------------- | -------- | -------- |
| `trips.getTrip`   | `tripId` |          |
| `trips.listTrips` |          | `to`     |

Agents act through its 2 tools, as whoever they work for:

| Tool              | What it does                         | Calls | Offered to          |
| ----------------- | ------------------------------------ | ----- | ------------------- |
| `trips_getTrip`   | Reads a trip.                        |       | agents that list it |
| `trips_listTrips` | Lists the trips that match a search. |       | agents that list it |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

## Where it shows

It shows to the model through its tools.

- **Agents' tools:** `trips_getTrip`, `trips_listTrips`.

## What it needs

You set it in `resources.openapi`.

| Setting                       | Type                                       | Required | What it is                                                                                                                                                                                                                                                                        |
| ----------------------------- | ------------------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openapi.<name>.baseUrl`      | `string`                                   | no       | Where the API is; the spec's `servers[0].url` when not said.                                                                                                                                                                                                                      |
| `openapi.<name>.headers`      | `Record<string, string> \| OpenApiHeaders` | no       | Sent with every call, after the operation's own: static values, or a hook.                                                                                                                                                                                                        |
| `openapi.<name>.query`        | `Record<string, string>`                   | no       | Query parameters sent with every call (a key some APIs take in the URL).                                                                                                                                                                                                          |
| `openapi.<name>.timeout`      | `number`                                   | no       | How long a call may take, in ms (30 s).                                                                                                                                                                                                                                           |
| `openapi.<name>.maxBytes`     | `number`                                   | no       | The most a response may be, in bytes (100 KB), so a huge one can't flood an agent's prompt; a larger one fails. File fields count apart.                                                                                                                                          |
| `openapi.<name>.files`        | `Record<string, string[]>`                 | no       | By operation id, response fields that hold a file as a data URL or base64 (`["image"]`, `["data.*.b64_json"]`: `*` is every item). A tool saves them as files of its conversation and gives the agent a reference instead. A response that is a file (an image, a PDF) always is. |
| `openapi.<name>.maxFileBytes` | `number`                                   | no       | The most a file may be, decoded, and all of one response's together (10 MB).                                                                                                                                                                                                      |
| `openapi.<name>.fileTypes`    | `string[]`                                 | no       | Media types a file may have (`image/*` matches every image); see `FILE_TYPES`.                                                                                                                                                                                                    |

## What it requires

The runtime doesn't start without [`chat`](chat.md): add it too.

It ships with `pairz@1.0.0-rc.111`.

## Listing

It keeps every listing rule.
