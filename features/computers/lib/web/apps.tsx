/**
 * A space's Apps (kind `computer.apps`, its Apps tab, item `{ _id }`, the
 * space): what its computers serve at addresses of their own, one row each,
 * the newest first: its name (its job's, else where it's published, else its
 * port), its preview's address, who may open it, who made it and when, and,
 * published, where (each address, and custom domains). From its row it's
 * opened, its link copied, who may open it changed, published under a name
 * (publish.tsx) or taken away, as on its computer's Jobs. With none yet, it
 * says how one comes. In a side panel, the same, compact.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { EmptyState, Skeleton } from "../../../../hosts/web/mod.ts";
import { namesIn } from "../../../spaces/contract.ts";
import type { Preview } from "../../collections/preview.ts";
import { PreviewRow } from "./serve.tsx";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

/** What an app is called: its job's name, else the name it's published under, else its port. */
export const appName = (p: Pick<Preview, "title" | "name" | "port">): string =>
  p.title ?? p.name ?? say("appPort", { port: String(p.port) });

export const appsView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const space = item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  const previews = ctx.db.collection("preview").query<Preview[]>("here", { in: space }).value;
  const compact = ctx.hints.mode === "panel";
  const style = <style href="computers-web" precedence="pairz">{STYLE}</style>;
  if (!previews) {
    return (
      <div className="apps" aria-busy="true">
        {style}
        {[0, 1].map((i) => <Skeleton key={i} height={compact ? 64 : 72} radius="lg" />)}
      </div>
    );
  }
  // Who made each, by name.
  const names = namesIn(ctx, [...new Set(previews.map((p) => `person:${p.by}`))]);
  return (
    <div className={`apps${compact ? " apps-compact" : ""}`}>
      {style}
      {previews.length
        ? (
          <>
            {compact ? null : <p className="apps-intro">{say("appsAbout")}</p>}
            <ul className="jobs-list" aria-label={say("apps")}>
              {previews.map((p) => (
                <PreviewRow
                  key={p._id}
                  preview={p}
                  {...(p.url ? { url: p.url } : {})}
                  title={appName(p)}
                  call={ctx.call}
                  me={ctx.viewer?.name}
                  names={names}
                />
              ))}
            </ul>
          </>
        )
        : (
          <EmptyState icon="globe" tone="primary" title={say("appsNone")}>
            {say("appsNoneAbout")}
          </EmptyState>
        )}
    </div>
  );
};
