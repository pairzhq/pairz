/**
 * All of a space's channels, as a page of their own (kind `channels`, at
 * `/channels/<space>`, item `{ _id }`, the space): where "All channels" under
 * a space in the sidebar goes, where threads are channels (the `threads`
 * resource's `named`), since a space's page has no tab for them: its sidebar
 * lists them. The same list as a Chats tab's (`chats`), searching and adding
 * (`?add=1`: a space's header's "Add channel") included.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Page, Skeleton } from "../../../../hosts/web/mod.ts";
import { ALL } from "../../../spaces/contract.ts";
import { say } from "./words.ts";

type Space = { _id: string; name: string; kind: string };

export const channelsPageView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const space = item._id ?? "";
  const found = ctx.db.collection<Space>("space").findOne({ _id: space }).value;
  const name = space === ALL
    ? say("allSpaces")
    : found?.kind === "personal"
    ? say("personal")
    : found?.name;
  return (
    <Page
      title={say("allChats")}
      description={found === undefined ? <Skeleton width={120} height={16} /> : name}
      icon="hash"
      width="lg"
    >
      {ctx.show("chats", { _id: space }, {
        in: space,
        mode: "page",
        query: ctx.hints.query ?? {},
      })}
    </Page>
  );
};
