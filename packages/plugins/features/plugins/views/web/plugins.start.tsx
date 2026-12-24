/** What a new space starts with (kind `plugins.start`, item `{ _id }`: the space; hint `done`: closing it). */
import type { ReactNode } from "react";
import type { ViewContext } from "pairz";
import { StartWith } from "../../lib/web/start.tsx";
import STYLE from "../../lib/web/style.css.ts";

const startView = (item: { _id: string }, ctx: ViewContext<ReactNode>): ReactNode => (
  <>
    <style href="plugins-web" precedence="pairz">{STYLE}</style>
    <StartWith call={ctx.call} space={item._id} done={ctx.hints.done as () => void} />
  </>
);

export default startView;
