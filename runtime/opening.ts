/**
 * What a browser shows while what it asked for isn't ready: a small page that
 * says so and asks again by itself, a 503 like any answer "later". It's what
 * people see while a unit opens (`runtimes`, `serve`), in English or
 * Portuguese, as their browser asks.
 */

/**
 * Whether a GET is a browser navigating (`Sec-Fetch-Mode: navigate`; or for a document, as some
 * say of one their service worker passed on), or, from one that doesn't say, one asking for a page
 * (`Accept` with HTML).
 */
export function navigating(request: Request): boolean {
  if (request.method !== "GET") return false;
  const mode = request.headers.get("sec-fetch-mode");
  if (mode !== null) {
    return mode === "navigate" || request.headers.get("sec-fetch-dest") === "document";
  }
  return /text\/html/.test(request.headers.get("accept") ?? "");
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A page with a title and a line under it that asks again in `seconds`. */
export function waitingPage(
  request: Request,
  { title, line, seconds, lang = "en" }: {
    title: string;
    line?: string;
    seconds: number;
    lang?: string;
  },
): Response {
  // The browser's own colours, light or dark: no app's theme is there yet.
  const page = `<!doctype html><html lang="${lang}"><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta http-equiv="refresh" content="${seconds}"><title>${escape(title)}</title>` +
    `<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;` +
    `place-items:center;font:16px/1.5 system-ui,sans-serif}main{max-width:28rem;` +
    `padding:24px;text-align:center}h1{font-size:20px;margin:0 0 8px}p{margin:0;` +
    `opacity:.7}</style>` +
    `<main><h1>${escape(title)}</h1>${line ? `<p>${escape(line)}</p>` : ""}</main></html>`;
  return new Response(request.method === "HEAD" ? null : page, {
    status: 503,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "retry-after": String(seconds),
    },
  });
}

const WORDS = {
  en: {
    opening: (name?: string) => name ? `Opening ${name}…` : "Opening…",
    upgrading: "It's getting ready for the new version. This happens once, and can take up to a " +
      "minute in a large org. Nothing is lost, and this page opens by itself.",
  },
  pt: {
    opening: (name?: string) => name ? `Abrindo ${name}…` : "Abrindo…",
    upgrading:
      "Estamos preparando tudo para a nova versão. Isso acontece uma vez só e pode levar " +
      "até um minuto em uma organização grande. Nada se perde, e esta página abre sozinha.",
  },
};

/** The first of the browser's languages there are words in. */
const languageOf = (request: Request): keyof typeof WORDS =>
  (request.headers.get("accept-language") ?? "").split(",")
      .map((one) => one.trim().slice(0, 2).toLowerCase())
      .find((one) => Object.hasOwn(WORDS, one)) === "pt"
    ? "pt"
    : "en";

/**
 * While something opens, `name` it if its reader may know it; `upgrading`, when what an older
 * release stored is being made what this one reads, which is what takes long.
 */
export function openingPage(
  request: Request,
  { name, upgrading }: { name?: string; upgrading?: boolean } = {},
): Response {
  const lang = languageOf(request);
  return waitingPage(request, {
    title: WORDS[lang].opening(name),
    ...(upgrading ? { line: WORDS[lang].upgrading } : {}),
    seconds: 2,
    lang: lang === "pt" ? "pt-BR" : lang,
  });
}
