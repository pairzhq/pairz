import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { ORG } from "../../lib/reach.ts";
import { membersView } from "../../lib/web/members.tsx";
import { orgMembersView } from "../../lib/web/org-members.tsx";

/** The Members tab (kind `members`, item `{ _id }`): a space's people and agents, or the org's people. */
const view = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode =>
  item._id === ORG ? orgMembersView(item, ctx) : membersView(item, ctx);

export default view;
