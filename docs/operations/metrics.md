---
title: "Metrics"
description: "What the runtime and the app's features measure, the OpenTelemetry way: the meter, OTLP and Prometheus, and every metric recorded, pairz.transaction.duration included."
section: Operations
order: 3
---

# Metrics

The runtime and the app's features measure what they do. Nothing needs adding: each feature
instruments itself.

## The meter

Metrics follow OpenTelemetry's model: counters, histograms and gauges, aggregated in the process.
`createMetrics` makes the meter, with web standards only.

The host makes the meter and passes it to `createRuntime({ metrics })`, and to remote executors.
Feature code records with `ctx.metrics`.

```ts
import { createRuntime } from "pairz";
import { createMetrics, otlp } from "pairz/exporters";

const meter = createMetrics({
  resource: { "service.name": "my-app" },
  exporters: [otlp({ url: "http://localhost:4318" })],
});
const runtime = await createRuntime({ store, features, metrics: meter });
```

## Where they go

Exporters come from `pairz/exporters`:

- `otlp({ url })` sends OTLP/HTTP JSON to a collector.
- `exposition(meter)` answers Prometheus text. Serve it at `/metrics` as a feature's route:
  `routes: { "/metrics": exposition(meter) }`.

The meter exports every 60 seconds unless told otherwise (`interval`). A host without timers, such
as Workers, calls `flush` instead.

A collector that's down is logged and never fails the runtime.

## What's recorded

The runtime:

| Metric                       | Kind, unit       | By                                                                                                    | What it measures                                                                       |
| ---------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `pairz.job.duration`         | histogram, ms    | `kind` (`call`, `process`, `render`, `query`), `name`, `outcome` (`ok`, `error`, `lost`, `cancelled`) | jobs run on executors: Action calls, Processor deliveries, View renders, queries       |
| `pairz.op.duration`          | histogram, ms    | `kind`                                                                                                | executors' requests, as the owner served them                                          |
| `pairz.op.roundtrip`         | histogram, ms    | `kind`                                                                                                | the same requests, as executors waited for them                                        |
| `pairz.commit.duration`      | histogram, ms    | `path` (`command`, `transaction`)                                                                     | commits to the store                                                                   |
| `pairz.transaction.duration` | histogram, ms    | `outcome`                                                                                             | how long each transaction held open kept the store's writer                            |
| `pairz.events`               | counter          | `type`                                                                                                | events committed                                                                       |
| `pairz.processor.lag`        | gauge, `{event}` | `processor`                                                                                           | events a Processor has yet to finish                                                   |
| `pairz.executors`            | gauge            |                                                                                                       | executors connected                                                                    |
| `pairz.cache.reads`          | counter          | `result` (`hit`, `miss`)                                                                              | reads the owner's cache answered or passed to the store                                |
| `pairz.timer.lateness`       | histogram, ms    | `action`                                                                                              | how long after its time a timer's occurrence was called                                |
| `pairz.elevated.ops`         | counter          | `grant`                                                                                               | ops trusted code made as the system beyond the actor it acted for, or as a named grant |

`pairz.transaction.duration` is new in 1.0.0-rc.31. A transaction's outcome is `commit`, `abort`,
`idle` or `error`. A transaction left waiting on its code for 5 seconds, from an answer to its next
op, rolls back as `idle`.

`pairz.elevated.ops` is new in 1.0.0-rc.32. It counts the ops code makes past whom it acts for:
`ctx.as()` counts as `grant: "system"`, and `ctx.as(grant("chat.hand-over"))` as
`grant: "chat.hand-over"`. A Processor that runs as its own grant (`as`) counts under that grant.
Pairz's own grants are `chat.hand-over`, `chat.hand-back`, `web.budget`, and `push`, which the push
feature's Processors run as. A grant you didn't expect, or one growing fast, is worth a look.

Model calls, by OpenTelemetry's GenAI conventions:

| Metric                             | Kind, unit           | What it measures                                                     |
| ---------------------------------- | -------------------- | -------------------------------------------------------------------- |
| `gen_ai.client.operation.duration` | histogram, s         | how long model calls took                                            |
| `gen_ai.client.token.usage`        | histogram, `{token}` | tokens a model call used, by `gen_ai.token.type` (`input`, `output`) |
| `pairz.llm.time_to_first_token`    | histogram, s         | time to the first text or tool call of a streamed answer             |

Each is by `gen_ai.operation.name`, `gen_ai.provider.name` and `gen_ai.request.model`, and a failed
call's by `error.type` too.

Pairz's standard features:

| Metric                         | Kind, unit   | What it measures                                                                                   |
| ------------------------------ | ------------ | -------------------------------------------------------------------------------------------------- |
| `pairz.usage.cost`             | counter, USD | the cost of uses, as the usage feature rates them, by `type` and `subject`                         |
| `pairz.usage.price`            | counter, USD | the price of uses, as the usage feature rates them, before any price rule, by `type` and `subject` |
| `pairz.memory.recall_failures` | counter      | turns that went on without recalled memories because recall failed                                 |
| `pairz.engine.refused`         | counter      | tools of its own a plan's CLI asked to use, refused on a computer, by `engine`                     |

`pairz.engine.refused` is new in 1.0.0-rc.83. A plan's CLI has its own tools off and the agent's
allowed in its settings, so it never asks: a count above zero means a CLI's version asks anyway (see
[Agents on people's own plans](../guides/agents-on-peoples-plans.md#permissions-one-approval-system)).

## Metrics and what's billed

Metrics are for dashboards and alerts. What's billed is what events say was used (`Event.usage`):
read it with `usage.totals`.

## In Build Compass

[Chapter 19](../build-compass/part-5-many-people-shipped/19-shipping-it.md) gives Compass one meter
for every org, and sends the numbers to an OpenTelemetry collector when an endpoint is set.
