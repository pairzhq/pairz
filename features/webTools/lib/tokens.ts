/**
 * A page's HTML as the tags and text a browser reads in it: attributes in any case, with any quotes
 * or none; comments and scripts that hold tags; tags that are never closed. It goes over the page
 * once, whatever the page holds.
 */
import { decode } from "./text.ts";

export type Tag = {
  /** In small letters. */
  name: string;
  close: boolean;
  /** Closed as it opens (`<path/>`). */
  empty: boolean;
  /** An attribute's value; `""` when it has none, `undefined` when the tag hasn't it. */
  get(attribute: string): string | undefined;
  /** What's inside, for the elements whose content is only text (a title, a script). */
  raw?: string;
};

/** Elements whose content is text, whatever it looks like. */
const RAW = /^(script|style|noscript|iframe|noembed|noframes|textarea|title|xmp)$/;

export function* tokens(html: string): Generator<string | Tag> {
  const name = /<(\/?)([a-z][^\s/>]*)/iy;
  const attribute = /[\s/]*([^\s/>][^\s/>=]*)(\s*=\s*)?/y;
  const unquoted = /[^\s>]*/y;
  const end = /[\s/]*>/y;
  for (let at = 0; at < html.length;) {
    const next = html.indexOf("<", at);
    if (next < 0) return yield html.slice(at);
    if (next > at) yield html.slice(at, next);
    name.lastIndex = next;
    const m = name.exec(html);
    if (!m) {
      const comment = html.startsWith("<!--", next);
      if (!comment && !/[!?/]/.test(html[next + 1] ?? "")) {
        yield "<";
        at = next + 1;
        continue;
      }
      // `<!-->` is a comment too, and one never closed takes the rest, as it does in a browser.
      const over = comment ? html.indexOf("-->", next + 2) : html.indexOf(">", next);
      if (over < 0) return;
      at = over + (comment ? 3 : 1);
      continue;
    }
    at = name.lastIndex;
    const attributes = new Map<string, string>();
    for (;;) {
      attribute.lastIndex = at;
      const a = attribute.exec(html);
      if (!a) break;
      at = attribute.lastIndex;
      let value = "";
      if (a[2]) {
        const quote = html[at] === '"' || html[at] === "'" ? html[at] : "";
        const close = quote ? html.indexOf(quote, at + 1) : -1;
        if (close >= 0) {
          value = html.slice(at + 1, close);
          at = close + 1;
        } else {
          unquoted.lastIndex = at;
          value = unquoted.exec(html)![0];
          at = unquoted.lastIndex;
        }
      }
      // Written twice, the first counts.
      const key = a[1].toLowerCase();
      if (!attributes.has(key)) attributes.set(key, value);
    }
    end.lastIndex = at;
    if (!end.test(html)) return; // The page ends inside this tag.
    at = end.lastIndex;
    const tag: Tag = {
      name: m[2].toLowerCase(),
      close: !!m[1],
      empty: html[at - 2] === "/",
      get(key) {
        const value = attributes.get(key);
        return value === undefined ? undefined : decode(value).trim();
      },
    };
    // An icon's own `<title/>` is empty; a page's never is.
    if (!tag.close && RAW.test(tag.name) && !(tag.empty && tag.name === "title")) {
      const close = new RegExp(`</${tag.name}(?=[\\s/>])`, "gi");
      close.lastIndex = at;
      const over = close.exec(html)?.index ?? html.length;
      tag.raw = html.slice(at, over);
      at = over;
    }
    yield tag;
  }
}
