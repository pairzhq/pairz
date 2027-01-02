/**
 * A chat's header: what it's about, the space it's in (a link to its page), or
 * who sees it, when more do (its details, which say more, details.tsx),
 * and who's in it (agents as they're named, with their emoji); what the
 * chat offers beside it (`tools`: its staff notes' button); its menu, to
 * rename it, choose who answers there by default (responder.tsx), list its
 * threads beside it (threads-lane.tsx), move it to another space (the command palette's space picker,
 * then who'll see it there), archive or restore it (given `archive`), or
 * start another chat there; a thread under a message (`hangs`) goes where
 * its chat goes, so it isn't moved alone, and isn't there to rename before
 * its first reply (`made`). On a phone, a way to start another (the
 * sidebar is tucked away there). Its end keeps clear of what
 * the shell puts at the page's top right (`--pairz-inset-end`: the side
 * panel's button).
 */
import type { ReactNode } from "react";
import {
  Avatar,
  Badge,
  Chip,
  formatNumber,
  Icon,
  IconButton,
  Menu,
  openPalette,
  Title,
} from "../../../../hosts/web/mod.ts";
import { archiveItem, type Archiving } from "./archive.tsx";
import { Details, detailsItem, showDetails } from "./details.tsx";
import { moveStep } from "./move.tsx";
import { renameItem } from "./rename.tsx";
import { responderItem } from "./responder.tsx";
import { type Threads, threadsItem } from "./threads-lane.tsx";
import { say } from "./words.ts";

/** Someone in a chat, as it shows: an agent by its name and emoji; a person, with their picture. */
export type Someone = { name: string; agent: boolean; icon?: string; picture?: string };

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export function Header(
  {
    title,
    thread,
    space,
    seen,
    people,
    fresh,
    call,
    tools,
    archive,
    named = false,
    channel = false,
    starter = false,
    hangs = false,
    made = true,
    responder,
    threads,
    reads = false,
  }: {
    title: string;
    thread: string;
    space?: { _id: string; name: string; kind: string };
    /** Who sees it, in a few words, when more than one space does: its details say more. */
    seen?: ReactNode;
    people: Someone[];
    /** Where a new chat starts; none where people don't start them from a chat (channels). */
    fresh?: string;
    /** Threads are named channels here: it shows as one, and renaming it makes it one. */
    named?: boolean;
    /** It's one of its space's channels: `#` before its name. */
    channel?: boolean;
    /** It's its space's starter: it stays, neither moved nor archived. */
    starter?: boolean;
    /** It's a thread under a message: it goes with its chat, not moved alone. */
    hangs?: boolean;
    /** It's there to rename: a thread under a message is from its first reply on. */
    made?: boolean;
    /** Who answers there by default, by name (none: no agent): its menu changes it. */
    responder?: string[];
    /** Its threads, listed beside it from its menu. Without it, they aren't. */
    threads?: Threads;
    /** They read here and don't write: its menu keeps what reading takes, and changes nothing. */
    reads?: boolean;
    call: Call;
    /** Before its menu: what the chat offers beside it (its staff notes' button). */
    tools?: ReactNode;
    /**
     * Whether it's archived, and its latest message as shown: its menu then
     * archives it, or restores it (`chat.archive`). Without it, it doesn't.
     */
    archive?: Omit<Archiving, "thread">;
  },
): ReactNode {
  const shown = people.slice(0, 4);
  const personal = space?.kind === "personal";
  const items = [
    ...(made && !reads ? [renameItem({ thread, title, call, channel: named && !hangs })] : []),
    ...(responder && !reads ? [responderItem(thread, responder)] : []),
    ...(threads ? [threadsItem(threads)] : []),
    ...(starter || hangs || reads ? [] : [
      {
        label: say("moveToSpace"),
        icon: "move" as const,
        onSelect: () =>
          openPalette(moveStep({ thread, title, from: space?._id, call, open: true })),
      },
    ]),
    ...(made ? [detailsItem(thread)] : []),
    ...(archive && !starter && !reads ? [archiveItem({ ...archive, thread, call })] : []),
    ...(fresh ? [{ label: say("newChat"), icon: "compose" as const, href: fresh }] : []),
  ];
  return (
    <header className="chat-head">
      <Title text={title} />
      <div className="chat-head-text">
        <h1 title={title}>
          {named && channel ? <Icon name="hash" size={18} className="chat-head-hash" /> : null}
          {title}
        </h1>
        {space
          ? (
            <Chip
              size="sm"
              icon={personal ? "person" : undefined}
              className="chat-space"
              href={`/space/${encodeURIComponent(space._id)}`}
              title={say("openSpace", { space: personal ? say("personal") : space.name })}
            >
              {personal ? null : <Avatar name={space.name} kind="space" size={14} />}
              {personal ? say("personal") : space.name}
            </Chip>
          )
          : seen
          ? (
            <button
              type="button"
              className="chat-seen"
              title={say("openDetails")}
              onClick={() => showDetails(thread)}
            >
              {seen}
            </button>
          )
          : null}
      </div>
      {people.length
        ? (
          <div
            className="chat-people"
            role="img"
            aria-label={say("inThisChat", { names: people.map((p) => p.name).join(", ") })}
          >
            {shown.map((p) => (
              <Avatar
                key={p.name}
                name={p.name}
                kind={p.agent ? "agent" : "person"}
                icon={p.icon}
                picture={p.picture}
                size={26}
                title={p.name}
              />
            ))}
            {people.length > shown.length
              ? (
                <Badge className="chat-people-more">
                  +{formatNumber(people.length - shown.length)}
                </Badge>
              )
              : null}
          </div>
        )
        : null}
      {tools}
      {fresh
        ? (
          <IconButton
            icon="compose"
            label={say("newChat")}
            href={fresh}
            className="chat-head-new"
          />
        )
        : null}
      {items.length ? <Menu label={say("chatMore")} align="end" items={items} /> : null}
      {made ? <Details thread={thread} title={title} /> : null}
    </header>
  );
}
