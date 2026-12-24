/** The welcome's step about what the org started with (kind `plugins.welcome`; hint `in`: where the person is). */
import type { ReactNode } from "react";
import type { ViewContext } from "pairz";
import { Skeleton } from "pairz/web";
import type { Started } from "../../contract.ts";
import { StartedWith } from "../../lib/web/welcome.tsx";
import STYLE from "../../lib/web/style.css.ts";

const welcomeView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const space = typeof ctx.hints.in === "string" ? ctx.hints.in : undefined;
  const started = ctx.db.collection("pluginStart")
    .query<Started>("mine", space ? { in: space } : {}).value;
  return (
    <>
      <style href="plugins-web" precedence="pairz">{STYLE}</style>
      {started
        ? (
          <StartedWith
            started={started}
            call={ctx.call}
            {...(space ? { space } : {})}
          />
        )
        : <Skeleton height={180} radius="lg" />}
    </>
  );
};

export default welcomeView;
