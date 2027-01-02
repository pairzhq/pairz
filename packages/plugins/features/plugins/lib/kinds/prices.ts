/**
 * Price rules: the one part with no Action a person has. A rule is data the
 * runtime applies as it saves an event, so nobody writes one by hand, and only
 * an install does, as the one grant that may (`plugins`), once the person's
 * right to install, and the plugin's to charge (approved.ts), have been
 * checked. An app takes them where it has the usage feature, which declares
 * the `priceRule` collection.
 */
import { type Context, type Filter, grant, type PriceRule } from "pairz";
import { only, ORG, OUT, type Seen, spacesOn } from "pairz/features/spaces/contract";
import { CATEGORIES } from "pairz/features/usage/contract";
import type { PriceSaid } from "../manifest.ts";
import { filled } from "../names.ts";
import { heldTo, lookAt, workflowsHeld } from "../filters.ts";
import { fieldsOf, lookOver } from "../formula.ts";
import type { Part, PartKind, Place } from "./kind.ts";

type Its = Part & { said: PriceSaid; order: number };

const rules = (ctx: Context) => ctx.as(grant("plugins")).db.collection("priceRule");

/** What was used in the spaces on a list, and nowhere else; none, for all of them. */
function usedThere(list: Seen): Filter | undefined {
  const spaces = spacesOn(list);
  if (spaces.length === 1 && !list.includes(ORG)) return { "tags.space": spaces[0] };
  if (!list.includes(ORG)) {
    // Or in a conversation several spaces see, where only the agents all of them have work.
    return { $or: [{ "tags.space": { $in: spaces } }, { "tags.space": { $regex: "^thread:" } }] };
  }
  const out = list.filter((one) => one.startsWith(OUT) && one !== OUT)
    .map((one) => one.slice(OUT.length));
  return out.length ? { "tags.space": { $nin: out } } : undefined;
}

/** What a rule says of where it holds: an agent can work in any space, and what's used out of its plugin's isn't its. */
const held = (list: Seen, use?: Filter) => {
  const space = only(list);
  return {
    ...(use ? { use: { $and: [use, usedThere(list) ?? {}] } } : {}),
    // What's charged for a card is its own space's.
    ...(space ? { space } : { spaceIn: "doc.own" }),
  };
};

const ruleOf = (
  { said: { name: _, title: __, ...said }, order }: Its,
  place: Place,
): Omit<PriceRule, "_id"> => ({
  ...filled(said, place.names),
  ...held(place.list, filled(said.use, place.names) as Filter | undefined),
  plugin: place.plugin.manifest.name,
  install: place.install,
  order,
  installedAt: place.at,
});

/** Whether a rule prices only what the plugin's own agents did. */
const ownAgents = ({ use }: PriceSaid, agents: string[]): boolean => {
  const held = heldTo(use, "tags.agent").map((value) =>
    /^\{\{\s*(?:agent\.)?(.+?)\s*\}\}$/.exec(String(value))?.[1]
  );
  return held.length > 0 &&
    held.every((key) => key === "agents" || agents.includes(key as string));
};

export const prices: PartKind<Its> = {
  kind: "prices",
  on: (app) => !!app.collections.priceRule,
  parts: ({ manifest }) =>
    (manifest.prices ?? []).map((said, order) => ({
      key: said.name,
      title: said.title ?? said.name,
      at: `plugin.json: prices[${order}]`,
      said,
      order,
    })),
  // The first that fits an event sets its price, so where it is in the list counts.
  source: ({ said, order }) => ({ said, order }),
  check({ said }, { plugin: { manifest }, names }, app, tell) {
    const { on, where, use, once, type, cost, price, max } = said;
    const workflows = manifest.workflows ?? [];
    if (!on && !use) tell(".on", "say which events, or which usage (use), it prices");
    for (const type of [on ?? []].flat().filter((one) => !app.events.includes(one))) {
      tell(".on", `this app has no event "${type}"`);
    }
    lookAt(where, workflows, names, (at, message) => tell(`.where${at}`, message));
    lookAt(use, [], names, (at, message) => tell(`.use${at}`, message));
    if (!workflowsHeld(where).length && !ownAgents(said, manifest.agents ?? [])) {
      tell(
        "",
        'it isn\'t tied to the plugin: hold it to one of its workflows ("doc.workflow": ' +
          '"{{workflow.<key>}}" in where) or to its agents ("tags.agent": { "$in": "{{agents}}" } in use)',
      );
    }
    if (use && (once ?? type) !== undefined) {
      tell(
        "",
        "it prices what others used (use), one by one: once and type are for an entry it adds",
      );
    }
    // Counted as an agent's or a computer's, what it charges would read as one.
    if (Object.values(CATEGORIES).flat().some((one) => one === type && one !== "plugin")) {
      tell(".type", `"${type}" is what a use of the app's own is called`);
    }
    if (cost === undefined && price === undefined) tell("", "it needs a price, or a cost");
    for (const [field, formula] of Object.entries({ cost, price })) {
      if (formula === undefined) continue;
      lookOver(formula, said, workflows, app, (at, message) => tell(`.${field}${at}`, message));
    }
    if (max === undefined && fieldsOf(price).some((field) => field.startsWith("$use."))) {
      tell(".max", "a price that follows what a tool reports needs the most it may be");
    }
  },
  // Its id is the same whoever makes it, and again: one is replaced, never made twice.
  async create(ctx, part, place) {
    const id = `${place.install}/${part.key}`;
    await rules(ctx).replaceOne({ _id: id }, ruleOf(part, place), { upsert: true });
    return { id };
  },
  async show(ctx, id, list) {
    const { _id, space: _, spaceIn: __, use, ...rule } = await rules(ctx).findOne({
      _id: id,
    }) as PriceRule;
    const [said] = (use as { $and: Filter[] } | undefined)?.$and ?? [];
    await rules(ctx).replaceOne({ _id: id }, { ...rule, ...held(list, said) });
  },
  async read(ctx, id) {
    const { _id, ...rule } = await rules(ctx).findOne({ _id: id }) as { _id: string } ?? {};
    return _id ? rule : undefined;
  },
  would: ruleOf,
  update: (ctx, id, part, place) => rules(ctx).replaceOne({ _id: id }, ruleOf(part, place)),
  remove: (ctx, id) => rules(ctx).deleteOne({ _id: id }),
};
