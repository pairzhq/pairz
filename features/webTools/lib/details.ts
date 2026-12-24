/**
 * A page as somebody checking it needs it: how it describes itself, its header, main and footer
 * text, its forms, its images and every link. `readable` answers "what does this page say"; this
 * answers "is this page right". Scripts don't run and styles aren't read, so what a script would
 * draw isn't here, and what a style hides is.
 */
import { decode, line, tidy } from "./text.ts";
import { type Tag, tokens } from "./tokens.ts";

type Part = "header" | "main" | "footer";
type Link = { words: string; aria: string; href: string };
type Label = { for?: string; words: string };
type Field = { tag: Tag; type: string; label?: Label };
type Form = { action: string; method: string; fields: Field[] };

/** The most of each that's listed; past it, how many more there are is said. */
const LINKS = 1000, IMAGES = 500, FORMS = 50, FIELDS = 500;
/** The most of a link's, a field's or an image's words, of an address, and of a description. */
const WORDS = 200, ADDRESS = 500, ABOUT = 1000;

const LINES =
  /^(p|div|section|article|main|nav|header|footer|aside|form|fieldset|legend|label|button|address|li|ul|ol|table|caption|tr|br|hr|blockquote|pre|figure|figcaption|dt|dd|dl|details|summary|dialog|h[1-6])$/;
/** Elements whose content a browser doesn't show, or shows only where it can't do better. */
const UNSEEN = /^(svg|template|select|object|canvas|audio|video)$/;
/** Elements that say which part of the page they are. */
const PLACES = /^(main|article|section|aside|header|footer|nav)$/;

const cut = (text: string, most: number): string =>
  text.length > most ? `${text.slice(0, most)}…` : text;

/** Which part of the page is being read, from the elements that say so. */
function places(settle: () => void) {
  const open: string[] = [];
  const count: Record<string, number> = {};
  const inside = (...names: string[]) => names.some((name) => count[name] > 0);
  let part: Part = "main", begun = false;
  return {
    part: () => part,
    read({ name, close }: Tag) {
      if (close) {
        if (!count[name]) return;
        for (let last; last !== name;) count[last = open.pop()!]--;
        if (part === "header" && !inside("header", "nav")) part = "main";
        return;
      }
      const sectioned = inside("main", "article", "section", "aside");
      if (name === "main") begun = true, part = "main";
      else if (/^(article|h\d)$/.test(name) && !inside("header", "nav")) begun = true;
      if (name === "footer" && !sectioned) part = "footer";
      else if (/^(header|nav)$/.test(name) && !sectioned && !begun && part === "main") {
        // What came above the header, a bar of its own perhaps, is the header's.
        settle();
        part = "header";
      } else if (
        part === "footer" && !inside("footer") && /^(main|article|section|h\d)$/.test(name)
      ) {
        part = "main"; // The footer ended, and this isn't more of it.
      }
      if (!PLACES.test(name)) return;
      open.push(name);
      count[name] = (count[name] ?? 0) + 1;
    },
  };
}

/** Whether a robots meta or header asks not to be listed: `none`, or `noindex`, for any engine. */
const unlisted = (robots: string): boolean =>
  robots.split(",").some((rule) =>
    /^((googlebot|bingbot)\s*:\s*)?(noindex|none)$/i.test(rule.trim())
  );

function resolved(address: string, base: URL): URL | undefined {
  try {
    return new URL(address, base);
  } catch {
    return undefined;
  }
}

/**
 * What `read_page` answers with `details`, before it's cut in parts. `robots` is the answer's
 * X-Robots-Tag header.
 */
export function details(html: string, page: URL, robots = ""): string {
  let title: string | undefined, description: string | undefined, language: string | undefined;
  let base: string | undefined;
  const asks: string[] = [];
  const text: Record<Part, string[]> = { header: [], main: [], footer: [] };
  const links: Record<Part, Link[]> = { header: [], main: [], footer: [] };
  const images: { src: string; alt?: string }[] = [];
  const forms: Form[] = [];
  const loose: Field[] = [];
  const labels: Label[] = [];
  const total = { links: 0, images: 0, forms: 0, fields: 0 };
  let link: Link | undefined, form: Form | undefined, label: Label | undefined;
  let unseen = "", depth = 0;
  const place = places(() => {
    for (const piece of text.main) text.header.push(piece);
    for (const one of links.main) links.header.push(one);
    text.main = [];
    links.main = [];
  });

  /** Words on the page, for whatever is open to have them. */
  const say = (piece: string) => {
    text[place.part()].push(piece);
    // Only the first of them are shown: a link that's never closed doesn't gather the page.
    if (link && link.words.length < WORDS * 5) link.words += piece;
    if (label && label.words.length < WORDS * 5) label.words += piece;
  };
  const linked = (tag: Tag): Link => {
    const one = {
      words: "",
      aria: tag.get("aria-label") || tag.get("alt") || tag.get("title") || "",
      href: tag.get("href")!,
    };
    if (++total.links <= LINKS) links[place.part()].push(one);
    return one;
  };

  for (const token of tokens(html)) {
    if (typeof token === "string") {
      if (!unseen) say(decode(token).replace(/\s+/g, " "));
      continue;
    }
    const { name, close } = token;
    if (unseen === "svg" && LINES.test(name)) unseen = ""; // A page's own tag ends a drawing.
    if (unseen) {
      if (name === unseen && !token.empty) depth += close ? -1 : 1;
      // A drawing's title says what it shows, as an image's description does.
      if (link && !link.aria && name === "title" && token.raw) link.aria = decode(token.raw);
      if (!depth) unseen = "";
      continue;
    }
    if (LINES.test(name)) {
      place.read(token);
      say("\n");
      if (!close && /^h\d$/.test(name)) text[place.part()].push(`${"#".repeat(+name[1])} `);
    }
    if (name === "td" || name === "th") say(" ");
    if (close) {
      if (name === "a") link = undefined;
      else if (name === "form") form = undefined;
      else if (name === "label") label = undefined;
      continue;
    }
    if (UNSEEN.test(name) && !token.empty) unseen = name, depth = 1;
    switch (name) {
      case "title":
        title ??= token.raw && line(decode(token.raw));
        break;
      case "html":
        language ??= token.get("lang");
        break;
      case "base":
        base ??= token.get("href");
        break;
      case "meta": {
        const kind = token.get("name")?.toLowerCase(), content = token.get("content") ?? "";
        if (kind === "description") description ??= line(content);
        if (/^(robots|googlebot|bingbot)$/.test(kind ?? "") && unlisted(content)) {
          asks.push(`meta ${kind}: ${content}`);
        }
        break;
      }
      case "a":
        // A link inside another ends the first.
        link = token.get("href") === undefined ? undefined : linked(token);
        break;
      case "area":
        if (token.get("href") !== undefined) linked(token);
        break;
      case "img": {
        const alt = token.get("alt"), src = token.get("src") ?? "";
        // One that loads late has its address elsewhere, and a stand-in here.
        const late = !src || src.startsWith("data:") ? token.get("data-src") : undefined;
        if (++total.images <= IMAGES) images.push({ src: late || src, alt });
        if (link && !link.aria && alt) link.aria = alt;
        break;
      }
      case "form":
        if (form) break; // One inside another isn't a form.
        form = {
          action: token.get("action") ?? "",
          method: /^post$/i.test(token.get("method") ?? "") ? "POST" : "GET",
          fields: [],
        };
        if (++total.forms <= FORMS) forms.push(form);
        break;
      case "label":
        label = { for: token.get("for"), words: "" };
        labels.push(label);
        break;
      case "input":
      case "textarea":
      case "select": {
        const type = name === "input" ? (token.get("type") || "text").toLowerCase() : name;
        if (type === "submit" || type === "button") say(`\n${token.get("value") ?? ""}\n`);
        if (/^(hidden|submit|button|image|reset)$/.test(type)) break;
        if (++total.fields <= FIELDS) (form?.fields ?? loose).push({ tag: token, type, label });
        break;
      }
    }
  }

  // A base as long as the page would be read again for each link.
  const from = base && base.length <= 2000 ? resolved(base, page) : undefined;
  /** Where an address leads. One that isn't a page's (`tel:`) is as written: that's what's checked. */
  const address = (raw: string): string => {
    const written = cut(line(raw), ADDRESS);
    if (/^#/.test(raw) && !from) return written;
    if (/^(?!https?:)[a-z][a-z\d+.-]*:/i.test(raw)) return written;
    const url = resolved(raw, from ?? page);
    return url ? cut(url.href, ADDRESS) : `${written} (not an address)`;
  };
  const named = new Map(labels.filter((l) => l.for).map((l) => [l.for, l]));
  const field = ({ tag, type, label }: Field): string => {
    const own = line((named.get(tag.get("id") || undefined) ?? label)?.words ?? "") ||
      tag.get("aria-label") || tag.get("title");
    const name = own || tag.get("placeholder") || tag.get("name") || "(no name)";
    const notes = [
      cut(type, 20),
      ...(tag.get("required") === undefined ? [] : ["required"]),
      ...(own || tag.get("aria-labelledby") ? [] : ["no label"]),
    ];
    return `${cut(line(name), WORDS)} (${notes.join(", ")})`;
  };
  const fields = (list: Field[]) => list.map(field).join("; ") || "none";
  const file = (src: string): string => {
    if (src.startsWith("data:")) return "(in the page)";
    const path = src.slice(0, src.search(/[?#]|$/));
    return cut(line(path.slice(path.lastIndexOf("/") + 1)), WORDS) || "(no file)";
  };
  const list = (name: string, items: string[], total: number): string[] => [
    "",
    `[${name}: ${total}]`,
    ...items.map((item) => `- ${item}`),
    ...(total > items.length ? [`(${total - items.length} more aren't listed)`] : []),
  ];
  if (unlisted(robots)) asks.push(`X-Robots-Tag: ${robots}`);
  return [
    `Title: ${cut(title ?? "", ABOUT) || "(none)"}`,
    `Description: ${cut(description ?? "", ABOUT) || "(none)"}`,
    `Language: ${cut(line(language ?? ""), WORDS) || "(none)"}`,
    `Asks search engines not to list it: ${
      asks.length ? `yes (${cut(line(asks.join("; ")), ABOUT)})` : "no"
    }`,
    ...(["header", "main", "footer"] as Part[]).flatMap((part) => [
      "",
      `[${part[0].toUpperCase()}${part.slice(1)}]`,
      tidy(text[part].join("")).replaceAll("\n\n", "\n") || "(none)",
    ]),
    ...list(
      "Forms",
      forms.map((f) =>
        `${f.method} to ${f.action ? address(f.action) : "this page"}. Fields: ${fields(f.fields)}`
      ),
      total.forms,
    ),
    ...(loose.length ? [`Fields outside any form: ${fields(loose)}`] : []),
    ...(total.fields > FIELDS ? [`(${total.fields - FIELDS} more fields aren't listed)`] : []),
    ...list(
      "Images",
      images.map(({ src, alt }) =>
        `${file(src)}: ${
          alt === undefined
            ? "no description"
            : alt
            ? `"${cut(line(alt), WORDS)}"`
            : "marked as decoration"
        }`
      ),
      total.images,
    ),
    ...list(
      "Links",
      (["header", "main", "footer"] as Part[]).flatMap((part) =>
        links[part].map((l) => {
          const said = cut(line(l.words) || line(l.aria), WORDS);
          return `${part}: ${said ? `"${said}"` : "(no words)"} -> ${
            l.href ? address(l.href) : "(empty)"
          }`;
        })
      ),
      total.links,
    ),
  ].join("\n");
}
