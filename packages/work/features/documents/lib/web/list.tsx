/**
 * The documents a space sees, or all the org's (kind `documents`: the
 * Documents tab, item `{ _id }`, the space or `"*"`; the page's filter,
 * `hints.space`): each one's title, how it opens, who changed it last and
 * when, how many versions it has, who sees it when that's more than the
 * place shown, and who's in it right now; the latest 50, and older ones as
 * asked, with a search once there are many (kind `document.rows`, when it
 * goes past those shown). A new one in a click (or from a template) in a
 * space; on the org's page, its title and who sees it first (`?new=1` opens that).
 * Each one's menu (copy its link, rename, delete). With none yet, it says
 * what documents are for here, and how to start one.
 *
 * Beside a chat (`hints.mode === "panel"`), the same, compact; a document
 * opens there to read (kind `document.read`), with Edit opening its page.
 */
import { type ReactNode, useDeferredValue, useEffect, useState } from "react";
import type { ViewContext } from "pairz";
import { ALL, type Seen } from "pairz/features/spaces/contract";
import { mayMake, SeenNew, SeenTag } from "pairz/features/spaces/web";
import {
  Button,
  Chip,
  EmptyState,
  go,
  Icon,
  IconButton,
  Input,
  LazyView,
  Markdown,
  Menu,
  type MenuItem,
  message,
  Notice,
  openPalette,
  type PaletteStep,
  Skeleton,
  Time,
} from "pairz/web";
import type { Document, Listed, Presence, Rights } from "../../contract.ts";
import { documentPath, fold, kb, TITLE } from "../text.ts";
import { DeleteDialog } from "./page.tsx";
import {
  type Call,
  count,
  Face,
  type Place,
  placeName,
  said,
  shownAs,
  useNow,
  whoIn,
  writes,
} from "./people.tsx";
import { hereNow, named, Present } from "./presence.tsx";
import STYLE from "./style.css.ts";

const style = <style href="documents-web" precedence="pairz">{STYLE}</style>;

/** Past this many, a search shows. */
const SEARCHED = 6;

/** How many show at first, and how many more each time older ones are asked for. */
const LATEST = 50;

/** Ways to start, each a title and the bones of what goes under it. */
export const TEMPLATES: { key: string; label: string; title: string; text: string }[] = [
  {
    key: "plan",
    label: "A plan",
    title: "Plan",
    text:
      "## Goal\n\nWhat we're after, and how we'll know we got there.\n\n## Steps\n\n- [ ] \n\n" +
      "## Risks\n\n- \n\n## Open questions\n\n- ",
  },
  {
    key: "meeting",
    label: "Meeting notes",
    title: "Meeting notes",
    text: "**When:** \n**Who:** \n\n## Agenda\n\n- \n\n## Notes\n\n\n\n## Decisions\n\n- \n\n" +
      "## Next steps\n\n- [ ] ",
  },
  {
    key: "decision",
    label: "A decision",
    title: "Decision: ",
    text: "## Context\n\nWhat's going on, and why we must choose.\n\n## Options\n\n1. \n2. \n\n" +
      "## Decision\n\n\n\n## What follows from it\n\n- ",
  },
  {
    key: "brief",
    label: "A brief",
    title: "Brief",
    text: "## The problem\n\n\n\n## Who it's for\n\n\n\n## What good looks like\n\n\n\n" +
      "## Constraints\n\n- ",
  },
];

/** Makes a document for a space, or for those on a list, and opens it at `place`, its title ready to type over. */
export async function newDocument(
  call: Call,
  place: string,
  seen: string | Seen,
  start?: { title?: string; text?: string },
): Promise<void> {
  const { document } = await call<{ document: string }>("document.create", {
    in: seen,
    ...(start?.title ? { title: start.title } : {}),
    ...(start?.text ? { text: start.text } : {}),
  });
  go(`${documentPath(document, place)}&new=1`);
}

/** Renaming a document from the command palette: its title, ready to type over. */
export function renameStep(doc: Pick<Listed, "_id" | "title">, call: Call): PaletteStep {
  return {
    title: `Rename “${doc.title}”`,
    placeholder: "Its new title",
    value: doc.title,
    note: "A new title is a new version: everyone here sees it, and History keeps the old one.",
    filter: false,
    items: (search) => {
      const title = search.trim();
      if (!title || title === doc.title) return [];
      const long = title.length > TITLE;
      return [{
        title: "",
        items: [{
          key: "document:rename",
          label: `Rename to “${title}”`,
          icon: "pencil",
          disabled: long,
          ...(long ? { description: `At most ${TITLE} characters` } : {}),
          run: () => call("document.rename", { document: doc._id, title }),
        }],
      }];
    },
  };
}

/** What the tab and its rows read for a place: `latest` of its documents (and whether there are more), and who's in them. */
function readRows(
  ctx: ViewContext<ReactNode>,
  asked: { in: string; search?: string },
  latest: number,
) {
  // One more than it shows says whether there are older ones.
  const found = ctx.db.collection("document").query<Listed[]>("list", {
    ...asked,
    limit: latest + 1,
  }).value;
  const docs = found?.slice(0, latest);
  const ids = (docs ?? []).map((d) => d._id);
  const presence = ids.length
    ? ctx.db.collection<Presence>("documentPresence").find({ document: { $in: ids } }).value
    : [];
  const known = whoIn(ctx, [
    ...(docs ?? []).flatMap((d) => [d.savedBy, d.savedFor]),
    ...(presence ?? []).map((p) => p.who),
  ]);
  return docs && {
    docs,
    older: found!.length > latest,
    presence: presence ?? [],
    shown: (key: string) => shownAs(key, known),
  };
}

type Rows = NonNullable<ReturnType<typeof readRows>>;

/** What `document.rows` is drawn with: what it lists, where, and what its rows do. */
type RowsHints = {
  in: string;
  search?: string;
  latest: number;
  compact: boolean;
  read(id: string): void;
  remove(doc: Listed): void;
};

const loading = (compact: boolean) =>
  [0, 1, 2].map((i) => <Skeleton key={i} height={compact ? 54 : 84} radius="lg" />);

export const documentsView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const place = item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  // What the org's page is filtered to, when it is.
  const from = place === ALL && typeof ctx.hints.space === "string" ? ctx.hints.space : place;
  const compact = ctx.hints.mode === "panel";
  const rows = readRows(ctx, { in: from }, LATEST);
  const places = ctx.db.collection("space").query<Place[]>("reached", {}).value;
  const makes = mayMake(ctx, "document");
  if (!rows || !places) {
    return (
      <div className={`docs${compact ? " docs-compact" : ""}`} aria-busy="true">
        {style}
        {loading(compact)}
      </div>
    );
  }
  const at = places.find((p) => p._id === from);
  return (
    <>
      {style}
      <Documents
        key={from}
        ctx={ctx}
        place={place}
        from={from}
        where={at ? placeName(at) : place === ALL ? "the org" : "this space"}
        write={place === ALL ? makes : writes(at)}
        rows={rows}
        compact={compact}
      />
    </>
  );
};

/** Rows past those the tab shows at first: older ones, or those a search finds (kind `document.rows`). */
export const rowsView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const hints = ctx.hints as unknown as RowsHints;
  const { in: from, search, latest, compact, read, remove } = hints;
  const rows = readRows(ctx, { in: from, ...(search ? { search } : {}) }, latest);
  if (!rows) return loading(compact);
  return rows.docs.length
    ? <DocumentRows {...{ ctx, from, rows, compact, read, remove }} />
    : <p className="docs-none">No documents match “{search}”.</p>;
};

function DocumentRows(
  { ctx, from, rows: { docs, presence, shown }, compact, read, remove }: {
    ctx: ViewContext<ReactNode>;
    /** The space they're listed in, or `"*"`, the org. */
    from: string;
    rows: Rows;
    compact: boolean;
    read(id: string): void;
    remove(doc: Listed): void;
  },
): ReactNode {
  const now = useNow(15_000);
  const me = ctx.viewer?.name;
  return (
    <ul className="docs-list" aria-label="Documents">
      {docs.map((d) => {
        const who = shown(d.savedBy);
        const here = hereNow(presence.filter((p) => p.document === d._id), now, me, shown);
        const editing = here.filter((h) => h.editing);
        const items: (MenuItem | "separator")[] = [
          { label: "Open", icon: "external", href: documentPath(d._id, from) },
          {
            label: "Copy link",
            icon: "copy",
            onSelect: () =>
              void navigator.clipboard?.writeText(`${location.origin}/document/${d._id}`),
          },
          ...(d.can.write
            ? [{
              label: "Rename…",
              icon: "pencil" as const,
              onSelect: () => openPalette(renameStep(d, ctx.call)),
            }]
            : []),
          ...(d.can.whole
            ? [
              "separator" as const,
              {
                label: "Delete…",
                icon: "trash" as const,
                tone: "destructive" as const,
                onSelect: () => remove(d),
              },
            ]
            : []),
        ];
        const inner = (
          <>
            <span className="docs-row-icon" aria-hidden="true">
              <Icon name="file" size={compact ? 15 : 17} />
            </span>
            <span className="docs-row-text">
              <span className="docs-row-title">{d.title}</span>
              {d.excerpt && !compact ? <span className="docs-row-excerpt">{d.excerpt}</span> : null}
              <span className="docs-row-meta">
                <SeenTag ctx={ctx} value={d.in} here={from} />
                <Face who={who} size={16} />
                <span>{said(who, me)}</span>
                <span aria-hidden="true">·</span>
                <Time at={d.savedAt} />
                {compact ? null : (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{count(d.version, "version")}</span>
                    <span aria-hidden="true">·</span>
                    <span>{kb(d.size)}</span>
                  </>
                )}
              </span>
            </span>
            {here.length
              ? (
                <span className="docs-row-here">
                  {editing.length && !compact
                    ? <span className="docs-row-editing">{named(editing)} editing</span>
                    : null}
                  <Present here={here} most={3} size={20} />
                </span>
              )
              : null}
          </>
        );
        return (
          <li key={d._id} className="docs-item">
            {compact
              ? (
                <button type="button" className="docs-row" onClick={() => read(d._id)}>
                  {inner}
                </button>
              )
              : <a className="docs-row" href={documentPath(d._id, from)}>{inner}</a>}
            <span className="docs-row-menu">
              <Menu label={`${d.title}: more`} align="end" size="sm" items={items} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Documents(
  { ctx, place, from, where, write, rows, compact }: {
    ctx: ViewContext<ReactNode>;
    /** Whose page it is: a space, or `"*"`, the org. */
    place: string;
    /** What's listed: that, or the space the org's page is filtered to. */
    from: string;
    where: string;
    /** Whether the person may make one here. */
    write: boolean;
    rows: Rows;
    compact: boolean;
  },
): ReactNode {
  const { call } = ctx;
  const { docs } = rows;
  const [search, setSearch] = useState("");
  const [latest, setLatest] = useState(LATEST);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [reading, setReading] = useState<string>();
  const [deleting, setDeleting] = useState<Listed>();
  // In the org, who sees it is said as it's made: what it starts from waits for that.
  const [making, setMaking] = useState<{ title?: string; text?: string }>();
  const adding = place === ALL && write &&
    (ctx.hints.query as Record<string, string> | undefined)?.new === "1";
  useEffect(() => {
    if (adding) setMaking({});
  }, [adding]);
  // What's asked as they type waits for them to pause.
  const asked = useDeferredValue(fold(search));
  const start = async (key: string, with_?: { title?: string; text?: string }) => {
    if (place === ALL) return setMaking(with_ ?? {});
    setBusy(key);
    setError(undefined);
    try {
      await newDocument(call, place, place, with_);
    } catch (e) {
      setError(message(e));
      setBusy(undefined);
    }
  };

  if (compact && reading) {
    return (
      <div className="docs docs-compact">
        <div className="docs-reader-back">
          <Button
            variant="ghost"
            size="sm"
            icon="chevron-left"
            onClick={() => setReading(undefined)}
          >
            Documents
          </Button>
        </div>
        <LazyView
          kind="document.read"
          item={{ _id: reading }}
          hints={{ in: from, mode: "panel" }}
        />
      </div>
    );
  }

  const asking = making
    ? (
      <SeenNew
        ctx={ctx}
        on="document"
        title="New document"
        name="Title"
        value={making.title}
        placeholder="Or name it later"
        optional
        longest={TITLE}
        make={(title, seen) => newDocument(call, place, seen, { ...making, title })}
        onClose={() => setMaking(undefined)}
      />
    )
    : null;
  const failed = error ? <Notice tone="destructive" role="alert">{error}</Notice> : null;
  if (!docs.length) {
    return (
      <div className={`docs${compact ? " docs-compact" : ""}`}>
        <EmptyState
          icon="file"
          tone="primary"
          title="Write it down, together"
          className="docs-empty"
          action={write
            ? (
              <Button
                variant="primary"
                icon="plus"
                loading={busy === "blank"}
                onClick={() => void start("blank")}
              >
                New document
              </Button>
            )
            : null}
        >
          Documents hold the work itself: the plan, the draft, the decision.{" "}
          {place === ALL ? "Everyone in the org" : "Everyone here"}, people and agents, reads and
          improves the same one, and every save is a version you can compare or bring back.
        </EmptyState>
        {failed}
        {asking}
        {write
          ? (
            <div className="docs-start">
              <p className="docs-start-label">Or start from</p>
              <div className="docs-start-chips">
                {TEMPLATES.map((t) => (
                  <Chip
                    key={t.key}
                    variant="outline"
                    onClick={() => void start(t.key, t)}
                  >
                    {busy === t.key ? "Making it…" : t.label}
                  </Chip>
                ))}
              </div>
              <p className="docs-start-hint">
                <Icon name="sparkles" size={14} />{" "}
                Or ask an agent in a chat here: “draft our launch plan as a document”. It shows up
                here, and you'll see each change it makes.
              </p>
            </div>
          )
          : (
            <p className="docs-start-hint">
              {`Editors of ${where} add documents here, and so do its agents.`}
            </p>
          )}
      </div>
    );
  }

  const words = asked.split(" ").filter(Boolean);
  const found = docs.filter((d) => {
    const text = fold(`${d.title} ${d.excerpt}`);
    return words.every((w) => text.includes(w));
  });
  const acts = { read: setReading, remove: setDeleting };
  // Those read already, unless it takes older ones.
  const past = rows.older && (words.length > 0 || latest > LATEST);
  return (
    <div className={`docs${compact ? " docs-compact" : ""}`}>
      {compact ? null : (
        <div className="docs-head">
          <p className="docs-intro">
            {place === ALL
              ? "The org's documents: what all spaces see, and what the spaces you're in do."
              : "The work itself, written down: people and agents here read and improve the same " +
                "documents, and every save is a version."}
          </p>
          {write
            ? (
              <Button
                variant="primary"
                icon="plus"
                loading={busy === "blank"}
                onClick={() => void start("blank")}
              >
                New document
              </Button>
            )
            : null}
        </div>
      )}
      {failed}
      {docs.length > SEARCHED || compact
        ? (
          <div className="docs-head">
            <Input
              icon="search"
              type="search"
              size={compact ? "sm" : "md"}
              className="docs-search"
              aria-label="Search documents"
              placeholder={rows.older
                ? "Search every document"
                : `Search ${count(docs.length, "document")}`}
              autoComplete="off"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {compact && write
              ? (
                <IconButton
                  icon="plus"
                  label="New document"
                  variant="outline"
                  loading={busy === "blank"}
                  onClick={() => void start("blank")}
                />
              )
              : null}
          </div>
        )
        : null}
      {past
        ? (
          <LazyView
            kind="document.rows"
            hints={{
              in: from,
              latest,
              compact,
              ...(words.length ? { search: asked } : {}),
              ...acts,
            }}
            fallback={loading(compact)}
          />
        )
        : found.length
        ? <DocumentRows {...{ ctx, from, compact, ...acts }} rows={{ ...rows, docs: found }} />
        : <p className="docs-none">No documents match “{search}”.</p>}
      {rows.older && !words.length
        ? (
          <p className="docs-older">
            <Button variant="ghost" size="sm" onClick={() => setLatest(latest + LATEST)}>
              Show older
            </Button>
          </p>
        )
        : null}
      {asking}
      {deleting
        ? (
          <DeleteDialog
            open
            onClose={() => setDeleting(undefined)}
            doc={deleting}
            call={call}
          />
        )
        : null}
    </div>
  );
}

/** A document to read beside a chat (kind `document.read`, item `{ _id }`): Edit opens its page. */
export const readView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const id = item._id ?? "";
  const doc = ctx.db.collection<Document>("document").findOne({ _id: id }).value;
  const can = ctx.db.collection("document").query<Rights>("rights", { document: id }).value;
  const known = whoIn(ctx, [doc?.savedBy, doc?.savedFor]);
  if (doc === undefined || !can) {
    return (
      <div className="doc-reader" aria-busy="true">
        {style}
        <Skeleton height={24} width="70%" />
        <Skeleton height={200} radius="lg" />
      </div>
    );
  }
  if (!doc) {
    return (
      <div className="doc-reader">
        {style}
        <Notice tone="neutral">This document isn't here any more.</Notice>
      </div>
    );
  }
  const who = shownAs(doc.savedBy, known);
  return (
    <article className="doc-reader" aria-labelledby={`doc-reader-${id}`}>
      {style}
      <header className="doc-reader-head">
        <div>
          <h2 id={`doc-reader-${id}`}>{doc.title}</h2>
          <p>
            Version {doc.version} · {said(who, ctx.viewer?.name)} · <Time at={doc.savedAt} />
          </p>
        </div>
        <Button
          size="sm"
          variant={can.write ? "primary" : "outline"}
          icon={can.write ? "pencil" : "external"}
          href={documentPath(doc._id, typeof ctx.hints.in === "string" ? ctx.hints.in : undefined)}
        >
          {can.write ? "Edit" : "Open"}
        </Button>
      </header>
      {doc.text.trim()
        ? <Markdown text={doc.text} className="doc-md doc-md-small" />
        : <p className="doc-empty-preview">Nothing written yet.</p>}
    </article>
  );
};
