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
import { ALL, aroundOf, makesAt, type Seen, tabOf } from "pairz/features/spaces/contract";
import { placeName, SeenNew, SeenTag } from "pairz/features/spaces/web";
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
import { type Call, Face, said, shownAs, useNow, whoIn } from "./people.tsx";
import { hereNow, named, Present } from "./presence.tsx";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

const style = <style href="documents-web" precedence="pairz">{STYLE}</style>;

/** Past this many, a search shows. */
const SEARCHED = 6;

/** How many show at first, and how many more each time older ones are asked for. */
const LATEST = 50;

/** Ways to start, each with a title and the bones of what goes under it, by their words' keys. */
export const TEMPLATES = [
  { key: "plan", label: "plan", title: "planTitle", text: "planText" },
  { key: "meeting", label: "meeting", title: "meeting", text: "meetingText" },
  { key: "decision", label: "decision", title: "decisionTitle", text: "decisionText" },
  { key: "brief", label: "brief", title: "briefTitle", text: "briefText" },
] as const;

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
    title: say("renameAsk", { title: doc.title }),
    placeholder: say("newTitle"),
    value: doc.title,
    note: say("renameAbout"),
    filter: false,
    items: (search) => {
      const title = search.trim();
      if (!title || title === doc.title) return [];
      const long = title.length > TITLE;
      return [{
        title: "",
        items: [{
          key: "document:rename",
          label: say("renameTo", { title }),
          icon: "pencil",
          disabled: long,
          ...(long ? { description: say("atMost", { count: TITLE }) } : {}),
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
  const { place, from } = tabOf(item, ctx);
  const compact = ctx.hints.mode === "panel";
  const rows = readRows(ctx, { in: from }, LATEST);
  const around = aroundOf(ctx);
  if (!rows || !around) {
    return (
      <div className={`docs${compact ? " docs-compact" : ""}`} aria-busy="true">
        {style}
        {loading(compact)}
      </div>
    );
  }
  const at = around.places.find((p) => p._id === from);
  return (
    <>
      {style}
      <Documents
        key={from}
        ctx={ctx}
        place={place}
        from={from}
        where={at ? placeName(at) : say(place === ALL ? "theOrgHere" : "thisSpace")}
        write={makesAt(around, place)}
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
    : <p className="docs-none">{say("noMatch", { search: search! })}</p>;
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
    <ul className="docs-list" aria-label={say("tab")}>
      {docs.map((d) => {
        const who = shown(d.savedBy);
        const here = hereNow(presence.filter((p) => p.document === d._id), now, me, shown);
        const editing = here.filter((h) => h.editing);
        const items: (MenuItem | "separator")[] = [
          { label: say("open"), icon: "external", href: documentPath(d._id, from) },
          {
            label: say("copyLink"),
            icon: "copy",
            onSelect: () =>
              void navigator.clipboard?.writeText(`${location.origin}/document/${d._id}`),
          },
          ...(d.can.write
            ? [{
              label: say("renameMenu"),
              icon: "pencil" as const,
              onSelect: () => openPalette(renameStep(d, ctx.call)),
            }]
            : []),
          ...(d.can.whole
            ? [
              "separator" as const,
              {
                label: say("deleteMenu"),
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
                <SeenTag value={d.in} here={from} />
                <Face who={who} size={16} />
                <span>{said(who, me)}</span>
                <span aria-hidden="true">·</span>
                <Time at={d.savedAt} />
                {compact ? null : (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{say("versions", { count: d.version })}</span>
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
                    ? (
                      <span className="docs-row-editing">
                        {say("editingNow", { names: named(editing) })}
                      </span>
                    )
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
              <Menu label={say("more", { title: d.title })} align="end" size="sm" items={items} />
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
            {say("tab")}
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
        title={say("newDocument")}
        name={say("title")}
        value={making.title}
        placeholder={say("nameLater")}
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
          title={say("emptyTitle")}
          className="docs-empty"
          action={write
            ? (
              <Button
                variant="primary"
                icon="plus"
                loading={busy === "blank"}
                onClick={() => void start("blank")}
              >
                {say("newDocument")}
              </Button>
            )
            : null}
        >
          {say("emptyAbout")}
        </EmptyState>
        {failed}
        {asking}
        {write
          ? (
            <div className="docs-start">
              <p className="docs-start-label">{say("startFrom")}</p>
              <div className="docs-start-chips">
                {TEMPLATES.map((t) => (
                  <Chip
                    key={t.key}
                    variant="outline"
                    onClick={() => void start(t.key, { title: say(t.title), text: say(t.text) })}
                  >
                    {say(busy === t.key ? "makingIt" : t.label)}
                  </Chip>
                ))}
              </div>
              <p className="docs-start-hint">
                <Icon name="sparkles" size={14} /> {say("askAgent")}
              </p>
            </div>
          )
          : place === ALL
          ? null
          : (
            <p className="docs-start-hint">
              {say("editorsAdd", { space: where })}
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
            {say(place === ALL ? "introOrg" : "intro")}
          </p>
          {write
            ? (
              <Button
                variant="primary"
                icon="plus"
                loading={busy === "blank"}
                onClick={() => void start("blank")}
              >
                {say("newDocument")}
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
              aria-label={say("search")}
              placeholder={rows.older
                ? say("searchAll")
                : say("searchCount", { count: docs.length })}
              autoComplete="off"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {compact && write
              ? (
                <IconButton
                  icon="plus"
                  label={say("newDocument")}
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
        : <p className="docs-none">{say("noMatch", { search })}</p>}
      {rows.older && !words.length
        ? (
          <p className="docs-older">
            <Button variant="ghost" size="sm" onClick={() => setLatest(latest + LATEST)}>
              {say("showOlder")}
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
        <Notice tone="neutral">{say("gone")}</Notice>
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
            {say("version", { version: doc.version })} · {said(who, ctx.viewer?.name)} ·{" "}
            <Time at={doc.savedAt} />
          </p>
        </div>
        <Button
          size="sm"
          variant={can.write ? "primary" : "outline"}
          icon={can.write ? "pencil" : "external"}
          href={documentPath(doc._id, typeof ctx.hints.in === "string" ? ctx.hints.in : undefined)}
        >
          {say(can.write ? "edit" : "open")}
        </Button>
      </header>
      {doc.text.trim()
        ? <Markdown text={doc.text} className="doc-md doc-md-small" />
        : <p className="doc-empty-preview">{say("nothingYet")}</p>}
    </article>
  );
};
