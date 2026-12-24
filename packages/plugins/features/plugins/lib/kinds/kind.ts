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
  /** What the plugin says of it, names in braces and all: another version's differs, or doesn't. */
  said: unknown;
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
  /** Whether its agents are the whole org's, and this space only uses the plugin. */
  shared: boolean;
  /** The ids of its integrations that are there: all an agent from outside may use. */
  apps: string[];
};

/** A part that's there: its id, and `found` when it was before the plugin; in the whole org, where. */
export type Made = { id: string; found?: true | string[] };

/** What someone could change of a part, as it is: its fields, by name. */
export type Its = Record<string, unknown>;

export type PartKind<P extends Part = Part> = {
  kind: KindName;
  /** Kept once by a plugin of the whole org's; any other kind, each space that uses it has its own. */
  org?: true;
  /** Whether this app has what it takes. */
  on(app: App): boolean;
  parts(plugin: Plugin): P[];
  /** The Action a part is made with, and what it's given: checked whole before anything's made. */
  action?: string;
  input?(part: P, place: Place): Record<string, unknown>;
  /** What it's written from, when that's more than what the plugin says of it. */
  source?(part: P): unknown;
  /** What only the plugin's own format can get wrong. */
  check?(part: P, place: Place, app: App, tell: (at: string, message: string) => void): void;
  /**
   * People write in it, so one they changed is theirs to keep: taking the
   * plugin away leaves it, unless they say not to.
   */
  authored?: true;
  /** It holds what people did, so it outlasts the plugin. */
  lasting?: {
    /** Adds what another version brings to it, whoever changed it; `before`: what the last one said. */
    add(ctx: Context, id: string, part: P, before: unknown): Promise<void>;
    /** Whether one an earlier install left can be used again; one put away is brought back. */
    again(ctx: Context, id: string, space: string): Promise<boolean>;
  };
  /** Makes it, or finds it there. */
  create(ctx: Context, part: P, place: Place): Promise<Made>;
  /** What the plugin's text calls it (`{{skill.triage}}`), when that isn't its id. */
  called?(ctx: Context, id: string): Promise<string>;
  /** What someone could change of it, as it is now; undefined once it's gone. */
  read(ctx: Context, id: string, space: string): Promise<Its | undefined>;
  /** What `read` says of it once it's written as the plugin says it; `now`, as it is. */
  would(part: P, place: Place, now?: Its): Its;
  /** Writes it again, as the plugin says it. */
  update?(ctx: Context, id: string, part: P, place: Place): Promise<unknown>;
  /** Takes away one it made. */
  remove?(ctx: Context, id: string, space: string, found?: true | string[]): Promise<unknown>;
};

/** Of an answer or a document, the fields someone may change: those said, in one order. */
export const only = <T extends object>(doc: T | null | undefined, fields: (keyof T)[]) =>
  doc ? Object.fromEntries(fields.map((field) => [field, doc[field]])) : undefined;
