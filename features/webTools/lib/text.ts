/**
 * A page's readable text: its title, the main text without scripts, styles
 * or navigation, and its links. A small tag scanner, not a DOM: pages are
 * read for what they say, and the web runs in Deno, Node, Bun and workerd.
 */

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  copy: "©",
};

export function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : +name.slice(1);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/** Elements whose content is never text for a reader. */
const DROP = "script|style|noscript|template|svg|iframe|object|embed|canvas|select|button";
/** Elements that are a page's furniture, not its text. */
const CHROME = "nav|header|footer|aside|form|dialog";
const BLOCK =
  "p|div|section|article|main|li|ul|ol|table|tr|h[1-6]|br|hr|blockquote|pre|figure|figcaption|dt|dd|dl|details|summary";

// A page's HTML may be written to make a regular expression slow (a million `<a` and no `>`), so
// what follows goes over it once: a tag is looked for only where a `>` comes after it, and a search
// for an end that found none isn't made again.

/** Each `open …close`, in order; what's inside one isn't looked at again. Both are global. */
function* spans(html: string, open: RegExp, close: RegExp) {
  const last = html.lastIndexOf(">") + 1;
  const tagged = html.slice(0, last);
  for (let from = 0;;) {
    open.lastIndex = from;
    const start = open.exec(tagged);
    if (!start) return;
    close.lastIndex = open.lastIndex;
    const end = close.exec(tagged);
    if (!end) return;
    from = close.lastIndex;
    yield {
      at: start.index,
      tag: start[0],
      inner: html.slice(open.lastIndex, end.index),
      end: from,
    };
  }
}

/** The HTML with each `open …close` as `to` says. */
function replaced(
  html: string,
  open: RegExp,
  close: RegExp,
  to: (inner: string, tag: string) => string,
): string {
  let out = "", from = 0;
  for (const span of spans(html, open, close)) {
    out += html.slice(from, span.at) + to(span.inner, span.tag);
    from = span.end;
  }
  return out + html.slice(from);
}

/** Every tag this expression matches (it ends in `[^>]*>`), replaced. */
function tags(html: string, tag: RegExp, by: string): string {
  const last = html.lastIndexOf(">") + 1;
  return html.slice(0, last).replace(tag, by) + html.slice(last);
}

const untagged = (html: string): string => tags(html, /<[^>]*>/g, "");

/**
 * Removes `<tag …>…</tag>` for these tags, nested ones too. A closing tag ends the last one opened,
 * or nothing: one never closed swallows nothing, and its stray tag goes with the rest.
 */
function without(html: string, names: string): string {
  const tag = new RegExp(`<(?:/(${names})\\s*>|(${names})\\b)`, "gi");
  const open: { name: string; at: number }[] = [];
  const cuts: [number, number][] = [];
  for (let m; (m = tag.exec(html));) {
    if (m[2]) {
      const end = html.indexOf(">", tag.lastIndex);
      if (end < 0) break;
      open.push({ name: m[2].toLowerCase(), at: m.index });
      tag.lastIndex = end + 1;
    } else if (open.at(-1)?.name === m[1].toLowerCase()) {
      const { at } = open.pop()!;
      while (cuts.length && cuts.at(-1)![0] > at) cuts.pop();
      cuts.push([at, tag.lastIndex]);
    }
  }
  let out = "", from = 0;
  for (const [at, end] of cuts) {
    out += html.slice(from, at) + " ";
    from = end;
  }
  return out + html.slice(from);
}

/** What the page says is its content: from its first `<main>` or `<article>` to the last's end. */
function content(html: string): string | undefined {
  const ends: Record<string, number> = {};
  for (const m of html.matchAll(/<\/(main|article)\s*>/gi)) ends[m[1].toLowerCase()] = m.index;
  let end = -1;
  for (const m of html.matchAll(/<(main|article)\b/gi)) {
    if (end < m.index) end = html.indexOf(">", m.index);
    if (end < 0) return undefined;
    const last = ends[m[1].toLowerCase()];
    if (last > end) return html.slice(end + 1, last);
  }
  return undefined;
}

/** Words on one line. */
export const line = (text: string): string => text.replace(/\s+/g, " ").trim();

/** Text a tag's lines were put in, its spaces and empty lines made few. */
export const tidy = (text: string): string =>
  text
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

export type Readable = { title: string; text: string; links: { text: string; url: string }[] };

export function readable(html: string, base: URL): Readable {
  const [titled] = spans(html, /<title\b[^>]*>/gi, /<\/title>/gi);
  const title = line(decode(titled?.inner ?? ""));
  let body = replaced(html, /<!--/g, /-->/g, () => " ");
  body = replaced(body, /<!\[CDATA\[/g, /\]\]>/g, () => " ");
  body = without(body, DROP);
  const [head] = spans(body, /<head\b/gi, /<\/head\s*>/gi);
  if (head) body = body.slice(0, head.at) + " " + body.slice(head.end);
  // The main content when the page says which it is; else the page without its furniture.
  const main = content(body);
  if (main && untagged(main).trim().length > 200) body = main;
  else body = without(body, CHROME);

  const links: Readable["links"] = [];
  const seen = new Set<string>();
  body = replaced(body, /<a\b[^>]*>/gi, /<\/a\s*>/gi, (inner, tag) => {
    const label = line(decode(untagged(inner)));
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag.slice(2, -1));
    const raw = href && decode(href[1] ?? href[2] ?? href[3] ?? "").trim();
    if (raw && label && !/^(#|javascript:|mailto:|tel:|data:)/i.test(raw)) {
      try {
        const url = new URL(raw, base);
        if (/^https?:$/.test(url.protocol)) {
          url.hash = "";
          if (!seen.has(url.href) && links.length < 40) {
            seen.add(url.href);
            links.push({ text: label.slice(0, 100), url: url.href });
          }
        }
      } catch { /* not a link */ }
    }
    return inner;
  });

  const blocks = new RegExp(`</?(?:${BLOCK})\\b[^>]*>`, "gi");
  return { title, text: tidy(decode(untagged(tags(body, blocks, "\n")))), links };
}
