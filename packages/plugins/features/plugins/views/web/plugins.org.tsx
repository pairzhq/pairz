/** Manage organization → Plugins (kind `plugins.org`): the whole org's; with the hint `item`, one of them. */
import type { ReactNode } from "react";
import type { ViewContext } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import spaceView from "./plugins.space.tsx";

const orgView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode =>
  spaceView({ _id: ORG }, ctx);

export default orgView;
