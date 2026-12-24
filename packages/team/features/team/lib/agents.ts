/**
 * What making and changing agents share. Agents people make: `agent.create`
 * makes one where they say (`in`), named after what it's shown as (`Maya` is
 * called `maya`; `maya-2` when that's taken), from the app's tools and
 * models, or from one the app declares
 * (`from`, to start from what it is); `agent.update` changes it,
 * `agent.delete` removes it; `agent.draft` writes instructions from what
 * it should do, for a person to read before making it. Who may make or
 * change one where it belongs is the rules' business (with the access
 * feature: those who manage that space).
 *
 * The org's team, by its owners and admins: one made for the org (`in: "*"`)
 * joins every space in use, and new ones as they're made; it can work `like`
 * one of the app's agents (that one's model, where the app chooses). One of
 * the app's agents changed (`agent.update`) is the org's version of it, its
 * model still the app's to choose, and its `tools` (the whole list, as for
 * any agent) kept as what they change of the app's, so tools the app adds
 * later reach it; deleted (`agent.delete`), it's off the team: it leaves
 * every space and joins no new one. `agent.restore` puts it back, as the
 * org had it; `agent.reset` drops the org's changes, back to the app's, on
 * the team. That it's off is said on the org's document of it, or, for one
 * something installed for the whole org brought (a plugin), with that.
 */
import { type Context, invalid } from "pairz";
import type { ModelRef } from "pairz/features/models/contract";
import {
  type Agent,
  agentsOf,
  defaults,
  modelOf,
  SEND,
  type Tool,
} from "pairz/features/chat/contract";
import { broughtTo, must, ORG } from "pairz/features/spaces/contract";
import { checkInstructions } from "./limits.ts";

/** @maxLength 64 */
type IntegrationId = string;

/** What an agent is made with, as people give it (`agent.create`, `agent.update`). */
export interface AgentFields {
  /**
   * @minLength 1
   * @maxLength 60
   */
  name?: string;
  /** @maxLength 500 */
  description?: string;
  // As long as the app lets them be (`team.instructionsLimit`: lib/limits.ts).
  instructions?: string;
  /** @minLength 1 */
  model?: string;
  effort?: string;
  /** @maxItems 64 */
  tools?: string[];
  // The integrations it may use, by their ids: none when empty; null, all its person has.
  /** @maxItems 100 */
  integrations?: IntegrationId[] | null;
  /** @maxLength 16 */
  icon?: string;
  // One of the app's agents whose model it takes, where the app chooses; "" for its own.
  like?: string;
}

export const forbidden = (agent: string) =>
  Object.assign(new Error(`Only those who manage where "${agent}" belongs change it.`), {
    code: "forbidden",
  });

/** The model a ref tries first, as `"provider/model"` or an alias. */
export function firstOf(ref: ModelRef | undefined): string | undefined {
  if (typeof ref === "string") return ref;
  if (Array.isArray(ref)) return firstOf(ref[0]);
  return ref && typeof ref === "object" ? firstOf(ref.model as ModelRef) : undefined;
}

/** The model agents are made with unless someone says: the app's first default agent's. */
export function usualModel(ctx: Pick<Context, "resources">): string | undefined {
  const declared = agentsOf(ctx);
  return firstOf(declared[defaults(declared)[0]]?.model);
}

/** A quick model for drafting: the app's `cheap` alias when it has one, else the usual one. */
export function draftingModel(ctx: Pick<Context, "resources">): string | undefined {
  return (ctx.resources.model as Record<string, unknown> | undefined)?.cheap !== undefined
    ? "cheap"
    : usualModel(ctx);
}

/** Throws unless the caller runs the org: its team is its owners' and admins'. */
export const runsTeam = (ctx: Context) =>
  must(ctx, "manage", ORG, "Only the org's owners and admins change its team.");

/** What one of the app's agents is shown as: its name, else its id with a capital. */
export const nameOf = (id: string, agent: Agent) => agent.name ?? id[0].toUpperCase() + id.slice(1);

/** The org's version of one of the app's agents, as it starts: the app's, the org's from now on. */
export async function versionOf(
  ctx: Context,
  id: string,
  agent: Agent,
  more: Record<string, unknown> = {},
) {
  await ctx.db.collection("agent").insertOne({
    _id: id,
    name: nameOf(id, agent),
    ...(agent.description ? { description: agent.description } : {}),
    instructions: agent.instructions ?? "",
    ...(agent.icon ? { icon: agent.icon } : {}),
    in: ORG,
    by: `${ctx.actor!.kind}:${ctx.actor!.id}`,
    at: new Date().toISOString(),
    ...more,
  });
}

/** Takes one of the app's agents off the org's team, or puts it back, wherever that's said of it. */
export async function setOff(ctx: Context, id: string, off: boolean) {
  const team = await broughtTo(ctx.as().db, ctx);
  const brought = team.find((one) => one.agent === id);
  for (const set of brought?.set ?? []) await ctx.call(set, { agent: id, off });
  if (!brought?.document) return;
  const agents = ctx.db.collection("agent");
  if (!off) await agents.updateOne({ _id: id }, { $unset: { off: "" } });
  else if (await agents.findOne({ _id: id })) {
    await agents.updateOne({ _id: id }, { $set: { off } });
  } else await versionOf(ctx, id, agentsOf(ctx)[id], { off });
}

/** The kind of work it does, by name (the tiers say which there are; an unknown one is the first). */
export function likeOf(_ctx: Context, like?: string): string | undefined {
  if (!like) return undefined;
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(like)) throw invalid(`"${like}" isn't a kind of work.`);
  return like;
}

/**
 * Throws unless every tool is the app's (or `send_message`), and one an agent `outside` may have
 * when it's from there, and the model can be called.
 */
export async function checked(ctx: Context, given: AgentFields, outside = false) {
  checkInstructions(ctx.resources, given.instructions);
  const tools = (ctx.resources.tools ?? {}) as Record<string, Tool>;
  const unknown = (given.tools ?? []).filter((name) => name !== SEND && !tools[name]);
  if (unknown.length) throw invalid(`No tool ${unknown.map((t) => `"${t}"`).join(", ")}.`);
  const kept = outside ? (given.tools ?? []).filter((name) => tools[name]?.outside === false) : [];
  if (kept.length) {
    throw invalid(`An agent from outside can't have ${kept.map((t) => `"${t}"`).join(", ")}.`);
  }
  if (given.model) {
    await ctx.call("models.check", {
      model: modelOf({ instructions: "", model: given.model, effort: given.effort as never }),
      port: "llm",
    }).catch((error) => {
      throw invalid((error as Error).message);
    });
  }
}

/** What `name` is called by: lowercase, dashes, unique among agents (`maya`, `maya-2`). */
export async function handleFor(ctx: Context, name: string): Promise<string> {
  const base = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "agent";
  const declared = agentsOf(ctx);
  const made = ctx.as().db.collection("agent");
  for (let n = 1;; n++) {
    const handle = n === 1 ? base : `${base}-${n}`;
    if (!declared[handle] && !await made.findOne({ _id: handle })) return handle;
  }
}
