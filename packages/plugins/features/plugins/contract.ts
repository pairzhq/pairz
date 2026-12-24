/**
 * The plugins feature's contract: what other code may import from it. The
 * shape of a plugin read from its folder (`Plugin`, `pluginOf`) and of what
 * its `plugin.json` says (`Manifest`, and `MANIFEST`, its JSON Schema); what
 * is wrong with one for an app (`check`, `appOf`); an install record
 * (`Install`), and what screens show of a plugin (`Listed`, `Shown`). The
 * rest is reached by name: its collection (`pluginInstall`) and its Actions
 * (`plugin.install`, `plugin.list`, `plugin.get`, and `plugin.adopt`, for an
 * app's `upgrades`). An app offers its plugins in the `plugins` resource, each
 * by its name, and says which one new orgs start with in `pluginDefaults`.
 */
import type { Formula } from "./lib/manifest.ts";
import type { Teammate } from "pairz/features/spaces/contract";
import type { Attempt, KindName } from "./lib/kinds/kind.ts";
import type { Plugin } from "./lib/plugin.ts";

export { type App, appOf } from "./lib/app.ts";
export { check } from "./lib/check.ts";
export { type Formula, MANIFEST, type Manifest } from "./lib/manifest.ts";
export { type Plugin, type PluginAgent, pluginOf, type Problem } from "./lib/plugin.ts";
export type { Attempt as InstallAttempt, KindName as PluginPart } from "./lib/kinds/kind.ts";

/** The `plugins` resource: what an app offers, by name; `null` takes one back. */
export type Plugins = Record<string, Plugin | null>;

/**
 * The `pluginDefaults` resource: the plugin a new org starts with (`org`, one
 * the app offers), unless a partner whose link brought it says another.
 */
export type PluginDefaults = { org?: string };

/** Something kept for each part, by its kind and the plugin's name for it. */
export type ByPart<T> = Partial<Record<KindName, Record<string, T>>>;

/** A plugin installed somewhere. */
export type Install = {
  /** `<plugin>@<space>`; the whole org's, `<plugin>@org`. */
  _id: string;
  plugin: string;
  title: string;
  version: string;
  /** A hash of all its files: which exact version it is. */
  digest: string;
  scope: "space" | "org";
  /** The space it's in; `*`, the whole org. */
  space: string;
  by: string;
  state: "installing" | "installed" | "removing";
  /** Why an install stopped; empty once it went on. */
  problem?: string;
  /** Each part's id: `parts.agents.checker` is `checker-2`. */
  parts: ByPart<string>;
  /** Each part's hash as it was installed. */
  hashes: ByPart<string>;
  /** Those that were there before it. */
  found?: ByPart<boolean>;
  /**
   * The whole org's: the app's agents it brings to every space, the one to
   * talk to first first, and those the org took off its team.
   */
  team?: Teammate[];
  /** Those being made, or an attempt was making when it stopped. */
  tried: ByPart<Attempt>;
  /** How many times it changed: each change is made from the one before it. */
  rev: number;
  at: string;
  installed?: string;
};

/** Where a plugin stands in a space. */
export type State = "offered" | Install["state"];

/** A plugin as a space's list shows it. */
export type Listed = {
  plugin: string;
  title: string;
  /** The version installed, else the one offered. */
  version: string;
  description?: string;
  icon?: string;
  maker?: string;
  state: State;
  /** It's installed for the whole org, not in this space alone. */
  everywhere?: true;
  /** How many of each kind it adds. */
  adds: Partial<Record<KindName, number>>;
  /** Whether using it costs something of its own. */
  charges: boolean;
};

/** What a plugin takes from the credits, as people read it before they install it. */
export type Charge = {
  name: string;
  title: string;
  /** How much; none when it follows what the work cost, which isn't theirs to see. */
  price?: Formula;
  /** The most one may be. */
  max?: number;
  /** What it's for: something that happens (`event`), one time each (`once`), or its agents' use (`use`). */
  per: "event" | "once" | "use";
};

/** A plugin whole, as its screen shows it. */
export type Shown = Omit<Listed, "adds" | "charges"> & {
  /** Whether the asker may install it here. */
  manage: boolean;
  /** Whether the app still offers it. */
  offered: boolean;
  adds: {
    skills: { name: string; description: string; id?: string }[];
    agents: { name: string; description?: string; icon?: string; tools: string[]; id?: string }[];
    boards: {
      name: string;
      columns: string[];
      fields: { id: string; name: string }[];
      id?: string;
    }[];
    routines: { name: string; id?: string }[];
  };
  reaches: {
    /** Outside services: each one's address, and the tools it's asked for. */
    integrations: { name: string; url: string; tools: string[]; id?: string }[];
    /** The app's tools its agents and routines use. */
    tools: string[];
    /** The app's agents it brings into the space. */
    agents: string[];
  };
  charges: Charge[];
  /** Why it can't be installed, for those who could. */
  problems: string[];
  /** How many parts it has, and how many are there: how far its install is. */
  parts: number;
  made: number;
  /** Why its install stopped. */
  problem?: string;
  /** What to do first, and whom to ask. */
  start?: string;
  answers?: { id: string; name: string };
  installed?: string;
};

/** What an org starts with, as a person reads it when they're welcomed. */
export type Started = {
  /** Those installed for the whole org, and the one it started with where they read it. */
  plugins: {
    plugin: string;
    title: string;
    description?: string;
    icon?: string;
    maker?: string;
    /** The partner whose link brought the org, when it came from them. */
    from?: string;
    state: Install["state"];
    /** Who came with it. */
    agents: { id: string; name: string; icon?: string; description?: string }[];
    /** What to do first. */
    start?: string;
  }[];
  /** Others they could add where they are; none for someone who couldn't. */
  others: { plugin: string; title: string; description?: string; icon?: string }[];
};
