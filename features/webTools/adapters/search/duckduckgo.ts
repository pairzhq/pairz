/**
 * DuckDuckGo's HTML page as the `search` port: no key, no cost. It is a page
 * made for browsers, so it is asked as one (a coherent set of browser headers,
 * rotated between attempts) and read by its markup. A bot challenge, or a
 * page with neither results nor a "no results" notice, is a public error
 * the agent can read, not a crash: the page's markup is not an API, and
 * DuckDuckGo may turn a busy caller away.
 */
import { failure } from "../../../../runtime/mod.ts";
import type { SearchAdapter } from "../../contract.ts";
import {
  acceptLanguage,
  ENDPOINT,
  isChallenge,
  parse,
  pick,
  regionOf,
} from "../../lib/duckduckgo.ts";

const ATTEMPTS = 3;

const unavailable = () =>
  failure(
    "unavailable",
    "Search is unavailable right now; try read_page on a known site.",
    { public: true },
  );

const duckduckgo: SearchAdapter = {
  subject: "duckduckgo",
  async search({ connection, query, count, language, country, fetch, signal }) {
    const url = new URL(connection.endpoint ?? ENDPOINT);
    url.searchParams.set("q", query);
    const region = regionOf(language, country);
    if (region) url.searchParams.set("kl", region);
    const tried: string[] = [];
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      const profile = pick(tried);
      tried.push(profile.name);
      let html: string;
      try {
        const response = await fetch(url.href, {
          headers: {
            ...profile.headers,
            "Accept-Language": acceptLanguage(profile, language, country),
          },
          credentials: "omit",
          signal,
        });
        if (!response.ok) {
          // Turned away or busy: another set of headers may pass.
          if (attempt < ATTEMPTS && [403, 429, 500, 502, 503, 504].includes(response.status)) {
            continue;
          }
          throw unavailable();
        }
        html = await response.text();
      } catch (error) {
        if (signal.aborted || (error as { code?: string }).code) throw error;
        if (attempt < ATTEMPTS) continue;
        throw unavailable();
      }
      if (isChallenge(html)) {
        if (attempt < ATTEMPTS) continue;
        throw unavailable();
      }
      const results = parse(html, count);
      if (results.length) return results;
      // A search that found nothing says so; a page that says nothing isn't an answer.
      if (/no[- ]results|No results\./i.test(html)) return [];
      throw unavailable();
    }
    throw unavailable();
  },
};

export default duckduckgo;
