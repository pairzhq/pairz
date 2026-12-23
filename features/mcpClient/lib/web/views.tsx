/**
 * MCP client's Views on the web: Integrations in three places (a space's
 * Toolbox, the person's Profile, the org's page) and what a message can use,
 * over the composer. Each reads where it is from its hints, and draws one of
 * the components beside it (lib/web/integrations.tsx, can-use.tsx).
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Page, Title } from "../../../../hosts/web/mod.ts";
import { PERSONAL } from "../../../spaces/contract.ts";
import { CanUse, type SkillShown } from "./can-use.tsx";
import { Integrations } from "./integrations.tsx";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

const style = <style href="mcp-client-web" precedence="pairz">{STYLE}</style>;

/** The item an Integrations View shows, from its hints (spaces' item screens). */
const itemOf = (ctx: ViewContext<ReactNode>) =>
  typeof ctx.hints.item === "string" ? ctx.hints.item : undefined;

/** Profile → Toolbox → Integrations (`connected-tools`): the person's own, and the org's. */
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

/** A space's Toolbox → Integrations (`mcp.space`, item `{ _id }`: the space). */
export const spaceView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const space = item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  if (!space) return null;
  // A Personal space is its person's alone: their accounts are Profile's, nothing to install.
  const found = ctx.db.collection<{ kind?: string }>("space").findOne({ _id: space });
  if (found.status === "loading") return null;
  return (
    <>
      {style}
      <Integrations
        call={ctx.call}
        place={found.value?.kind === PERSONAL ? { space, personal: true } : { space }}
        item={itemOf(ctx)}
        compact={ctx.hints.mode === "panel"}
      />
    </>
  );
};

/** Manage organization → Integrations (`mcp.org`): what's installed for everyone. */
export const orgView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => (
  <>
    {style}
    <Integrations call={ctx.call} place={{ org: true }} item={itemOf(ctx)} />
  </>
);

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
