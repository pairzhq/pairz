/**
 * Web tools: agents that search the web and read a page, without a computer.
 * `webTools` is an ordinary feature of two tools, which agents get by naming
 * them in their `tools`:
 *
 * - **`web_search`** `{ query, count?, language?, country? }` → `{ results:
 *   [{ title, url, snippet }] }`. Search is the `search` adapter port
 *   (`webTools.search.adapter`): `duckduckgo` (the default: DuckDuckGo's
 *   HTML page, no key, no cost, asked as a browser would; a bot challenge
 *   or an empty page is a public error telling the agent search is
 *   unavailable, and `language` with `country` set its region), `serper`
 *   (Serper.dev, optional; its key is `webTools.search.apiKey`) and `fake`
 *   (offline), all through `ctx.fetch`. Another engine (Brave, Google) is
 *   one more adapter under `adapters.search`.
 * - **`read_page`** `{ url, start?, details? }` → the page's final URL (after
 *   redirects), title, main text (without scripts, styles or navigation) and
 *   links, up to `pageChars` characters; a longer page says the `start` to
 *   read on from. The text is marked as data from the web, never
 *   instructions. A page that answers an error says its status (`HTTP 404`).
 *   With `details: true`, for checking the page itself: its title,
 *   description and language; whether it asks search engines not to list it
 *   (a robots meta, or the X-Robots-Tag header); its header, main and footer
 *   text; its forms, with where they send and their fields; its images, with
 *   their descriptions; and every link (the first 1,000), with its words,
 *   where on the page it is and where it leads, `tel:`, `mailto:` and `#`
 *   ones too. In parts, marked and counted the same. Scripts don't run, so
 *   what they'd draw isn't in it.
 *
 * **Safe by design.** `read_page` fetches only http(s) URLs, through
 * `ctx.fetch`, with no cookies and an honest user agent. It resolves the
 * host and refuses loopback, private, link-local (the metadata address),
 * carrier-grade, multicast and reserved addresses, in IPv4 and IPv6, on
 * every redirect (`redirects`, 4 at most); ports other than 80 and 443
 * unless the app lists them (`ports`); URLs with a password. A page may take
 * `timeout` (15 s) and `maxBytes` (2 MB), and be HTML or text (JSON, XML,
 * Markdown, CSV); a PDF or any other type is refused. One turn reads at most
 * `readsPerTurn` (8) pages. Resolving and fetching are two steps, so a host
 * that changes its answer between them (DNS rebinding) is not caught here:
 * an app that must be sure puts the runtime behind an egress filter.
 *
 * **What it uses.** A search is a `search` use (in the `agents` category),
 * its subject the adapter's, one `queries`, tagged as its turn's model calls
 * are; the `modelUse` listeners and the `spending` check are asked before it, as
 * before a model call, and a refusal is final and stops the turn with its reason, as for a model.
 * Priced from resources: DuckDuckGo's is 0 unless the app sets it; Serper's is
 * the app's to set: `cost: { serper: { queries: 0.001, per: 1 } }`.
 * Reading a page is free, and limited.
 *
 * ```ts
 * features: [models, chat, usage, webTools, defineFeature({
 *   name: "app",
 *   resources: {
 *     webTools: { search: { adapter: "serper", apiKey: Deno.env.get("SERPER_KEY") } },
 *     cost: { serper: { queries: 0.001, per: 1 } },
 *     agents: { scout: { instructions, model, tools: ["web_search", "read_page"] } },
 *   },
 * })]
 * ```
 */
import type { Feature } from "../../runtime/mod.ts";
import { settingsOf } from "./lib/settings.ts";

export default {
  requires: ["chat"],
  check(merged) {
    const { adapter } = settingsOf(merged).search;
    if (!merged.adapters.search?.[adapter]) {
      throw new Error(
        `webTools: no search adapter "${adapter}" (have: ${
          Object.keys(merged.adapters.search ?? {}).join(", ")
        })`,
      );
    }
  },
} satisfies Partial<Feature>;
