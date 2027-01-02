---
title: "Chats: their lists, archive and files"
description: "The chats a person sees, listed with thread.recent; archiving one for everyone who sees it, and restoring it; what brings it back; where archived chats are still found, by people and by agents; and files and voice messages, as people send them."
section: Guides
order: 11
---

# Chats: their lists, archive and files

A chat is a `thread` document of the chat feature, with the spaces that see it (`in`, a list).
People find chats in lists: the sidebar, a space's Chats tab, the command palette, the terminal's
`/threads`. Agents find them with `list_conversations`. Every one of those lists is one named query,
`thread.recent`.

When a chat's work is done, a person archives it. It's put away, for everyone who sees it, until
someone restores it or a new message brings it back.

## Listing chats

`thread.recent` answers the latest chats the asker reads, newest first by their last message: in one
space with `in`, else in every space they reach. Each comes with how many messages it has
(`messages`) and what its first and last ones say (`first`, `last`), as the asker may read them.

```ts
const chats = await runtime.query<Thread[]>("thread.recent", { in: space, limit: 50 }, {
  actor: ana,
});
```

In a View, the same query keeps the list live:

```tsx
const chats = ctx.db.collection("thread").query<Thread[]>("recent", { in: space }).value;
```

`Thread` is the chat feature's type, from `pairz/features/chat`. With `chatChannels`,
`channel: true` lists a space's channels alone, and `channel: false` every other thread.

It answers at most `limit` chats (20 unless asked). A chat's subthreads, which agents open beside
it, aren't listed: they show under the message that opened them. A chat's staff notes (a contact's
chat's, see `chat.notes`) are listed beside it.

## Who sees a chat

A chat's `in` is a list: one space (`["alpha"]`), several (`["alpha", "beta"]`), or all of them and
new ones (`["*"]`; `["*", "*guests"]` lets the org's guests read it too). `chat.open` takes one, or
the list, as `document.create`, `workflow.create`, `skill.create`, `agent.create` and
`routine.create` do. `seen.set` changes it, for whoever may write in every space on it; what all
spaces see, for who runs the org. `chat.move` shows it to another space instead. Whoever only reads
it has its page to read: no place to write, and nothing in its menu that changes it.

```ts
await runtime.call("chat.open", { in: "*", title: "general", channel: true }, { actor: owner });
await runtime.call("seen.set", { on: "thread", id: launch, in: ["alpha", "beta"] }, { actor: ana });
```

- **In lists.** With `in: space`, `thread.recent` answers what that space sees, what all see
  included; `named: true` leaves only what names it. `in: "*"` answers the org's.
- **Messages and files** say one place (`in`, a string): the space, `"*"`, or, when several spaces
  see the chat, the chat (`thread:<id>`). In code, `placeIn(thread)` gives it, and `spaceIn(thread)`
  the one space, if there's only one (`pairz/features/chat/contract`). A tool's `ctx.in` is a place
  too.
- **A long chat** may take a while to follow: its thread says how far it got (`showing`), and who's
  taken off loses it at once.
- **What can't:** a chat with someone outside the org stays in one space; a space's first channel
  stays in its space; a thread under a message goes with its chat.

## Archiving a chat

`chat.archive` with `archived: true` puts a chat away:

```ts
await runtime.call("chat.archive", { thread: order, archived: true }, { actor: ana });
// { thread: order, archived: true }
```

- **Who:** a person, in person (`inPerson`): not an agent working for one, a key, a routine or a
  contact. They must be able to write where the chat is, as for `chat.rename`: an editor of its
  space, its Personal space's owner. A viewer is refused (`forbidden`), and that's checked first:
  before `conflict`, and before finding there's nothing to change.
- **For everyone:** it's one field on the chat (`archived`, the time it was put away), so it's
  archived for everyone who sees it, as its title is. A chat in a Personal space is its owner's
  alone anyway.
- **Its notes and subthreads go with it.** Asked about a chat's staff notes or one of its
  subthreads, `chat.archive` archives the chat, and answers with the chat's id. Lists leave the
  notes out with their chat.
- **Nothing in it changes:** its messages, files, title, space and members stay as they are, and
  anyone who reads it can still open it by its link or id. A turn running in it goes on.
- **Nothing new is put away unseen.** A front end passes `latest`, the newest message it drew of the
  conversation, or `null` when it drew none. If anything in the conversation is newer (in the chat,
  its staff notes or any of its subthreads, at any level), archiving is refused (`conflict`) and
  nothing changes. A message as old as that one counts as seen, and so does whatever the archiver
  said themselves (a closing note in the staff notes, say). An agent's private steps don't count:

  ```ts
  // What the page drew: message.conversation's answer, oldest first.
  const latest = shown.findLast((m) => !m.private)?._id ?? null;
  await runtime.call("chat.archive", { thread: notes, archived: true, latest }, { actor: ana });
  ```

  Left out, nothing is checked: code that archives on its own account, not for what someone saw.

Archiving an archived chat, or restoring one that isn't, changes nothing. A space's starter channel
(with `chatChannels`, the one the space opens on) stays: archiving it is refused (`invalid`).

On the web, a chat's header menu, a row's menu on the Chats tab and the command palette's "Archive
this chat" archive it. Each passes what it drew: a page, its transcript (the chat's page, its notes'
too while their lane is open); a row, the message it shows (a chat's row, its notes row's when
that's newer and listed beside it). Refused, a toast says something new arrived, with a way to see
it: the staff notes, on a chat's page that has them, else the chat. In the terminal, `/archive` puts
the open conversation away, or one `/threads` listed (`/archive 2`), checking what the screen or the
list showed of it; one named by id is put away as it is.

## Restoring a chat

`archived: false` brings it back, listed with the others again:

```ts
await runtime.call("chat.archive", { thread: order, archived: false }, { actor: ana });
```

So does any new message in it, its staff notes or one of its subthreads, in the commit that writes
the message: a person's, a contact's (a customer writing on WhatsApp reopens their chat), an agent's
answer, question or message (one opening a subthread too), an answer handed back from another space,
`chat.say`, a routine's run. A message never lands in a chat nobody sees. An agent's private steps
(its tools' calls) don't bring a chat back.

What's archived after a message stays archived: the order the two commit in decides.

Two ways to add to a chat aren't new messages, by design:

- **Importing** (`chat.import`) writes a conversation's past: an archived chat imported into stays
  archived.
- **Forking** (`chat.fork`) makes a thread of its own: the archived chat stays put away. A fork
  isn't listed: like a subthread, it shows under the message it forked at.

On the web, an archived chat's page says so, with Restore, and so does its notes' page; so do its
row's menu and the palette. In the terminal, `/restore`.

## Listing archived chats

`thread.recent` leaves archived chats out, with their staff notes. Telling those notes apart reads
nothing more when their chat is on the same page, and one read when it isn't. `archived: true`
answers the archived chats instead:

```ts
const put = await runtime.query<Thread[]>("thread.recent", { in: space, archived: true }, {
  actor: ana,
});
```

On the web, a space's Chats tab ends with a folded "Archived": unfolded, or while the tab is
searched, it lists them (the `chats.archived` View), and nothing of them is read before. The command
palette finds archived chats while searching, said so ("Archived, in Launch"). In the terminal,
`/threads archived` lists them, and `/open` opens one by number or id.

## Agents and archived chats

An agent's `list_conversations` leaves archived chats out: it reads `thread.recent`. It still reads
one by its id (`read_conversation`), and a message it sends there (`send_message`'s `thread`) brings
the chat back.

## Files and voice messages

A message's files ride on it by name, type and size; each one's content is a `file` document of the
chat, kept once as a blob.

- **Attached first, sent with the message.** `chat.attach` uploads one file a call, of about 10 MB
  at most, as its sender's draft, which nobody else reads. `chat.send` then names the drafts
  (`files: [{ id }]`), and they join its conversation in its commit. The web composer uploads each
  file as it's chosen, so sending is instant. A sender holds 20 drafts at most (the oldest beyond
  go), and drafts no message sent within a day go too (`chat.prune`, every hour). A contact's upload
  is let in by the app's `contactSend` hooks first.
- **Read as whoever asks.** `file.about` says what a file is (its name, type and size), never its
  content; `GET /files/<id>` streams the content as whoever the request is, of any size, with ranges
  (`Range: bytes=…`, which Safari needs to seek audio). Images, audio, video and PDFs show where
  they're linked; anything else, or `?download=1`, is saved under its name.
- **Voice messages are transcribed before they're sent.** `chat.send` transcribes an audio file
  first (the chat's `transcriber` setting, by default the `transcribe` model alias), and agents read
  the transcript (`transcript`). If it fails, nothing is sent and the call fails with
  `transcription_failed`. While the org can't spend, the audio goes without its text and its file
  says why (`untranscribed`). `transcribe: false` sends the audio as it is. A voice message may say
  nothing else, and its file carries `voice` (its duration and loudness over time) for its player.

## Known limits

Kept simple on purpose:

- **What a page doesn't draw keeps it from archiving there.** The chat's page draws its own messages
  and its subthreads' one level down, and its notes only while their lane is open. A newer message
  further down, or in closed notes, refuses archiving from that page until something newer is drawn
  there, or it's archived from where that message shows (the notes, the subthread's page).
- **An archived chat's notes aren't listed with it.** Open the chat: its notes are beside it (in the
  terminal, `/open` it, then `/notes`).
- **A subthread opened as a page says its chat is archived only where threads fold (channels').** In
  chats, archiving from there archives the chat, and restoring it is on the chat's page.
- **Subthreads are known by their ids.** A thread is a subthread of the one it hangs from when its
  id is `<message>:sub`, as `send_message` makes them; one an app makes otherwise is a chat of its
  own, archived and listed as one.
- A notes or subthread page passes its own newest message: the chat's newer ones refuse it there.
- A message's time is stamped before its commit, so one committed late can slip past the check.
- Notes made in the milliseconds before an archive aren't checked.
- An omitted `latest` (scripts, `/archive <id>`) checks nothing.
