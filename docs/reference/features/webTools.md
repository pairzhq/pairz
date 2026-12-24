---
title: "webTools"
description: "Web tools: agents that search the web and read a page, without a computer."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# webTools

Web tools: agents that search the web and read a page, without a computer.

```ts
import { webTools } from "pairz/features/webTools";
```

## How it works

`webTools` is an ordinary feature of two tools, which agents get by naming them in their `tools`:

- **`web_search`** `{ query, count?, language?, country? }` →
  `{ results:
  [{ title, url, snippet }] }`. Search is the `search` adapter port
  (`webTools.search.adapter`): `duckduckgo` (the default: DuckDuckGo's HTML page, no key, no cost,
  asked as a browser would; a bot challenge or an empty page is a public error telling the agent
  search is unavailable, and `language` with `country` set its region), `serper` (Serper.dev,
  optional; its key is `webTools.search.apiKey`) and `fake` (offline), all through `ctx.fetch`.
  Another engine (Brave, Google) is one more adapter under `adapters.search`.
- **`read_page`** `{ url, start?, details? }` → the page's final URL (after redirects), title, main
  text (without scripts, styles or navigation) and links, up to `pageChars` characters; a longer
  page says the `start` to read on from. The text is marked as data from the web, never
  instructions. A page that answers an error says its status (`HTTP 404`). With `details: true`, for
  checking the page itself: its title, description and language; whether it asks search engines not
  to list it (a robots meta, or the X-Robots-Tag header); its header, main and footer text; its
  forms, with where they send and their fields; its images, with their descriptions; and every link
  (the first 1,000), with its words, where on the page it is and where it leads, `tel:`, `mailto:`
  and `#` ones too. In parts, marked and counted the same. Scripts don't run, so what they'd draw
  isn't in it.

**Safe by design.** `read_page` fetches only http(s) URLs, through `ctx.fetch`, with no cookies and
an honest user agent. It resolves the host and refuses loopback, private, link-local (the metadata
address), carrier-grade, multicast and reserved addresses, in IPv4 and IPv6, on every redirect
(`redirects`, 4 at most); ports other than 80 and 443 unless the app lists them (`ports`); URLs with
a password. A page may take `timeout` (15 s) and `maxBytes` (2 MB), and be HTML or text (JSON, XML,
Markdown, CSV); a PDF or any other type is refused. One turn reads at most `readsPerTurn` (8) pages.
Resolving and fetching are two steps, so a host that changes its answer between them (DNS rebinding)
is not caught here: an app that must be sure puts the runtime behind an egress filter.

**What it uses.** A search is a `search` use (in the `agents` category), its subject the adapter's,
one `queries`, tagged as its turn's model calls are; the `modelUse` listeners and the `spending`
check are asked before it, as before a model call, and a refusal is final and stops the turn with
its reason, as for a model. Priced from resources: DuckDuckGo's is 0 unless the app sets it;
Serper's is the app's to set: `cost: { serper: { queries: 0.001, per: 1 } }`. Reading a page is
free, and limited.

```ts
features: [
  models,
  chat,
  usage,
  webTools,
  defineFeature({
    name: "app",
    resources: {
      webTools: { search: { adapter: "serper", apiKey: Deno.env.get("SERPER_KEY") } },
      cost: { serper: { queries: 0.001, per: 1 } },
      agents: { scout: { instructions, model, tools: ["web_search", "read_page"] } },
    },
  }),
];
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Agents act through its 2 tools, as whoever they work for:

| Tool         | What it does                                                              | Calls | Offered to          |
| ------------ | ------------------------------------------------------------------------- | ----- | ------------------- |
| `read_page`  | Reads a web page (http or https): its title, its main text and its links. |       | agents that list it |
| `web_search` | Searches the web.                                                         |       | agents that list it |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

Other features call it through its adapters: `search` (`duckduckgo`, `fake`, `serper`).

## Where it shows

Its Views show to the model.

- **To the model:** `tool:read_page`, `tool:web_search`.
- **Agents' tools:** `read_page`, `web_search`.
- **What it adds to resources:** `cost` (`duckduckgo`).

## What it needs

You set it in `resources.webTools`.

| Setting                 | Type       | Required | What it is                                                                                                                                                                     |
| ----------------------- | ---------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `webTools.search`       | `object`   | no       | The web search: its adapter (`duckduckgo` unless said; `serper`, `fake`), its key (Serper's, a secret), another endpoint, options, and the most results a search returns (10). |
| `webTools.timeout`      | `number`   | no       | How long a search or a page may take, in ms (15 s).                                                                                                                            |
| `webTools.maxBytes`     | `number`   | no       | The most of a page that is read, in bytes (2 MB); more fails.                                                                                                                  |
| `webTools.pageChars`    | `number`   | no       | How much text one `read_page` answer holds, in characters (20,000).                                                                                                            |
| `webTools.redirects`    | `number`   | no       | How many redirects a page may follow (4).                                                                                                                                      |
| `webTools.readsPerTurn` | `number`   | no       | How many pages one agent turn may read (8).                                                                                                                                    |
| `webTools.ports`        | `number[]` | no       | Ports besides 80 and 443 a page may be fetched on.                                                                                                                             |
| `webTools.userAgent`    | `string`   | no       | The user agent pages are asked with.                                                                                                                                           |
| `webTools.resolve`      | `Resolve`  | no       | Hosts whose addresses are looked up some other way (tests; a resolver over DoH).                                                                                               |

It also reads `spending`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md): add it too.

It ships with `pairz@1.0.0-rc.119`.

## Listing

It keeps every listing rule.
