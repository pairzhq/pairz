/**
 * `pairz docs`: the installed docs, a section at a time.
 *
 *   pairz docs                      # the pages, with sizes, and each guide's sections
 *   pairz docs <name>               # an export: its whole signature and doc, and where it's explained
 *   pairz docs <words>              # the section whose heading says them, or the ones that match
 *   pairz docs <page>[#<heading>]   # a page (its outline, when it's long) or one of its sections
 *
 * It reads the docs beside the code (`node_modules/pairz/docs/`): the manifest, the pages, and
 * `reference/exports.md`, which `scripts/digest.ts` writes. Over https (JSR), it fetches them.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DOCS = new URL("../docs/", import.meta.url);
/** A page longer than this prints its outline. */
const WHOLE_PAGE = 32_000;
/** A section longer than this prints its start and its subsections' outline. */
const WHOLE = 16_000;
/** The most matches listed for a query that matches many. */
const LISTED = 30;

type Manifest = { sections: { title: string; items: { title: string; slug: string }[] }[] };
type Page = { slug: string; title: string; group: string; text: string };
type Section = { slug: string; title: string; id: string; level: number; text: string };

/** Where the docs are, and where what's printed goes: the package's and stdout, unless a test says. */
export type DocsOptions = { root?: URL; write?: (text: string) => void };

async function read(root: URL, path: string): Promise<string | undefined> {
  const url = new URL(path, root);
  if (url.protocol === "file:") {
    try {
      return readFileSync(fileURLToPath(url), "utf8").replaceAll("\r\n", "\n");
    } catch {
      return undefined;
    }
  }
  const response = await fetch(url);
  return response.ok ? (await response.text()).replaceAll("\r\n", "\n") : undefined;
}

const size = (text: string) => {
  const kb = new TextEncoder().encode(text).length / 1000;
  return `${kb >= 10 ? Math.round(kb) : Math.max(0.1, Math.round(kb * 10) / 10)} kB`;
};

/** A page without its frontmatter and the generated-page comment. */
const body = (text: string) =>
  text.replace(/^---\n[\s\S]*?\n---\n/, "").replace(/^\s*<!--[\s\S]*?-->\s*/, "").trim();

/** A heading's id, as GitHub and the docs' links make it. */
const slugOf = (title: string) =>
  title.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/ /g, "-");

/** Every heading of a page and the text under it, up to the next heading as high or higher. */
function sectionsOf(page: Page): Section[] {
  const lines = page.text.split("\n");
  const heads: { line: number; level: number; title: string }[] = [];
  let fence = false;
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) fence = !fence;
    const heading = !fence && /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) heads.push({ line: i, level: heading[1].length, title: heading[2] });
  });
  const ids = new Set<string>();
  return heads.map((head, n) => {
    const next = heads.slice(n + 1).find((h) => h.level <= head.level);
    let id = slugOf(head.title);
    for (let i = 1; ids.has(id); i++) id = `${slugOf(head.title)}-${i}`;
    ids.add(id);
    const text = lines.slice(head.line, next ? next.line : lines.length).join("\n").trim();
    return { slug: page.slug, title: head.title, id, level: head.level, text };
  });
}

async function pagesOf(root: URL): Promise<Page[]> {
  const manifest = await read(root, "manifest.json");
  if (!manifest) throw new Error(`No docs at ${root.href}: is pairz installed?`);
  const pages: Page[] = [];
  for (const group of (JSON.parse(manifest) as Manifest).sections) {
    for (const item of group.items) {
      const text = await read(root, `${item.slug}.md`);
      if (text) pages.push({ slug: item.slug, title: item.title, group: group.title, text });
    }
  }
  return pages;
}

/** The tracks are listed by chapter; the other pages show their sections too. */
const outlined = (page: Page) => !/^(getting-started|build-compass)(\/|$)/.test(page.slug);

function outline(page: Page, deepest = 6): string[] {
  return sectionsOf(page).filter((s) => s.level > 1 && s.level <= deepest).map((s) =>
    `${"  ".repeat(s.level - 1)}${s.title}  (${size(s.text)}, #${s.id})`
  );
}

function listing(pages: Page[]): string {
  const out = [
    "Pairz's docs, by page, with each guide's sections. `pairz docs <topic or name>` prints one",
    "section, one export or a page's outline; `pairz docs digest` lists every export, a line each.",
  ];
  let group = "";
  /** Pages named as their file is (each feature's), a line for all of them. */
  let named: Page[] = [];
  const flush = () => {
    if (!named.length) return;
    const folder = named[0].slug.slice(0, named[0].slug.lastIndexOf("/") + 1);
    out.push(`  ${folder}<name>: ${named.map((p) => `${p.title} (${size(p.text)})`).join(", ")}`);
    named = [];
  };
  for (const page of pages) {
    if (page.group !== group) {
      flush();
      out.push("", `${(group = page.group)}:`);
    }
    if (page.slug.endsWith(`/${page.title}`)) {
      named.push(page);
      continue;
    }
    flush();
    out.push(`  ${page.slug}  ${page.title}  (${size(page.text)})`);
    if (outlined(page)) out.push(...outline(page, 2).map((line) => `  ${line}`));
  }
  flush();
  return out.join("\n");
}

/** A section, whole, or its start and its subsections' outline when it's long. */
function shown(s: Section): string {
  const where = `docs/${s.slug}.md#${s.id}  (${size(s.text)})`;
  if (s.text.length <= WHOLE) return `${where}\n\n${s.text}`;
  const page: Page = { slug: s.slug, title: s.title, group: "", text: s.text };
  const subsections = sectionsOf(page).filter((x) => x.level > s.level);
  if (!subsections.length) return `${where}\n\n${s.text}`;
  const start = s.text.slice(0, s.text.indexOf(subsections[0].text)).trim();
  return [
    where,
    "",
    start,
    "",
    `Its sections (\`pairz docs ${s.slug}#<id>\` prints one):`,
    ...subsections.map((x) =>
      `${"  ".repeat(x.level - s.level)}${x.title}  (${size(x.text)}, #${x.id})`
    ),
  ].join("\n");
}

function shownPage(page: Page): string {
  const text = body(page.text);
  if (text.length <= WHOLE_PAGE) return `docs/${page.slug}.md  (${size(page.text)})\n\n${text}`;
  return [
    `docs/${page.slug}.md: ${page.title}  (${
      size(page.text)
    }; \`pairz docs ${page.slug}#<id>\` prints a section)`,
    "",
    ...outline(page),
  ].join("\n");
}

/** Each export's entry in every export's page, by name. */
function exportsOf(text: string | undefined): Map<string, Section[]> {
  const byName = new Map<string, Section[]>();
  if (!text) return byName;
  const page: Page = { slug: "reference/exports", title: "", group: "", text };
  for (const s of sectionsOf(page).filter((s) => s.level === 3)) {
    byName.set(s.title, [...byName.get(s.title) ?? [], s]);
  }
  return byName;
}

/**
 * The sections that name an export in code: first those that introduce it (in their heading or
 * their first paragraph), then by how often they name it; the guides and the reference before the
 * tracks' chapters, which build an app of their own.
 */
function explained(name: string, pages: Page[]): string[] {
  const mention = new RegExp(`\`[^\`\\n]*\\b${name.replace(/[$]/g, "\\$")}\\b[^\`\\n]*\``, "g");
  const named = new RegExp(mention.source);
  const word = new RegExp(`\\b${name.replace(/[$]/g, "\\$")}\\b`);
  const found: { s: Section; score: number }[] = [];
  for (const page of pages.filter((p) => p.slug !== "digest")) {
    // The deepest sections, so each mention counts once; a page's own start isn't a section.
    const all = sectionsOf(page);
    for (const s of all.filter((s) => s.level > 1)) {
      const inner = all.filter((x) => x !== s && x.level > s.level && s.text.includes(x.text));
      const own = inner.reduce((text, x) => text.replace(x.text, ""), s.text);
      // In prose, a mention is in code (`name`); in a code block, any use of the name.
      const blocks = own.match(/^```[^\n]*\n[\s\S]*?^```/gm) ?? [];
      const prose = blocks.reduce((text, block) => text.replace(block, ""), own);
      const count = (prose.match(mention)?.length ?? 0) +
        blocks.join("\n").split(word).length - 1;
      if (!count) continue;
      const [heading, first = ""] = own.split(/\n\s*\n/);
      const introduced = named.test(heading) || named.test(first);
      const chapter = /^(getting-started|build-compass)\//.test(s.slug);
      found.push({ s, score: count + (introduced ? 100 : 0) - (chapter ? 1000 : 0) });
    }
  }
  return found.sort((a, b) => b.score - a.score).slice(0, 6).map(({ s }) =>
    `  pairz docs ${s.slug}#${s.id}  ${s.title}  (${size(s.text)})`
  );
}

/**
 * The sections whose heading says the query: one whose heading is it alone, or else every one
 * that says it, those whose heading is it first and the tracks' chapters last.
 */
function matches(query: string, pages: Page[]): Section[] {
  const q = query.toLowerCase();
  const id = slugOf(query);
  const all = pages.flatMap(sectionsOf).filter((s) => s.level > 1);
  const exact = (s: Section) => s.id === id || s.title.toLowerCase() === q;
  const exactly = all.filter(exact);
  if (exactly.length === 1) return exactly;
  const chapter = (s: Section) => /^(getting-started|build-compass)\//.test(s.slug);
  // Whole words: "dates" is in "Reading typed dates", not in "Updates".
  const words = new RegExp(`(^|-)${id.replace(/[^\p{L}\p{N}_-]/gu, "")}(-|$)`, "u");
  return all.filter((s) => exact(s) || words.test(s.id))
    .sort((a, b) => Number(chapter(a)) - Number(chapter(b)) || Number(exact(b)) - Number(exact(a)));
}

export async function docs(args: string[], options: DocsOptions = {}): Promise<void> {
  const root = options.root ?? DOCS;
  const write = options.write ?? ((text: string) => console.log(text));
  const pages = await pagesOf(root);
  const query = args.join(" ").trim();
  if (!query) return write(listing(pages));

  // A page, or a heading on it: `guides/the-web-toolkit#dates`, as the docs link it.
  const [path, anchor] = query.replace(/^(?:\.\/)?(?:node_modules\/pairz\/)?(?:docs\/)?/, "")
    .split("#");
  const slug = path.replace(/\.md$/, "");
  const page = pages.find((p) => p.slug === slug);
  const short = pages.find((p) => p.slug.split("/").pop() === slug);
  if ((page ?? short) && anchor !== undefined) {
    const at = (page ?? short)!;
    const s = sectionsOf(at).find((s) => s.id === anchor);
    if (s) return write(shown(s));
    throw new Error(`docs/${at.slug}.md has no heading #${anchor}: pairz docs ${at.slug}`);
  }
  if (page) return write(shownPage(page));

  // An export, by its name; then a page by the end of its path.
  const named = exportsOf(await read(root, "reference/exports.md"));
  const entries = named.get(query) ??
    (short
      ? undefined
      : [...named].find(([name]) => name.toLowerCase() === query.toLowerCase())?.[1]);
  if (entries) {
    const where = explained(entries[0].title, pages);
    return write([
      ...entries.map((s) => s.text.replace(/^### .*\n+/, "")),
      ...(where.length ? [`Explained in:\n${where.join("\n")}`] : []),
    ].join("\n\n"));
  }
  if (short) return write(shownPage(short));

  // A section, by the words of its heading.
  const found = matches(query, pages);
  if (found.length === 1) return write(shown(found[0]));
  if (!found.length) {
    throw new Error(
      `Nothing in the docs is called "${query}". \`pairz docs\` lists the topics, and ` +
        "`pairz docs digest` every export.",
    );
  }
  write([
    `${found.length} sections match "${query}"; \`pairz docs <page>#<id>\` prints one:`,
    ...found.slice(0, LISTED).map((s) =>
      `  pairz docs ${s.slug}#${s.id}  ${s.title}  (${size(s.text)})`
    ),
    ...(found.length > LISTED ? [`  …and ${found.length - LISTED} more: say more words.`] : []),
  ].join("\n"));
}
