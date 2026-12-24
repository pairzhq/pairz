/**
 * Price rules: the one part with no Action a person has. A rule is data the
 * runtime applies as it saves an event, so nobody writes one by hand, and only
 * an install does, as the one grant that may (`plugins`), once the person's
 * right to install, and the plugin's to charge (approved.ts), have been
 * checked. An app takes them where it has the usage feature, which declares
 * the `priceRule` collection.
 */
import { type Context, grant, type PriceRule } from "pairz";
import { CATEGORIES } from "pairz/features/usage/contract";
import type { PriceSaid } from "../manifest.ts";
import { filled } from "../names.ts";
import { boardsHeld, heldTo, lookAt } from "../filters.ts";
import { fieldsOf, lookOver } from "../formula.ts";
import type { Part, PartKind, Place } from "./kind.ts";

type Its = Part & { said: PriceSaid; order: number };

const rules = (ctx: Context) => ctx.as(grant("plugins")).db.collection("priceRule");

const ruleOf = (
  { said: { name: _, title: __, ...said }, order }: Its,
  place: Place,
): Omit<PriceRule, "_id"> => ({
  ...filled(said, place.names),
  // Its agents work in every space, and it prices what they do in those that use the plugin.
  ...(said.use && place.shared
    ? { use: filled({ $and: [said.use, { "tags.space": place.space }] }, place.names) }
    : {}),
  space: place.space,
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
    const boards = manifest.boards ?? [];
    if (!on && !use) tell(".on", "say which events, or which usage (use), it prices");
    for (const type of [on ?? []].flat().filter((one) => !app.events.includes(one))) {
      tell(".on", `this app has no event "${type}"`);
    }
    lookAt(where, boards, names, (at, message) => tell(`.where${at}`, message));
    lookAt(use, [], names, (at, message) => tell(`.use${at}`, message));
    if (!boardsHeld(where).length && !ownAgents(said, manifest.agents ?? [])) {
      tell(
        "",
        'it isn\'t tied to the plugin: hold it to one of its boards ("doc.board": ' +
          '"{{board.<key>}}" in where) or to its agents ("tags.agent": { "$in": "{{agents}}" } in use)',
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
      lookOver(formula, said, boards, app, (at, message) => tell(`.${field}${at}`, message));
    }
    if (max === undefined && fieldsOf(price).some((field) => field.startsWith("$use."))) {
      tell(".max", "a price that follows what a tool reports needs the most it may be");
    }
  },
  async stray(ctx, { install, key }) {
    const _id = `${install}/${key}`;
    return await rules(ctx).findOne({ _id }) ? _id : undefined;
  },
  // Its id is the same whoever makes it, and again: one is replaced, never made twice.
  async create(ctx, part, place) {
    const id = `${place.install}/${part.key}`;
    await rules(ctx).replaceOne({ _id: id }, ruleOf(part, place), { upsert: true });
    return { id };
  },
  async read(ctx, id) {
    const { _id, ...rule } = await rules(ctx).findOne({ _id: id }) as { _id: string } ?? {};
    return _id ? rule : undefined;
  },
  would: ruleOf,
  update: (ctx, id, part, place) => rules(ctx).replaceOne({ _id: id }, ruleOf(part, place)),
  remove: (ctx, id) => rules(ctx).deleteOne({ _id: id }),
};
