/**
 * The web shell's View: the sidebar features fill, who's signed in, and what
 * the address opens, with the address's parameters (`hints.query`). Sidebar
 * sections hear where the person works (`in`) and the address (`path`), to
 * mark what's current; so do their `rail` Views, which the sidebar shows
 * folded to a rail (on a wide screen, as the person keeps it, or as the
 * `shell` resource starts it). A space's page (`/space/<id>`) is in that space. A
 * page whose kind the `panel` resource is `on` offers the side panel, for
 * the space the person works in. The command palette lists what front ends
 * offer there (the `palette` resource), for where the person is: the space,
 * the address, the page open (`{ kind, id }`) and its parameters. Where a
 * front end fills the `orgs` slot, its switcher (and on the rail, its `rail`)
 * is drawn with the same hints as the sidebar's, and its overlay with none. An address of a page
 * that's elsewhere now (the `moved` resource) goes there.
 */
import { type ReactNode, useEffect } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { EmptyState, go } from "../../../../hosts/web/mod.ts";
import { appName } from "../app.ts";
import { userMenuOf } from "../menu.ts";
import { movedTo } from "../moved.ts";
import { orgsSlotOf } from "../orgs.ts";
import { pageOf, sourcesOf } from "../palette.ts";
import { offered, type Panel } from "../panel.ts";
import type { ShellSettings } from "../sidebar.ts";
import { Frame } from "./frame.tsx";
import { say } from "./words.ts";

/**
 * A sidebar entry: the View that fills it, and a title over it (a plain link needs none); and
 * what it shows on the rail, the sidebar folded, if anything: a View of the toolkit's
 * `RailItem`s (an icon or an avatar each, named by its label), read only while the rail shows.
 */
export type Section = { title?: string; view: string; order?: number; rail?: string };

/** Goes on to where a page is now, in place of the address it had. */
function Gone({ to }: { to: string }): ReactNode {
  useEffect(() => go(to, { replace: true }), [to]);
  return null;
}

export const shellView = (
  where: { path: string; space?: string; query?: Record<string, string> },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const [kind, ...rest] = where.path.split("/").filter(Boolean).map(decodeURIComponent);
  const id = rest.join("/");
  // A space's page is in that space: what starts there starts in it.
  const space = kind === "space" && id ? id : where.space;
  const hints = space ? { in: space } : {};
  const sections = Object.entries((ctx.resources.sidebar ?? {}) as Record<string, Section | null>)
    .flatMap(([key, section]) => section ? [[key, section] as const] : [])
    .sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0));
  const asked = { ...hints, ...(where.query ? { query: where.query } : {}) };
  // An address names its page: a View of that name, the web's own (`web.thread`), or the default.
  const given = id ? { _id: id } : {};
  const moved = movedTo(ctx.resources.moved, where.path, ctx.viewer?.name, where.query);
  const open = moved
    ? <Gone key={moved} to={moved} />
    : kind
    ? ctx.show(kind, given, asked) ?? ctx.show(`web.${kind}`, given, asked) ??
      ctx.show("web.default", given, { ...asked, of: kind })
    : ctx.show("home", {}, asked);
  const panel = ctx.resources.panel as Panel | null | undefined;
  // Where the app serves many orgs, the front end that knows them fills the slot.
  const slot = orgsSlotOf(ctx.resources.orgs);
  const around = { ...hints, path: where.path };
  const viewer = ctx.viewer?.name ?? "";
  const label = ctx.viewer?.label;
  const email = ctx.viewer?.email;
  return (
    <Frame
      path={where.path + (where.space ?? "")}
      brand={appName}
      viewer={viewer}
      {...(label ? { label } : {})}
      {...(email ? { email } : {})}
      palette={{
        sources: sourcesOf(ctx.resources.palette),
        hints: {
          ...hints,
          path: where.path,
          page: pageOf(where.path),
          ...(where.query ? { query: where.query } : {}),
        },
      }}
      rails={sections.flatMap(([, section]) => section.rail ? [section.rail] : [])}
      hints={around}
      {...(ctx.resources.shell ? { settings: ctx.resources.shell as ShellSettings } : {})}
      menu={userMenuOf(ctx.resources.userMenu)}
      call={ctx.call}
      panel={offered(panel, kind ?? "home", space) ? { ...panel, space: space! } : undefined}
      {...(slot
        ? {
          orgs: {
            switcher: ctx.show(slot.switcher, {}, around),
            // On the rail, read only while it shows, as sections' rails are.
            ...(slot.rail ? { rail: slot.rail } : {}),
            // The same wherever the page is: what it shows outlives going elsewhere.
            ...(slot.overlay ? { overlay: ctx.show(slot.overlay, {}, {}) } : {}),
            ...(slot.use ? { use: slot.use } : {}),
          },
        }
        : {})}
      sidebar={sections.map(([key, section]) => (
        <section
          key={key}
          className={`pairz-section${section.title ? " pairz-section-titled" : ""}`}
          aria-labelledby={section.title ? `pairz-section-${key}` : undefined}
        >
          {section.title ? <h2 id={`pairz-section-${key}`}>{section.title}</h2> : null}
          {ctx.show(section.view, {}, around)}
        </section>
      ))}
    >
      {open ?? (
        <div className="pairz-shell-empty">
          <EmptyState icon="search" heading="h1" title={say("nothingHere")}>
            {say("nothingOpens")}
          </EmptyState>
        </div>
      )}
    </Frame>
  );
};
