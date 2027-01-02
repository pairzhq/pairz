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
import { ALL, aroundOf, backTo, makesAt, spacesOn } from "pairz/features/spaces/contract";
import { placeName } from "pairz/features/spaces/web";
import { confirmStep, go, type PaletteGroup, type PaletteItem, type PaletteStep } from "pairz/web";
import type { Document, Listed, Rights } from "../../contract.ts";
import { documentPath, documentsTab, TITLE } from "../text.ts";
import { newDocument, renameStep } from "./list.tsx";
import type { Call } from "./people.tsx";
import { say } from "./words.ts";

/** Deleting a document, once they've read what it means; then its space's documents. */
const deleteStep = (doc: Document, at: string | undefined, call: Call) =>
  confirmStep({
    key: "document:delete",
    title: say("deleteAsk", { title: doc.title }),
    note: say("deleteAbout", { count: doc.version }),
    yes: {
      label: say("deleteNamed", { title: doc.title }),
      icon: "trash",
      tone: "destructive",
      run: async () => {
        await call("document.delete", { document: doc._id });
        go(at ? documentsTab(at) : "/");
      },
    },
  });

/** Naming a new document at a place, then opening it. */
const newStep = (at: string, where: string, call: Call): PaletteStep => ({
  title: say("newIn", { space: where }),
  placeholder: say("newName"),
  filter: false,
  items: (search) => {
    const title = search.trim();
    const long = title.length > TITLE;
    return [{
      title: "",
      items: [{
        key: "document:create",
        label: title ? say("create", { title }) : say("createUntitled"),
        icon: "plus",
        disabled: long,
        ...(long ? { description: say("atMost", { count: TITLE }) } : {}),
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
  const around = aroundOf(ctx);
  const can = open
    ? ctx.db.collection("document").query<Rights>("rights", { document: open._id }).value
    : null;
  const recent = searching
    ? ctx.db.collection("document").query<Listed[]>("recent", { limit: 50 }).value
    : [];
  if (!around || open === undefined || can === undefined || !recent) return null;
  const { places } = around;
  const at = open ? backTo(open.in, ctx.hints.in, places) : undefined;
  const here = typeof ctx.hints.in === "string" ? ctx.hints.in : at;
  const place = places.find((p) => p._id === here);
  const where = here === ALL ? say("theOrg") : place ? placeName(place) : undefined;
  const groups: PaletteGroup[] = [];
  if (open && can) {
    const home = places.find((p) => p._id === at);
    const items: PaletteItem[] = [
      {
        key: "document:history",
        label: say("history"),
        icon: "retry",
        keywords: ["versions", "changes", "diff", "restore"],
        href: `${documentPath(open._id, at)}&history=1`,
      },
      {
        key: "document:link",
        label: say("copyLink"),
        icon: "copy",
        keywords: ["share", "url"],
        run: () => navigator.clipboard?.writeText(`${location.origin}/document/${open._id}`),
      },
      {
        key: "document:download",
        label: say("download"),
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
          label: say("renameNamed", { title: open.title }),
          icon: "pencil" as const,
          keywords: ["title"],
          step: renameStep(open, ctx.call),
        }]
        : []),
      ...(at
        ? [{
          key: "document:all",
          label: home ? say("spaceDocuments", { space: placeName(home) }) : say("orgDocuments"),
          icon: "file" as const,
          href: documentsTab(at),
        }]
        : []),
      ...(can.whole
        ? [{
          key: "document:delete-step",
          label: say("deleteNamedMenu", { title: open.title }),
          icon: "trash" as const,
          tone: "destructive" as const,
          step: deleteStep(open, at, ctx.call),
        }]
        : []),
    ];
    // What's open comes first: before its space's.
    groups.push({ title: say("thisDocument"), order: 8, items });
  } else if (here && where) {
    groups.push({
      title: here === ALL ? where : say("thisSpaceTitle"),
      order: 10,
      items: [{
        key: "document:tab",
        label: say("tab"),
        icon: "file",
        description: say("tabAbout"),
        keywords: ["documents", "docs", "notes", "writing", "markdown"],
        href: documentsTab(here),
      }],
    });
  }
  if (searching && recent.length) {
    const names = new Map(places.map((p) => [p._id, placeName(p)]));
    groups.push({
      title: say("tab"),
      order: 32,
      limit: 6,
      items: recent.map((d) => ({
        key: `document:${d._id}`,
        label: d.title,
        icon: "file" as const,
        description: d.in.includes(ALL)
          ? say("allSpaces")
          : spacesOn(d.in).flatMap((id) => names.get(id) ?? []).join(", "),
        keywords: [d.excerpt.slice(0, 160)],
        href: documentPath(d._id, backTo(d.in, ctx.hints.in, places)),
      })),
    });
  }
  if (here && where && makesAt(around, here)) {
    groups.push({
      title: say("createTitle"),
      order: 40,
      items: [{
        key: "document:new",
        label: say("newMenu"),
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
