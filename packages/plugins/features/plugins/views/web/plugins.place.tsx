/** A place's Plugins (kind `plugins.place`, item `{ _id }`: a space, or `*`, the whole org); with the hint `item`, one of them. */
import type { ReactNode } from "react";
import type { ViewContext } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import type { Install } from "../../contract.ts";
import { Plugins } from "../../lib/web/plugins.tsx";
import STYLE from "../../lib/web/style.css.ts";

const placeView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const space = item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  if (!space) return null;
  const records = ctx.db.collection<Install>("pluginInstall").find({ space: { $in: [space, ORG] } })
    .value;
  return (
    <>
      <style href="plugins-web" precedence="pairz">{STYLE}</style>
      <Plugins
        call={ctx.call}
        space={space}
        {...(typeof ctx.hints.item === "string" ? { item: ctx.hints.item } : {})}
        records={records as Install[] | undefined}
        compact={ctx.hints.mode === "panel"}
      />
    </>
  );
};

export default placeView;
