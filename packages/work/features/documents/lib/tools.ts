/**
 * What documents' tools for agents share (`resources/tools/`: list, read,
 * write, append and edit), offered wherever a conversation is in a space
 * (`inSpace`). Each write reads and writes in one transaction (`change`), so
 * an agent never conflicts; it's a version like a person's save, attributed
 * to the agent and the person it works for (`author`). Answers are short,
 * and link the document (`[Title](/document/<id>)`), so agents link it too.
 * A refusal (a public failure) fails the call with its words, and a write
 * that needs the person's yes (`needs_approval`) waits for it: neither is
 * caught here.
 */
import { type Thread, type ToolContext, workIn } from "pairz/features/chat/contract";
import type { Document } from "../collections/document.ts";
import type { DocumentVersion } from "../collections/documentVersion.ts";
import { forOf, keyOf } from "./text.ts";
import { type Author, commit, type Written } from "./write.ts";

export type Ctx = ToolContext;
export type Db = Ctx["db"];

export const inSpace = (_agent: string, thread: Thread) => !!thread.in;

export const author = (ctx: Ctx): Author => {
  const person = forOf(ctx.actor);
  return { by: keyOf({ kind: "agent", id: ctx.agent }), ...(person ? { for: person } : {}) };
};

/** A document as a link, for an answer: `[Launch plan](/document/<id>)`. */
export const link = (doc: { _id?: string; document?: string; title: string }) =>
  `[${doc.title.replace(/[[\]]/g, "")}](/document/${doc._id ?? doc.document})`;

/** "2026-10-29 21:04" from an ISO time. */
export const when = (at: string) => at.slice(0, 16).replace("T", " ");

/** Text as it's matched by title: any case, any accents, spaces as one. */
export const fold = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * The document an agent names, by its id (anywhere it may read) or its
 * title (in this space: exactly, else the one title that has it); or why
 * none, in words for the agent.
 */
export async function named(db: Db, space: string, name: string): Promise<Document | string> {
  const asked = name.trim().replace(/^\/document\//, "").replace(/[?#].*$/, "");
  const byId = await db.collection<Document>("document").findOne({ _id: asked });
  if (byId) return byId as Document;
  const here = await db.collection<Document>("document").find({ in: space });
  const exact = here.filter((d) => fold(d.title) === fold(name));
  const near = exact.length ? exact : here.filter((d) => fold(d.title).includes(fold(name)));
  if (near.length === 1) return near[0] as Document;
  if (near.length > 1) {
    return `More than one document here is called that: ${
      near.map((d) => `${link(d)} (id ${d._id})`).join(", ")
    }. Name it by its id.`;
  }
  return `No document "${name}" here.` +
    (here.length
      ? ` These are: ${here.slice(0, 20).map((d) => `“${d.title}” (id ${d._id})`).join(", ")}.`
      : " There are none yet: write_document makes one.");
}

/** How a write ends, for the agent: what it made, and how much changed. */
export function answer(w: Written, made = false): string {
  if (w.unchanged) return `No changes: ${link(w)} is already that (version ${w.version}).`;
  const lines = (n: number) => `${n} line${n === 1 ? "" : "s"}`;
  return made
    ? `Made ${link(w)} (version 1, ${lines(w.added)}).`
    : `Saved ${link(w)} as version ${w.version}: +${w.added} −${w.removed} lines.`;
}

/** Changes a named document in one transaction (read, then written): `change` says how. */
export async function change(
  ctx: Ctx,
  name: string,
  how: (doc: Document) => { title?: string; text: string } | string,
  kind: DocumentVersion["kind"],
  there?: string,
): Promise<string> {
  const where = await workIn(ctx, there, "write");
  if (typeof where === "string") return where;
  const space = where.in;
  return await ctx.transaction(async (tx) => {
    const doc = await named(tx.db as Db, space, name);
    if (typeof doc === "string") return doc;
    const next = how(doc);
    if (typeof next === "string") return next;
    const change = { title: next.title ?? doc.title, text: next.text, kind };
    return answer(await commit(tx, doc, change, author(ctx)));
  });
}

/** Each tool works here, or in another space its work reaches. */
export const ELSEWHERE = " In another space you can work in, give in (its id).";

/** Another space, by its id (your context lists them). */
export type In = string;
