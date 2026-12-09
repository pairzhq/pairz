/**
 * Your computers: each of the person's computers, its state (a cloud
 * computer's as its kind says it; else online, or when it was last seen),
 * which plans it runs, or that it's shared with others' agents (so none),
 * its month (the `computer.cost` View) and its Terminal a click away.
 *
 * - `computers`: their page, at `/computers` (back to Your AI, when the
 *   app has it).
 * - `computer.yours`: the same list as a section, with its heading, for an
 *   app's own page of computers.
 * - `computer.yours.link`: a row that goes to their page, "Your computers",
 *   on Your AI (accounts' `accountSections`), under the plans.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../../runtime/mod.ts";
import type { IconName } from "../../../../../hosts/web/mod.ts";
import {
  Button,
  Icon,
  LazyView,
  ListGroup,
  Page,
  sayText,
  Skeleton,
  Time,
  Title,
} from "../../../../../hosts/web/mod.ts";
import { ComputerMark } from "./mark.tsx";
import { type PlansData, plansData } from "./plans-data.ts";
import { isShared, listed, seenOf } from "./plan-states.ts";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

/** Where Your computers' page is. */
const COMPUTERS = "/computers";

/** Their page (`computers`, at `/computers`). */
export const computersView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const data = plansData(ctx);
  const title = say("yoursTitle");
  // Back to Your AI, where the accounts' front end has it in the person's menu.
  const ai =
    (ctx.resources.userMenu as Record<string, { label?: string; href?: string }> | undefined)
      ?.accounts;
  return (
    <Page
      title={title}
      description={say("yoursAbout")}
      icon="computer"
      density={ctx.hints.mode === "panel" ? "panel" : "full"}
      {...(ai?.href && ai.label ? { back: { href: ai.href, label: sayText(ai.label) } } : {})}
    >
      <Title text={title} />
      <style href="computers-web" precedence="pairz">{STYLE}</style>
      {data ? <Yours {...data} /> : <Skeleton height={60} radius="xl" />}
    </Page>
  );
};

/** Their computers, as a section of a page of the app's own (`computer.yours`). */
export const yoursView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const data = plansData(ctx);
  return (
    <>
      <style href="computers-web" precedence="pairz">{STYLE}</style>
      {data ? <Yours {...data} titled /> : <Skeleton height={60} radius="xl" />}
    </>
  );
};

/** The row that goes to their page, on Your AI (`computer.yours.link`). */
export const yoursLinkView = (): ReactNode => (
  <>
    <style href="computers-web" precedence="pairz">{STYLE}</style>
    <ListGroup
      className="yours-link"
      items={[{
        href: COMPUTERS,
        label: say("yoursTitle"),
        icon: "computer",
        end: <Icon name="chevron" size={16} />,
      }]}
    />
  </>
);

function Yours({ machines, plans, titled }: PlansData & { titled?: boolean }): ReactNode {
  return (
    <section
      className={titled ? "plans yours" : "yours"}
      {...(titled ? { "aria-labelledby": "yours-title" } : { "aria-label": say("yoursTitle") })}
    >
      {titled
        ? (
          <header className="plans-head">
            <div className="plans-titles">
              <h2 id="yours-title">{say("yoursTitle")}</h2>
              <p>{say("yoursAbout")}</p>
            </div>
          </header>
        )
        : null}
      {machines.length
        ? (
          <ul className="yours-list">
            {machines.map((m) => {
              // The plans it runs, by the names Your plans give them.
              const runs = plans.filter((p) =>
                p.ways.some((w) => w.engine && seenOf(m.computer, w.engine)?.signedIn)
              ).map((p) => sayText(p.plan));
              return (
                <li key={m.computer._id} className="yours-computer">
                  <ComputerMark
                    online={m.computer.online}
                    {...(m.kind?.icon ? { icon: m.kind.icon as IconName } : {})}
                  />
                  <div className="yours-text">
                    <span className="yours-name">{m.name}</span>
                    <span className="yours-state">
                      {m.kind
                        ? (
                          <LazyView
                            kind={m.kind.view}
                            item={{ _id: m.computer._id }}
                            hints={{ mode: "badge" }}
                            fallback={null}
                          />
                        )
                        : m.computer.online
                        ? say("online")
                        : (
                          <>
                            {say("offline")}
                            {m.computer.seen
                              ? (
                                <>
                                  {" · "}
                                  {say.nodes("seenAt", { time: <Time at={m.computer.seen} /> })}
                                </>
                              )
                              : null}
                          </>
                        )}
                      <span>
                        {" · "}
                        {isShared(m)
                          ? say("failShared", { computer: m.name })
                          : runs.length
                          ? say("yoursServes", { plans: listed(runs) })
                          : say("yoursServesNone")}
                      </span>
                    </span>
                    {m.kind
                      ? (
                        <LazyView
                          kind="computer.cost"
                          item={{ computer: m.computer._id }}
                          hints={{ mode: "month" }}
                          fallback={null}
                        />
                      )
                      : null}
                  </div>
                  <Button
                    size="sm"
                    icon="terminal"
                    href={`/computer/${encodeURIComponent(m.computer._id)}`}
                  >
                    {say("terminal")}
                  </Button>
                </li>
              );
            })}
          </ul>
        )
        : <p className="plan-quiet">{say("yoursNone")}</p>}
    </section>
  );
}
