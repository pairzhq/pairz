/**
 * The plugins feature's contract: what other code may import from it. The
 * shape of a plugin read from its folder (`Plugin`, `pluginOf`) and of what
 * its `plugin.json` says (`Manifest`, and `MANIFEST`, its JSON Schema); what
 * is wrong with one for an app (`check`, `appOf`); an install record
 * (`Install`), and what screens show of a plugin (`Listed`, `Shown`). The
 * rest is reached by name: its collection (`pluginInstall`) and its Actions
 * (`plugin.install`, `plugin.update`, `plugin.remove`, `plugin.list`,
 * `plugin.get`, and `plugin.adopt`, for an app's `upgrades`; for those from
 * outside `plugin.import`, `plugin.imports`, `plugin.imported`,
 * `plugin.approve`, `plugin.refuse`, `plugin.check` and `plugin.tools`, which
 * an app turns on in `pluginImports`). An app offers
 * its plugins in the `plugins` resource, each by its name, and says which one
 * new orgs start with in `pluginDefaults`.
 */
import type { Formula } from "./lib/manifest.ts";
import type { Teammate } from "pairz/features/spaces/contract";
import type { Attempt, KindName } from "./lib/kinds/kind.ts";
import type { Plugin } from "./lib/plugin.ts";
import type { Difference } from "./lib/differ.ts";
import type { IntegrationSaid } from "./lib/manifest.ts";
import type { Left } from "./lib/outside/left.ts";
import type { License } from "./lib/outside/license.ts";
import type { Source } from "./lib/outside/source.ts";

export { type App, appOf } from "./lib/app.ts";
export { check } from "./lib/check.ts";
export { type Formula, MANIFEST, type Manifest } from "./lib/manifest.ts";
export { type Plugin, type PluginAgent, pluginOf, type Problem } from "./lib/plugin.ts";
export type { PluginImports } from "./lib/outside/get.ts";
export type { Left as ImportLeft, LeftWhy as ImportLeftWhy } from "./lib/outside/left.ts";
export type { License as ImportLicense } from "./lib/outside/license.ts";
export type { Source as ImportSource } from "./lib/outside/source.ts";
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
  /** `removed`, it's what a plugin left: its boards, for the next install to find. */
  state: "installing" | "installed" | "updating" | "removing" | "removed";
  /** Why the work on it stopped; empty once it went on. */
  problem?: string;
  /** Each part's id: `parts.agents.checker` is `checker-2`. */
  parts: ByPart<string>;
  /** Each part's hash as the plugin wrote it: one that has another now, someone changed. */
  hashes: ByPart<string>;
  /** What each was written from (a hash; a board's, whole): another version's differs, or doesn't. */
  said: ByPart<unknown>;
  /** What it reaches and charges, as someone last said yes to. */
  agreed: Terms;
  /** Those that were there before it; an agent of the whole org's, the spaces it worked in already. */
  found: ByPart<true | string[]>;
  /**
   * The whole org's install this space's hangs from: it has the skills, the
   * agents and the integrations, and this one what each space has of its own.
   */
  under?: string;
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
  updated?: string;
};

/** One copy of a plugin brought from outside: exactly what, from where. */
export type ImportCopy = {
  /** A hash of its files, as they were turned into a plugin's: what a yes is to. */
  digest: string;
  version: string;
  source: Source;
  license?: License;
  /** What was left out of it, and why. */
  left: Left[];
  /** Files of its skills that are programs, which nothing runs. */
  scripts: string[];
  /** Who brought it: a person (`person:ana`), or the app, as it looked for something newer. */
  by: string;
  at: string;
};

/** The tools someone named as they approved one: its servers' by their names, and this app's for its agents. */
export type Picks = {
  integrations: { name: string; tools: string[] }[];
  agents: { name: string; tools: string[] }[];
  /** How many times they were named for this copy: each is a version of its own. */
  times: number;
};

export type ImportApproved = ImportCopy & {
  picks: Picks;
  /** Who said yes, and when. */
  yes: { by: string; at: string };
};

/** A plugin brought from outside to a space. */
export type Import = {
  /** As its install's: `<plugin>@<space>`. */
  _id: string;
  plugin: string;
  title: string;
  space: string;
  by: string;
  at: string;
  approved?: ImportApproved;
  /** Another copy, or the first, that waits for a yes: nothing of it is used until then. */
  waiting?: ImportCopy;
  checked?: string;
  /** Why something newer couldn't be looked for. */
  problem?: string;
  /** Its source took it down, and when that was seen. */
  gone?: string;
  /** The version someone last said no to: it isn't brought again by itself. */
  refused?: string;
};

/** An import as a list shows it. */
export type ImportListed = Pick<Import, "plugin" | "title" | "space" | "by" | "at" | "problem"> & {
  import: string;
  /** Its space's name, and who asked for what waits. */
  where: string;
  byName: string;
  /** Where it came from, for a person to open. */
  page: string;
  /** `waiting`, for a yes; `newer`, another version does, and the approved one goes on. */
  state: "waiting" | "newer" | "approved";
  version: string;
  gone?: string;
};

/** A file as it's read before a yes: what nobody would see in it is in sight, and counted. */
export type ImportFile = { path: string; text: string; hidden?: Record<string, number> };

/** One copy whole, for who decides on it. */
export type ImportRead = Omit<ImportCopy, "by"> & {
  page: string;
  byName: string;
  description?: string;
  maker?: string;
  files: ImportFile[];
  agents: { key: string; name: string; description?: string }[];
  integrations: IntegrationSaid[];
  /** Why it couldn't be installed here. */
  problems: string[];
};

/** Another version beside the approved one: each file that isn't as it was, and how that one was. */
export type ImportChange = { path: string; is: "new" | "gone" | "changed"; was?: string };

/** An import whole: `plugin.imported`. */
export type Imported = ImportListed & {
  /** Whether the asker may approve it, and whether they manage its space. */
  approves: boolean;
  manage: boolean;
  /** What waits. */
  waiting?: ImportRead;
  /** The approved one, with the tools that were named. */
  approved?: ImportRead & Pick<ImportApproved, "picks"> & { yesName: string; yesAt: string };
  /** What waits beside the approved one. */
  changes?: ImportChange[];
  /** The tools of this app that an agent from outside may have. */
  tools: string[];
};

/** Where a plugin stands in a space. */
export type State = "offered" | Exclude<Install["state"], "removed">;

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
  /** It's installed for the whole org. In a space it's `offered` until it's turned on there. */
  everywhere?: true;
  /** How many of each kind it adds. */
  adds: Partial<Record<KindName, number>>;
  /** Whether using it costs something of its own. */
  charges: boolean;
  /** The app offers another version than the one installed. */
  newer?: true;
  /** It was brought from outside: its import's id. */
  outside?: string;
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

/** An outside service a plugin reaches: its address, and the tools it's asked for. */
export type Reached = {
  name: string;
  url: string;
  tools: string[];
  /** Who signs in: one account for everyone (`space`), or nobody (`none`); each person, unless said. */
  mode?: "each" | "space" | "none";
};

/** What a plugin reaches and charges, as someone says yes to it. */
export type Terms = {
  /** The app's tools its agents and routines use, and the app's agents it brings. */
  tools: string[];
  agents: string[];
  integrations: Reached[];
  /** The events that start its routines. */
  events: string[];
  /** Its routines, each with a hash of when it starts. */
  starts: { name: string; when: string }[];
  /** `rule`: a hash of all else that says what it's for, and how much. */
  charges: (Charge & { rule: string })[];
};

/** What another version reaches or charges past what was agreed to: someone says yes to it. */
export type Asks = Omit<Terms, "charges" | "starts"> & {
  /** Its routines, by name, that would start at other times or on other things. */
  starts: string[];
  /** Prices that are new, or not what they were. */
  charges: { now: Charge; before?: Charge }[];
  /** Prices of its agents' work that go, which leaves it at the usual price. */
  usual: Charge[];
};

/** One of a plugin's parts, as Actions name it (`agents/checker`) and as people do. */
export type Named = { part: string; kind: KindName; name: string };

/** What another version would do to what's installed. */
export type Update = {
  version: string;
  adds: Named[];
  changes: Named[];
  /** Those it hasn't any more: they go. */
  drops: Named[];
  /** Those someone changed, or took away: they stay so. */
  keeps: Named[];
  /** What it asks before: `plugin.update` takes the version, as `confirm`. */
  asks?: Asks;
};

/** A part someone changed, and where the plugin's own differs: to be taken with `plugin.update`'s `take`. */
export type Offer = Named & {
  /** They took it away. */
  gone?: true;
  differences: Difference[];
};
export type { Difference };

/** A plugin whole, as its screen shows it. */
export type Shown = Omit<Listed, "adds" | "charges" | "newer"> & {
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
    integrations: (Reached & { id?: string })[];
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
  /** What the version offered would do here, when it's another. */
  update?: Update;
  /** Of the version installed, what the plugin says of the parts someone changed. */
  offers: Offer[];
  /** The whole org's: the spaces it's on in, by name. */
  spaces?: string[];
  /** What someone wrote in its agents and skills, for whoever may remove it: theirs to keep. */
  edited: Named[];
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
