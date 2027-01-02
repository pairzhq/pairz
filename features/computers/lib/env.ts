/**
 * A space's environment, as work gets it: read as the system, secrets
 * opened (see collections/envVar.ts). Its computers' jobs and shells get
 * those `computers` says; an app gets all of them, its own over the space's.
 */
import type { Context } from "../../../runtime/mod.ts";
import { forbidden, invalid } from "../../../runtime/mod.ts";
import { ALL, GUESTS, listGiven, listOf, rightsTo, type Seen } from "../../spaces/contract.ts";
import type { EnvVar } from "../collections/envVar.ts";
import { both, hadIn } from "./env-places.ts";
import { fail } from "./claims.ts";
import { unseal } from "./seal.ts";
import { settingsOf } from "./settings.ts";

/** The refusal to change a variable with this list. */
const whoChanges = (list: Seen): string =>
  list.includes(ALL)
    ? "Only the org's owners and admins change what all spaces' computers and apps are given."
    : list.length > 1
    ? "Only those who manage every space that has this variable can change it."
    : "Only those who manage this space can change its environment.";

/**
 * Whether whoever asks may change what these spaces have: who manages each, or the system (an
 * agent never manages a space, so never changes it).
 */
export async function mustManage(ctx: Context, list: Seen): Promise<void> {
  if (!(await rightsTo(ctx, list, "manage")).whole) throw forbidden(whoChanges(list));
}

/**
 * The list a variable is given, checked: spaces that are there, or all of them; never guests, who
 * would read what it says and could run with it.
 */
export async function envList(ctx: Context, given: string | readonly string[]): Promise<Seen> {
  const list = await listGiven(ctx.as(), [given].flat());
  if (list.includes(GUESTS)) {
    throw invalid("A variable stays with the org's own people: it can't be opened to guests.");
  }
  return list;
}

/** The variable of this name that has just this list (an app's own, with `app`). */
export const varOf = async (
  ctx: Pick<Context, "db">,
  { list, name, app }: { list: Seen; name: string; app?: string },
): Promise<EnvVar | undefined> =>
  (await ctx.db.collection<EnvVar>("envVar").find({ name, app: app ?? { $exists: false } }))
    .find((found) => found.in.join() === list.join());

/**
 * Refuses a name that a space on the list would then have twice: what runs there would be given
 * one of the two. Asked in the transaction that writes it, so two made at once aren't both.
 */
export async function mustBeFree(
  ctx: Pick<Context, "db">,
  { _id, name, in: list }: Pick<EnvVar, "_id" | "name" | "in">,
): Promise<void> {
  const others = await ctx.db.collection<EnvVar>("envVar").find({
    _id: { $ne: _id },
    name,
    app: { $exists: false },
  });
  for (const other of others) {
    const twice = both(list, other.in);
    if (!twice.length) continue;
    const named = (await ctx.db.collection<{ _id: string; name: string }>("space").find(
      { _id: { $in: twice } },
      { sort: { name: 1 } },
    )).map((space) => space.name).join(", ");
    // Made for one space, which has it with others: that one is for more than it.
    const more = list.length === 1 && other.in.length > 1 && named;
    throw invalid(
      named
        ? `${named} ${twice.length > 1 ? "have" : "has"} ${name} already` +
          (more
            ? `, with other spaces. To give ${named} its own, leave it out of that one first.`
            : `. Leave ${twice.length > 1 ? "them" : "it"} out of this one, or remove that one.`)
        : `All spaces have ${name} already: change that one.`,
    );
  }
}

/** Its value, opened (a secret's). */
async function valueOf(ctx: Pick<Context, "resources">, found: EnvVar): Promise<string> {
  if (!found.secret) return found.value ?? "";
  return found.sealed ? await unseal(settingsOf(ctx).key, found._id, found.sealed) : "";
}

/**
 * The environment at a place, names to values: a space's; where several spaces see what's there
 * (a channel of theirs), what each of them has. `computers`, only what computers get; `app`, an
 * app's (all the space's, its own over them).
 */
export async function envOf(
  ctx: Context,
  place: string,
  options: { computers?: boolean; app?: string } = {},
): Promise<Record<string, string>> {
  const system = ctx.as();
  const vars = system.db.collection<EnvVar>("envVar");
  const own = await vars.find({
    ...hadIn(await listOf(place, system)),
    app: { $exists: false },
  });
  const env: Record<string, string> = {};
  for (const found of own) {
    if (options.computers && !found.computers) continue;
    env[found.name] = await valueOf(ctx, found);
  }
  if (options.app) {
    for (const found of await vars.find({ in: place, app: options.app })) {
      env[found.name] = await valueOf(ctx, found);
    }
  }
  return env;
}

/** Overrides a caller gives (`env`: names to text), checked; and the space's computers' under them. */
export async function jobEnv(
  ctx: Context,
  space: string,
  given: unknown,
): Promise<Record<string, string>> {
  const overrides: Record<string, string> = {};
  if (given !== undefined) {
    if (!given || typeof given !== "object" || Array.isArray(given)) {
      throw fail("env is an object of names to values");
    }
    for (const [name, value] of Object.entries(given)) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || typeof value !== "string") {
        throw fail(`"${name}" isn't an environment variable (a name, text)`);
      }
      overrides[name] = value;
    }
  }
  return { ...await envOf(ctx, space, { computers: true }), ...overrides };
}
