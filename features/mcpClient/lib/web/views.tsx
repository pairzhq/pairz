/**
 * MCP client's Views on the web: Integrations in three places (a space's
 * Plugins, the person's Settings, the org's page) and what a message can use,
 * over the composer. Each reads where it is from its hints, and draws one of
 * the components beside it (lib/web/integrations.tsx, can-use.tsx).
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Page, Title } from "../../../../hosts/web/mod.ts";
import { ORG, PERSONAL, placePath } from "../../../spaces/contract.ts";
import { Glance } from "../../../spaces/contract.web.ts";
import { CanUse, type SkillShown } from "./can-use.tsx";
import { type Call, idOf, useHere } from "./here.ts";
import { Integrations, type Place } from "./integrations.tsx";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

const style = <style href="mcp-client-web" precedence="pairz">{STYLE}</style>;

/** The item an Integrations View shows, from its hints (spaces' item screens). */
const itemOf = (ctx: ViewContext<ReactNode>) =>
  typeof ctx.hints.item === "string" ? ctx.hints.item : undefined;

/** Settings → Integrations (`connected-tools`): the person's own, and the org's. */
export const mineView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => (
  <Page
    title={say("integrations")}
    description={say("integrationsNote")}
    icon="tool"
    density={ctx.hints.mode === "panel" ? "panel" : "full"}
  >
    <Title text={say("integrations")} />
    {style}
    <Integrations
      call={ctx.call}
      place={{ mine: true }}
      item={itemOf(ctx)}
      compact={ctx.hints.mode === "panel"}
    />
  </Page>
);

/**
 * Plugins → Integrations, on a place's page (`mcp.place`, item `{ _id }`): a space's, or, on the
 * org's (`*`), what's installed for everyone.
 */
export const placeView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const at = item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  if (!at) return null;
  const list = (place: Place) => (
    <>
      {style}
      <Integrations
        call={ctx.call}
        place={place}
        item={itemOf(ctx)}
        compact={ctx.hints.mode === "panel"}
      />
    </>
  );
  if (at === ORG) return list({ org: true });
  // A Personal space is its person's alone: their accounts are Profile's, nothing to install.
  const found = ctx.db.collection<{ kind?: string }>("space").findOne({ _id: at });
  if (found.status === "loading") return null;
  return list(found.value?.kind === PERSONAL ? { space: at, personal: true } : { space: at });
};

/** How many integrations a glance names. */
const NAMED = 5;

/** Those installed for everyone, at a glance on the org's Overview (`mcp.glance`); nothing with none. */
export const glanceView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => (
  <Everyones call={ctx.call} />
);

function Everyones({ call }: { call: Call }): ReactNode {
  const rows = useHere(call).here?.integrations.filter((row) => row.in === ORG) ?? [];
  const page = placePath(ORG, "tools");
  return rows.length
    ? (
      <Glance
        title={say("integrations")}
        icon="tool"
        count={rows.length}
        href={page}
        items={rows.slice(0, NAMED).map((row) => ({
          key: idOf(row),
          label: row.name,
          href: `${page}&item=${encodeURIComponent(idOf(row))}`,
        }))}
      />
    )
    : null;
}

/** Over the composer (`mcp.composer`, chat's `composerNotes`): what this message can use here. */
export const composerView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const space = typeof ctx.hints.in === "string" ? ctx.hints.in : undefined;
  const skills = space ? skillsIn(ctx, space) : [];
  if (skills === undefined) return null;
  const where = typeof ctx.hints.where === "string" ? ctx.hints.where : undefined;
  return (
    <>
      {style}
      <CanUse call={ctx.call} space={space} where={where} skills={skills} />
    </>
  );
};

/**
 * The skills a space's agents have, as the skills feature lists them (its
 * `list` query, through the runtime); none where the app has no skills.
 * `undefined` while they load.
 */
function skillsIn(ctx: ViewContext<ReactNode>, space: string): SkillShown[] | undefined {
  try {
    return ctx.db.collection("skill").query<SkillShown[]>("list", { in: space }).value;
  } catch {
    return [];
  }
}
