---
title: "chat-channels"
description: "Channels, ready made: a feature for the page that shows a space's threads as channels (Slack-like) instead of chats (ChatGPT-like)."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# chat-channels

Channels, ready made: a feature for the page that shows a space's threads as channels (Slack-like)
instead of chats (ChatGPT-like).

```ts
import { chatChannels } from "pairz/features/chat-channels";
```

## How it works

A space's few named, long-lived threads, listed by name under it; each added by name, from the list
("Add channel") or the space's header, nowhere else; every space starts with "general", which stays;
opening a space goes back to the channel last open there. Routine runs, side work agents started and
chats from before are listed apart, under "Other conversations"; renaming one makes it a channel.
Same threads either way (chat's lib/threads.ts): only how they're presented changes.

```ts
// the page
import { chatChannels } from "pairz/features/chat-channels";
import { chatChannelsPtBr } from "pairz/features/chat-channels-pt-br";
import { chatWeb } from "pairz/features/chat/web";
await web({ root, features: [webShell, chatWeb, spacesWeb, chatChannels] });
// in Portuguese, after ptBR: [ptBR, webShell, chatWeb, spacesWeb, chatChannels, chatChannelsPtBr]
// the server, so agents start new threads only when asked, and every shared space starts
// with "general", made with it
chat: { channels: true, starter: "general" }
```

Its words are chat's and spaces' (`chat.*`, `spaces.*`), said of channels: an app changes any of
them after it, as every word.

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `spaceSidebar` (`chats`), `tabs` (`chats`), `threads` (`create`,
  `landing`, `named`, `replies`, `starter`), `words` (`chat.addNamed`, `chat.addNamedNote`,
  `chat.addNamedNotePersonal`, `chat.addNamedPlaceholder`, `chat.addNamedTitle`,
  `chat.addNamedTitleAll`, `chat.addNamedTo`, `chat.allChats`, `chat.archiveThisChat`,
  `chat.archivedNone`, `chat.archivedTitle`, `chat.chatMore`, `chat.chats`, `chat.inThisChat`,
  `chat.keptNamed`, `chat.landing`, `chat.latestChats`, `chat.missingTitle`, `chat.moreChats`,
  `chat.moveThisChat`, `chat.namedList`, `chat.newChat`, `chat.noChatsBody`, `chat.noChatsMatch`,
  `chat.noChatsTitle`, `chat.noChatsYet`, `chat.openNamed`, `chat.otherThreads`,
  `chat.otherThreadsNote`, `chat.renamePlaceholder`, `chat.renameThisChat`,
  `chat.responderThisChat`, `chat.restoreThisChat`, `chat.searchChats`, `chat.searchChatsLabel`,
  `chat.seenAsAbove`, `chat.thisChat`, `chat.thisChatGroup`, `spaces.addNamed`,
  `spaces.answersAbout`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

It builds on no other feature.

It ships with `pairz@1.0.0-rc.134`.

## Listing

It keeps every listing rule.
