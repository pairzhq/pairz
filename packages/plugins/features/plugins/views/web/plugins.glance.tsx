/** The plugins all spaces have, the latest first, at a glance (kind `plugins.glance`); nothing with none. */
import type { ReactNode } from "react";
import type { ViewContext } from "pairz";
import { Time } from "pairz/web";
import { ALL, ORG, placePath } from "pairz/features/spaces/contract";
import { Glance } from "pairz/features/spaces/web";
import type { Install } from "../../contract.ts";
import { say } from "../../lib/web/words.ts";

/** How many are named. */
const NAMED = 5;

const glanceView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const installed = ctx.db.collection<Install>("pluginInstall")
    .find({ in: ALL, state: "installed" }, { sort: { at: -1 } }).value ?? [];
  const page = placePath(ORG, "plugins");
  return installed.length
    ? (
      <Glance
        title={say("tab")}
        icon="gift"
        count={installed.length}
        href={page}
        items={installed.slice(0, NAMED).map((one) => ({
          key: one._id,
          label: one.title,
          detail: <Time at={one.at} />,
          href: `${page}&item=${encodeURIComponent(one.plugin)}`,
        }))}
      />
    )
    : null;
};

export default glanceView;
