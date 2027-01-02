/**
 * One memory: the statement (★ when it's core), who wrote it (an agent as
 * it's named), when (and what it said before an update), who else
 * sees it, a link to the chat it came from, and its menu: moving it to
 * another space (the command palette's space picker).
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Badge,
  Button,
  Card,
  Menu,
  openPalette,
  Time,
  Tooltip,
} from "../../../../hosts/web/mod.ts";
import type { Memory } from "../../collections/memory.ts";
import { moveStep } from "./move.ts";
import { say } from "./words.ts";
import { nameOf, only, withNames } from "../../../spaces/contract.ts";
import { SeenTag } from "../../../spaces/contract.web.ts";

export function MemoryCard(
  { memory: m, by, here, ctx, names = {} }: {
    memory: Memory;
    /** Who wrote it, as they're named (an agent, a person). */
    by?: string;
    /** The page it's listed on, a space's or the org's (`*`): who else sees it, it says. */
    here?: string;
    ctx: ViewContext<ReactNode>;
    /** People by name, for one that names someone by id (written before names were known). */
    names?: Record<string, string>;
  },
): ReactNode {
  const at = m.in && only(m.in);
  const from = m.source?.thread ?? (m.about.startsWith("thread:") ? m.about.slice(7) : undefined);
  return (
    <Card as="li" className={`mem-card${m.core ? " mem-core" : ""}`}>
      <span className="mem-menu">
        <Menu
          label={say("moreMenu")}
          align="end"
          size="sm"
          items={[{
            label: say("moveToSpace"),
            icon: "move",
            onSelect: () => openPalette(moveStep(m, ctx.call)),
          }]}
        />
      </span>
      <p className="mem-text">
        {m.core
          ? (
            <span className="mem-star" title={say("coreHint")}>
              ★<span className="pairz-sr">{say("coreSr")}</span>
            </span>
          )
          : null}
        {withNames(m.text, names)}
      </p>
      <footer>
        <span>
          {m.by === "memory"
            ? say("notedFromChat")
            : say("by", { name: by ?? nameOf(m.by, names) })}
        </span>
        <span aria-hidden="true">·</span>
        <Time at={m.updated ?? m.at} />
        {m.updated
          ? m.was
            ? (
              <Tooltip text={say("was", { text: withNames(m.was, names) })}>
                <Badge tabIndex={0}>{say("updated")}</Badge>
              </Tooltip>
            )
            : <Badge>{say("updated")}</Badge>
          : null}
        {m.in ? <SeenTag ctx={ctx} value={m.in} {...(here ? { here } : {})} /> : null}
        {from
          ? (
            <Button
              variant="link"
              size="sm"
              icon="chat"
              className="mem-source"
              href={`/thread/${encodeURIComponent(from)}${
                at ? `?in=${encodeURIComponent(at)}` : ""
              }`}
            >
              {say("chat")}
            </Button>
          )
          : null}
      </footer>
    </Card>
  );
}
