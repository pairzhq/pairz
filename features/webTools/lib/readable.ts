/**
 * A page's readable text: its title, the main text without scripts, styles
 * or navigation, and its links: what the page says (`details` is what it is).
 */
import { decode, line, tidy } from "./text.ts";
import { type Tag, tokens } from "./tokens.ts";

export type Readable = { title: string; text: string; links: { text: string; url: string }[] };

/** Elements whose content is never text for a reader. */
const DROP = /^(head|script|style|noscript|template|svg|iframe|object|embed|canvas|select|button)$/;
/** Elements that are a page's furniture, not its text. */
const CHROME = /^(nav|header|footer|aside|form|dialog)$/;
const BLOCK =
  /^(p|div|section|article|main|li|ul|ol|table|tr|h[1-6]|br|hr|blockquote|pre|figure|figcaption|dt|dd|dl|details|summary)$/;

type Piece = string | Tag;

/** The most a page's tags and texts it reads: more is no page for a reader, only memory. */
const MOST = 200_000;

/** The page's tags and texts, in order. */
function read(html: string): Piece[] {
  const page: Piece[] = [];
  for (const piece of tokens(html)) {
    if (page.push(piece) >= MOST) break;
  }
  return page;
}

/**
 * The page without these elements, nested ones too. A closing tag ends the last one opened, or
 * nothing: one never closed swallows nothing.
 */
function without(page: Piece[], names: RegExp): Piece[] {
  const out: Piece[] = [];
  const open: { name: string; at: number }[] = [];
  for (const piece of page) {
    if (typeof piece === "string" || !names.test(piece.name)) out.push(piece);
    else if (!piece.close) open.push({ name: piece.name, at: out.push(piece) - 1 });
    else if (open.at(-1)?.name === piece.name) {
      out.length = open.pop()!.at;
      out.push(" ");
    }
  }
  return out;
}

/** What the page says is its content: from its first `<main>` or `<article>` to the last's end. */
function content(page: Piece[]): Piece[] | undefined {
  const is = (close: boolean) => (piece: Piece) =>
    typeof piece !== "string" && piece.close === close && /^(main|article)$/.test(piece.name);
  const from = page.findIndex(is(false));
  const to = page.findLastIndex((p) =>
    is(true)(p) && (p as Tag).name === (page[from] as Tag)?.name
  );
  return from >= 0 && to > from ? page.slice(from + 1, to) : undefined;
}

/** What pieces of a page say, a line for each block. */
const said = (page: Piece[]) =>
  decode(page.map((p) => typeof p === "string" ? p : BLOCK.test(p.name) ? "\n" : "").join(""));

export function readable(html: string, base: URL): Readable {
  const all = read(html);
  const title = all.find((p) => typeof p !== "string" && p.name === "title") as Tag | undefined;
  let page = without(all, DROP);
  const main = content(page);
  page = main && said(main).trim().length > 200 ? main : without(page, CHROME);

  const links: Readable["links"] = [];
  const seen = new Set<string>();
  let from = -1;
  for (const [i, piece] of page.entries()) {
    if (typeof piece === "string" || piece.name !== "a") continue;
    if (!piece.close) {
      if (from < 0) from = i;
      continue;
    }
    if (from < 0) continue;
    const text = line(said(page.slice(from, i)));
    const raw = (page[from] as Tag).get("href");
    from = -1;
    if (!raw || !text || /^(#|javascript:|mailto:|tel:|data:)/i.test(raw)) continue;
    let url: URL;
    try {
      url = new URL(raw, base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(url.protocol)) continue;
    url.hash = "";
    if (seen.has(url.href) || links.length >= 40) continue;
    seen.add(url.href);
    links.push({ text: text.slice(0, 100), url: url.href });
  }
  return { title: line(decode(title?.raw ?? "")), text: tidy(said(page)), links };
}
