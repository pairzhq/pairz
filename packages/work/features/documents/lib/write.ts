/**
 * How a document changes, for people's Actions and agents' tools alike:
 * each change is its next version, written with the document in one
 * transaction (read, then written, so nothing comes between), attributed
 * to who made it. The rules decide who may: a document someone can read
 * but not change doesn't match their write, and they're told so. An agent's
 * change that more people would see than are where it works asks its person
 * first, unless the document names that place: a person chose who sees it.
 */
import { type Context, failure, onBehalf, type ReadContext, type TransactionScope } from "pairz";
import {
  listFor,
  mustCoverChange,
  mustMake,
  placeOf,
  type Seen,
} from "pairz/features/spaces/contract";
import type { Document } from "../collections/document.ts";
import { type DocumentVersion, versionId } from "../collections/documentVersion.ts";
import { changes } from "./diff.ts";
import { LIMIT, sizeOf, TITLE } from "./text.ts";

type Db = TransactionScope["db"];

/** A refusal, in words for whoever called, a model included (a public failure). */
export const fail = (message: string, code: string, more: Record<string, unknown> = {}) =>
  Object.assign(failure(code, message, { public: true }), more);

/** Who makes a change: `person:ana`, or `agent:north` working for `person:ana`. */
export type Author = { by: string; for?: string };

/** A change, as the version it makes: the title and text after it, and how it was made. */
export type Change = {
  title: string;
  text: string;
  kind: DocumentVersion["kind"];
  /** Saved over others' changes since version `base`, merged. */
  merged?: boolean;
  base?: number;
  /** Restored from this version. */
  from?: number;
};

/** What a change came to: the version it made (or that nothing changed), and how much. */
export type Written = {
  document: string;
  title: string;
  version: number;
  added: number;
  removed: number;
  unchanged?: true;
};

/** A title and text a document may have, or why not. */
export function checked(title: string, text: string): void {
  if (!title.trim()) throw fail("A document needs a title.", "invalid");
  if (title.length > TITLE) throw fail(`A title is at most ${TITLE} characters.`, "invalid");
  const size = sizeOf(text);
  if (size > LIMIT) {
    throw fail(
      `That's ${Math.ceil(size / 1024)} KB: a document holds at most ${LIMIT / 1024} KB. ` +
        "Split it into more than one.",
      "too_large",
    );
  }
}

/** The document, as whoever asks may read it; not there, or not theirs to see, it's `not_found`. */
export async function load(db: Db | ReadContext["db"], id: string): Promise<Document> {
  const doc = await db.collection<Document>("document").findOne({ _id: id });
  if (!doc) {
    throw fail(
      "No such document: it may have been deleted, or you can't see it.",
      "not_found",
    );
  }
  return doc as Document;
}

/** Where a document's versions, and who has it open, are (spaces' `placeOf`). */
export const placeIn = (doc: Pick<Document, "_id" | "in">): string => placeOf("document", doc);

/**
 * Changes the document `id`, in one transaction: `how` is given it as it is then. What an agent's
 * work makes of one whose readers a person chose goes where that is (its version, labels.ts): it's
 * approved there.
 */
export async function changing<R>(
  ctx: Context,
  id: string,
  how: (tx: TransactionScope, doc: Document) => Promise<R>,
): Promise<R> {
  const { actor } = ctx;
  const doc = await load(ctx.db, id);
  await mustCoverChange(ctx, doc.in, doc.title);
  const approved = Array.isArray(actor?.approved) ? actor.approved : [];
  const as = actor?.in !== undefined && (actor.for || onBehalf(actor))
    ? ctx.as({ ...actor, approved: [...approved, placeIn(doc)] })
    : ctx;
  return await as.transaction(async (tx) => await how(tx, await load(tx.db, id)));
}

/** Someone who may read a document but not change it. */
const readOnly = (doc: Document) =>
  fail(
    doc.in.length > 1
      ? "You can read this document but not change it: an editor or a manager of a space that " +
        "sees it can."
      : "You can read this document but not change it: an editor or a manager of its space can.",
    "forbidden",
  );

/**
 * Writes `change` as `doc`'s next version, in the transaction that read
 * `doc`. Nothing changed (the same title and text), nothing is written.
 */
export async function commit(
  tx: TransactionScope,
  doc: Document,
  change: Change,
  author: Author,
): Promise<Written> {
  const { title, text } = change;
  if (title === doc.title && text === doc.text) {
    return {
      document: doc._id,
      title,
      version: doc.version,
      added: 0,
      removed: 0,
      unchanged: true,
    };
  }
  checked(title, text);
  const version = doc.version + 1;
  const at = new Date().toISOString();
  const { added, removed } = changes(doc.text, text);
  const saved = await tx.db.collection("document").updateOne(
    { _id: doc._id, version: doc.version },
    {
      $set: {
        title,
        text,
        version,
        size: sizeOf(text),
        savedBy: author.by,
        savedAt: at,
        ...(author.for ? { savedFor: author.for } : {}),
      },
      ...(author.for || !doc.savedFor ? {} : { $unset: { savedFor: true } }),
    },
  );
  if (!saved.matchedCount) throw readOnly(doc);
  await tx.db.collection("documentVersion").insertOne({
    _id: versionId(doc._id, version),
    document: doc._id,
    in: placeIn(doc),
    version,
    title,
    text,
    by: author.by,
    ...(author.for ? { for: author.for } : {}),
    at,
    kind: change.kind,
    ...(change.merged ? { merged: true, base: change.base } : {}),
    ...(change.from !== undefined ? { from: change.from } : {}),
    ...(title !== doc.title ? { renamed: doc.title } : {}),
    added,
    removed,
  });
  return { document: doc._id, title, version, added, removed };
}

/**
 * Makes a document at `place` (a space, `"*"`, or a channel several spaces see: as they do; or
 * whom its maker says, as a list), as
 * its first version. `before`, in the same transaction, may say why not instead.
 */
export async function create(
  ctx: Context,
  place: string | string[],
  title: string,
  text: string,
  author: Author,
  before?: (tx: TransactionScope) => Promise<string | undefined>,
): Promise<Written | string> {
  checked(title, text);
  // Who sees a channel is its own to say, whoever makes this in it.
  const seen: Seen = await listFor(ctx, place);
  await mustMake(ctx, seen, title);
  const id = crypto.randomUUID();
  const at = new Date().toISOString();
  const { added } = changes("", text);
  const made = { title, text, version: 1 };
  // As the app, now it's known to be theirs to make: its first version says who sees it by the
  // document, which nobody reads yet.
  return await ctx.as().transaction(async (tx) => {
    const not = await before?.(tx);
    if (not) return not;
    await tx.db.collection("document").insertOne({
      _id: id,
      in: seen,
      ...made,
      size: sizeOf(text),
      createdBy: author.by,
      createdAt: at,
      savedBy: author.by,
      savedAt: at,
      ...(author.for ? { savedFor: author.for } : {}),
    });
    await tx.db.collection("documentVersion").insertOne({
      _id: versionId(id, 1),
      document: id,
      in: placeIn({ _id: id, in: seen }),
      ...made,
      by: author.by,
      ...(author.for ? { for: author.for } : {}),
      at,
      kind: "create",
      added,
      removed: 0,
    });
    return { document: id, title, version: 1, added, removed: 0 };
  });
}
