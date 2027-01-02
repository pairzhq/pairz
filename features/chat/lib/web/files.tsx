/**
 * A space's Files (kind `chat.files`, its Files tab, item `{ _id }`, the
 * space), or the org's (`*`): every file sent in its conversations, by people or agents, newest
 * first. Each says who sent it, where and when, opens the message it came
 * with (`#m-<id>`, the conversation going to it), and downloads. Searched by
 * name, narrowed to who sent it and to a conversation. Only what was sent:
 * not drafts, not what a tool fetched in an agent's steps, nor a computer's
 * own files. Read as the reader reaches it: a conversation they can't read
 * lists nothing of its own. In a side panel, the same, compact.
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  EmptyState,
  IconButton,
  type IconName,
  Input,
  ListGroup,
  Select,
  Skeleton,
  Time,
  Toolbar,
} from "../../../../hosts/web/mod.ts";
import { nameOf, namesIn } from "../../../spaces/contract.ts";
import type { Message } from "../../collections/message.ts";
import type { Thread } from "../../collections/thread.ts";
import type { Team } from "../agents.ts";
import { SeenTag } from "../../../spaces/contract.web.ts";
import { seenOf } from "../chat-of.ts";
import { threadPath } from "./here.ts";
import { size } from "./attach.ts";
import { threadTitle } from "./listed.ts";
import STYLE from "./style.css.ts";
import { messageAnchor } from "./transcript.tsx";
import { say } from "./words.ts";

/** How many of the newest messages with files it lists, at most. */
export const LISTED = 500;

/** A file as Files lists it: what it is, and the message that sent it. */
export type Sent = {
  id: string;
  name: string;
  type: string;
  size: number;
  message: string;
  thread: string;
  from: string;
  at: string;
};

type Sending = Pick<Message, "_id" | "thread" | "from" | "at" | "files" | "in">;

/** The files the messages sent, newest first, one row each. */
export const sentIn = (messages: Sending[]): Sent[] =>
  [...messages].sort((a, b) => b.at.localeCompare(a.at)).flatMap((m) =>
    (m.files ?? []).map((f) => ({
      id: f.id,
      name: f.name,
      type: f.type,
      size: f.size,
      message: m._id,
      thread: m.thread,
      from: m.from,
      at: m.at,
    }))
  );

/** Its icon, by what it is. */
export const iconOf = (type: string): IconName =>
  type.startsWith("image/") ? "image" : type.startsWith("audio/") ? "waveform" : "file";

/** Every word searched for is in its name (any case, any accents). */
export const named = (name: string, search: string): boolean => {
  const fold = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
  const said = fold(name);
  return fold(search).split(/\s+/).filter(Boolean).every((word) => said.includes(word));
};

/** Where a file was sent: its message, in its conversation. */
export const sentPath = (f: Pick<Sent, "thread" | "message">, space: string): string =>
  `${threadPath(f.thread, space)}#${encodeURIComponent(messageAnchor(f.message))}`;

export const filesView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  // On the org's page, the space it's shown by, when one's chosen.
  const space = typeof ctx.hints.space === "string"
    ? ctx.hints.space
    : item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  const compact = ctx.hints.mode === "panel";
  const style = <style href="chat-web" precedence="pairz">{STYLE}</style>;
  // Sent messages only: an agent's steps (what its tools fetched) are its own.
  const messages = ctx.db.collection("message").query<Sending[]>("files", {
    in: space,
    limit: LISTED,
  }).value;
  const chats = [...new Set((messages ?? []).map((m) => m.thread))].sort();
  const threads = ctx.db.collection<Thread>("thread").find(
    { _id: { $in: chats } },
    { projection: { title: 1, about: 1, held: 1, channel: 1, in: 1 } },
  ).value;
  const team = ctx.db.collection("thread").query<Team>("agents", { in: space }).value;
  if (!messages || !threads || !team) {
    return (
      <div className="chat-files" aria-busy="true">
        {style}
        {[0, 1, 2].map((i) => <Skeleton key={i} height={compact ? 52 : 60} radius="lg" />)}
      </div>
    );
  }
  const files = sentIn(messages);
  const people = namesIn(
    ctx,
    [...new Set(files.map((f) => f.from))].filter((id) => !team.agents[id]),
  );
  const me = ctx.viewer?.name;
  const senders = Object.fromEntries(
    [...new Set(files.map((f) => f.from))].map((id) => [
      id,
      id === me ? say("youLabel") : team.agents[id]?.name ?? nameOf(id, people),
    ]),
  );
  const where = Object.fromEntries(threads.map((t) => {
    const title = threadTitle(t) ?? say("newChat");
    return [t._id, t.channel ? `#${title}` : title];
  }));
  return (
    <>
      {style}
      <Files
        space={space}
        files={files.filter((f) => where[f.thread] !== undefined)}
        senders={senders}
        where={where}
        seen={Object.fromEntries(threads.map((t) => {
          const list = seenOf(ctx, t);
          return [t._id, list ? <SeenTag key={t._id} value={list} here={space} /> : null];
        }))}
        compact={compact}
      />
    </>
  );
};

function Files(
  { space, files, senders, where, seen, compact }: {
    space: string;
    files: Sent[];
    senders: Record<string, string>;
    where: Record<string, string>;
    /** Who else sees each conversation, when it's not this space alone. */
    seen: Record<string, ReactNode>;
    compact: boolean;
  },
): ReactNode {
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [thread, setThread] = useState("");
  if (!files.length) {
    return (
      <div className={`chat-files${compact ? " chat-files-compact" : ""}`}>
        <EmptyState icon="attach" tone="primary" title={say("filesNone")}>
          {say("filesNoneAbout")}
        </EmptyState>
      </div>
    );
  }
  const byName = (a: [string, string], b: [string, string]) => a[1].localeCompare(b[1]);
  const who = Object.entries(senders).sort(byName);
  const conversations = [...new Set(files.map((f) => f.thread))]
    .map((id) => [id, where[id]] as [string, string]).sort(byName);
  const shown = files.filter((f) =>
    (!from || f.from === from) && (!thread || f.thread === thread) && named(f.name, search)
  );
  return (
    <div className={`chat-files${compact ? " chat-files-compact" : ""}`}>
      {compact ? null : <p className="chat-files-intro">{say("filesAbout")}</p>}
      <Toolbar
        label={say("filesFilters")}
        className="chat-files-filters"
        grow={
          <Input
            type="search"
            size="sm"
            aria-label={say("filesSearch")}
            placeholder={say("filesSearch")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        }
        end={
          <>
            <Select
              size="sm"
              aria-label={say("filesSentBy")}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            >
              <option value="">{say("filesAnyone")}</option>
              {who.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </Select>
            <Select
              size="sm"
              aria-label={say("filesIn")}
              value={thread}
              onChange={(event) => setThread(event.target.value)}
            >
              <option value="">{say("filesEverywhere")}</option>
              {conversations.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
            </Select>
          </>
        }
      />
      {shown.length
        ? (
          <ListGroup
            label={say("files")}
            className="chat-files-list"
            items={shown.map((f) => ({
              key: `${f.message}/${f.id}`,
              icon: iconOf(f.type),
              label: f.name,
              href: sentPath(f, space),
              description: (
                <span className="chat-files-about">
                  {say("filesSent", { who: senders[f.from], where: where[f.thread] })}
                  {" · "}
                  <Time at={f.at} />
                  {" · "}
                  {size(f.size)}
                  {seen[f.thread]}
                </span>
              ),
              end: (
                <IconButton
                  icon="download"
                  size="sm"
                  variant="ghost"
                  label={say("download", { name: f.name })}
                  href={`/files/${encodeURIComponent(f.id)}?download=1`}
                />
              ),
            }))}
          />
        )
        : <p className="chat-files-none" role="status">{say("filesNoMatch")}</p>}
    </div>
  );
}
