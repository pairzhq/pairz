/**
 * What documents offer in the command palette (kind `document.palette`, the
 * web shell's `palette` resource), for where the person is and what's typed:
 *
 * - **This document**, on a document's page: its History, its link, its
 *   Markdown, renaming it and deleting it (those who may change it), and its
 *   space's documents;
 * - **This space:** its Documents tab;
 * - **Documents**, while searching: the latest anywhere the person reaches,
 *   to go to;
 * - **Create:** a new document where they are, named as they type.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "pairz";
import { ALL, spacesOn } from "pairz/features/spaces/contract";
import { mayMake } from "pairz/features/spaces/web";
import { go, type PaletteGroup, type PaletteItem, type PaletteStep } from "pairz/web";
import type { Document, Listed, Rights } from "../../contract.ts";
import { documentPath, documentsTab, TITLE } from "../text.ts";
import { newDocument, renameStep } from "./list.tsx";
import { type Call, type Place, placeFor, placeName, writes } from "./people.tsx";

/** Deleting a document, once they've read what it means; then its space's documents. */
const deleteStep = (doc: Document, at: string | undefined, call: Call): PaletteStep => ({
  title: `Delete “${doc.title}”?`,
  confirm: true,
  note: `It goes for everyone who sees it, with its ${doc.version} version${
    doc.version === 1 ? "" : "s"
  }. This can't be undone.`,
  items: () => [{
    title: "",
    items: [
      {
        key: "document:delete",
        label: `Delete “${doc.title}”`,
        icon: "trash",
        tone: "destructive",
        run: async () => {
          await call("document.delete", { document: doc._id });
          go(at ? documentsTab(at) : "/");
        },
      },
      { key: "document:keep", label: "Keep it", icon: "close", run: (p) => p.back() },
    ],
  }],
});

/** Naming a new document at a place, then opening it. */
const newStep = (at: string, where: string, call: Call): PaletteStep => ({
  title: `New document in ${where}`,
  placeholder: "Its title (or name it later)",
  filter: false,
  items: (search) => {
    const title = search.trim();
    const long = title.length > TITLE;
    return [{
      title: "",
      items: [{
        key: "document:create",
        label: title ? `Create “${title}”` : "Create an untitled document",
        icon: "plus",
        disabled: long,
        ...(long ? { description: `At most ${TITLE} characters` } : {}),
        run: () => newDocument(call, at, at, title ? { title } : undefined),
      }],
    }];
  },
});

export const documentsPaletteView = (
  _: unknown,
  ctx: ViewContext<ReactNode>,
): PaletteGroup[] | null => {
  const searching = !!String(ctx.hints.search ?? "").trim();
  const page = (ctx.hints.page ?? {}) as { kind?: string; id?: string };
  const open = page.kind === "document" && page.id
    ? ctx.db.collection<Document>("document").findOne({ _id: page.id }).value
    : null;
  const inAll = mayMake(ctx, "document");
  const places = ctx.db.collection("space").query<Place[]>("reached", {}).value;
  const can = open
    ? ctx.db.collection("document").query<Rights>("rights", { document: open._id }).value
    : null;
  const recent = searching
    ? ctx.db.collection("document").query<Listed[]>("recent", { limit: 50 }).value
    : [];
  if (!places || open === undefined || can === undefined || !recent) return null;
  const at = open ? placeFor(open.in, ctx.hints.in, places) : undefined;
  const here = typeof ctx.hints.in === "string" ? ctx.hints.in : at;
  const place = places.find((p) => p._id === here);
  const where = here === ALL ? "The org" : place ? placeName(place) : undefined;
  const makes = here === ALL ? inAll : writes(place);
  const groups: PaletteGroup[] = [];
  if (open && can) {
    const home = places.find((p) => p._id === at);
    const items: PaletteItem[] = [
      {
        key: "document:history",
        label: "History",
        icon: "retry",
        keywords: ["versions", "changes", "diff", "restore"],
        href: `${documentPath(open._id, at)}&history=1`,
      },
      {
        key: "document:link",
        label: "Copy link",
        icon: "copy",
        keywords: ["share", "url"],
        run: () => navigator.clipboard?.writeText(`${location.origin}/document/${open._id}`),
      },
      {
        key: "document:download",
        label: "Download Markdown",
        icon: "download",
        keywords: ["export", "md", "file"],
        run: () => {
          const url = URL.createObjectURL(new Blob([open.text], { type: "text/markdown" }));
          Object.assign(document.createElement("a"), { href: url, download: `${open.title}.md` })
            .click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
      },
      ...(can.write
        ? [{
          key: "document:rename",
          label: `Rename “${open.title}”…`,
          icon: "pencil" as const,
          keywords: ["title"],
          step: renameStep(open, ctx.call),
        }]
        : []),
      ...(at
        ? [{
          key: "document:all",
          label: home ? `${placeName(home)}'s documents` : "The org's documents",
          icon: "file" as const,
          href: documentsTab(at),
        }]
        : []),
      ...(can.whole
        ? [{
          key: "document:delete-step",
          label: `Delete “${open.title}”…`,
          icon: "trash" as const,
          tone: "destructive" as const,
          step: deleteStep(open, at, ctx.call),
        }]
        : []),
    ];
    // What's open comes first: before its space's.
    groups.push({ title: "This document", order: 8, items });
  } else if (here && where) {
    groups.push({
      title: here === ALL ? where : "This space",
      order: 10,
      items: [{
        key: "document:tab",
        label: "Documents",
        icon: "file",
        description: "Plans, drafts and decisions",
        keywords: ["documents", "docs", "notes", "writing", "markdown"],
        href: documentsTab(here),
      }],
    });
  }
  if (searching && recent.length) {
    const names = new Map(places.map((p) => [p._id, placeName(p)]));
    groups.push({
      title: "Documents",
      order: 32,
      limit: 6,
      items: recent.map((d) => ({
        key: `document:${d._id}`,
        label: d.title,
        icon: "file" as const,
        description: d.in.includes(ALL)
          ? "All spaces"
          : spacesOn(d.in).flatMap((id) => names.get(id) ?? []).join(", "),
        keywords: [d.excerpt.slice(0, 160)],
        href: documentPath(d._id, placeFor(d.in, ctx.hints.in, places)),
      })),
    });
  }
  if (here && where && makes) {
    groups.push({
      title: "Create",
      order: 40,
      items: [{
        key: "document:new",
        label: "New document…",
        icon: "file",
        ...(here === ALL ? {} : { description: where }),
        keywords: ["document", "doc", "write", "markdown", "page"],
        // In the org, who sees it is said with its title, on its page.
        ...(here === ALL
          ? { href: `${documentsTab(ALL)}&new=1` }
          : { step: newStep(here, where, ctx.call) }),
      }],
    });
  }
  return groups;
};
