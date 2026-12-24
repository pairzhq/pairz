/**
 * What a kind of part is (an agent, a board…): the one shape `check`, the
 * install and the screens work with, so none of them knows what a board is.
 * A kind makes its parts by the Actions a person would call by hand, as the
 * person installing, so a plugin never does more than they could.
 */
import type { Context } from "pairz";
import type { App } from "../app.ts";
import type { Names } from "../names.ts";
import type { Plugin } from "../plugin.ts";

/** The kinds, as an install record keeps them. */
export type KindName =
  | "integrations"
  | "boards"
  | "uses"
  | "agents"
  | "skills"
  | "routines"
  | "prices";

/** One thing a plugin brings. */
export type Part = {
  /** What the plugin calls it: its id is kept under this. */
  key: string;
  /** What people call it. */
  title: string;
  /** Where the plugin says it: `agents/checker.md`, `plugin.json: boards[0]`. */
  at: string;
};

/** Where a plugin is being installed, and what's known of its parts so far. */
export type Place = {
  space: string;
  /** The install record's id, and when it started. */
  install: string;
  at: string;
  plugin: Plugin;
  names: Names;
  /** Whether its routines start running at once; else they arrive paused. */
  running: boolean;
};

/** A part that's there: its id, and `found` when it was before the plugin. */
export type Made = { id: string; found?: true };

/** An attempt that stopped before its part's id was kept: who was at it, and since when. */
export type Attempt = { by: string; at: string };

export type PartKind<P extends Part = Part> = {
  kind: KindName;
  /** Whether it can be installed for the whole org yet, not only in a space. */
  org?: true;
  /** Whether this app has what it takes. */
  on(app: App): boolean;
  parts(plugin: Plugin): P[];
  /** The Action a part is made with, and what it's given: checked whole before anything's made. */
  action?: string;
  input?(part: P, place: Place): Record<string, unknown>;
  /** What only the plugin's own format can get wrong. */
  check?(part: P, place: Place, app: App, tell: (at: string, message: string) => void): void;
  /** What in a part names others (`{{board.jobs}}`): once all are known, it's whole. */
  holds?(part: P, plugin: Plugin): unknown;
  /**
   * Makes it. `tried`: an earlier attempt may have made it and stopped
   * before its id was kept, so it's looked for first.
   */
  create(ctx: Context, part: P, place: Place, tried?: Attempt): Promise<Made>;
  /** What the plugin's text calls it (`{{skill.triage}}`), when that isn't its id. */
  called?(ctx: Context, id: string): Promise<string>;
  /** What someone could change of it, as it is now; undefined once it's gone. */
  read(ctx: Context, id: string): Promise<unknown>;
  /** Writes it again, as the plugin says it. */
  update?(ctx: Context, id: string, part: P, place: Place): Promise<unknown>;
  /** Takes away one it made. */
  remove?(ctx: Context, id: string): Promise<unknown>;
};

/** Of an answer or a document, the fields someone may change: those said, in one order. */
export const only = <T extends object>(doc: T | null | undefined, fields: (keyof T)[]) =>
  doc ? Object.fromEntries(fields.map((field) => [field, doc[field]])) : undefined;

/** One a stopped attempt made, if it did: by whom, called what, since when. */
export const madeSince = async (
  ctx: Context,
  collection: string,
  place: Place,
  name: string,
  { by, at }: Attempt,
): Promise<string | undefined> =>
  (await ctx.db.collection<{ _id: string }>(collection).findOne({
    in: place.space,
    name,
    by,
    at: { $gte: at },
  }))?._id;
