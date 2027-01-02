## 1.0.0-rc.137 — 2027-01-02

### Changed

- **The org always has its row, its tabs and "Seen by",** with one shared space too, or none. rc.136
  hid them until there were two, so there was no way to the org's page from the sidebar, and nothing
  that said what all spaces would see of what one has. What all spaces see is under the org, no
  longer under the one space. A new thing made on the org's page asks who sees it, starting at all
  spaces. Guests still have no row for the org, and one in a single space isn't told of others.

### Upgrading

- **`PageTab.several` is gone,** with the Action `space.several` and `SeenBy`'s `always`: take them
  out of your own tabs and pages. `space.seeing` answers `lone` in place of `several`.
- Nothing stored changes: going back to rc.136 needs nothing put back.

## 1.0.0-rc.136 — 2027-01-02

### Changed

- **Everything belongs to the org, and says which spaces see it.** A document, a channel, a
  workflow, a card, a routine, a skill, an integration, an agent, a plugin, a variable and a memory
  each keep one list, `in`: one space, several, or all of them and new ones (`"*"`), less those left
  out (`["*", "-", "-hr"]`), and guests too when marked (`["*", "*guests"]`). One rule reads it
  (`list: true` in `shared`), and one control, "Seen by", changes it (`SeenBy`, the Action
  `seen.set`):
  - **Who reads:** whoever is in a space that sees it, and everyone in the org for what all spaces
    see. Guests read what names their space, and what's marked for them.
  - **Who works on it:** whoever may write in one of those spaces. For all spaces, everyone in the
    org but guests.
  - **Who makes, deletes, manages or shows it to others:** whoever may in every space on its list.
    For all spaces, the org's owners and admins. A space's managers may also take their own space
    off something others see.
  - **An agent at work reads what everyone where it works sees,** and its person's own Personal
    space. In a channel of Alpha and Beta, only what both see. Where guests read, it doesn't bring
    up what all spaces see unless that's marked for guests. It asks its person before it shows
    anything to more people, saying how many.
  - **What's part of something follows it.** A chat's messages and a document's versions say where
    they are (`placeOf`), and nothing on them changes while one space sees the whole.
- **Boards are workflows, and the board is how you look at their cards.** The names are below.
- **A workflow may be seen by several spaces, each with its own cards.** The org's page shows all
  that its reader may see, each card with its spaces. A card may name several spaces, or all. Spaces
  on `watch` see every card.
- **A workflow is set up in one place, Setup:** its columns with their stages and what each starts,
  its fields, who sees it and who sees every card. The dialogs for Fields, Stage (rc.126) and "When
  a card enters" are gone. "Run now" lists the latest 20 cards and finds the rest by title.
- **The org opens like a space, at `/org`:** an Overview, the same tabs over all its spaces, and
  Settings (About, Models, Billing, Usage, Partner). A tab can be shown as one space sees it. The
  separate org page is gone, and every address still opens its tab. An app of one org has the page
  too. Guests don't.
- **A channel may be seen by several spaces or by all.** Its header says who reads what's written
  there. Opening it to more first says how many people and guests would read how many messages and
  files. A long chat moves in the background, in pages.
- **An agent says where it works, in its list.** It was a member of each space, copied into every
  new one. The app's default agents work everywhere until someone says otherwise. The org has a
  default responder too, for channels several spaces see and spaces that chose nobody.
- **A plugin is installed once, for the spaces on its list,** with one workflow and routines that
  run in each. A space no longer turns on what the whole org has (rc.120).
- **A routine runs once in each space on its list,** two seconds apart. Something that happens
  starts it once.
- **Variables say which spaces have them.** A name is there once in each space. Those of all spaces
  never go to guests or Personal spaces.
- **Members is one screen,** for the org and its spaces, people and agents, and a tab of its own.
- **Your computers and your connected apps are tabs of your Personal space.** `/computers` and
  `/connected-tools` open them.

### Added

- **What's made on the org's page says who sees it as it's made:** `chat.open` and the Actions that
  create documents, workflows, skills, agents, routines and variables take one space or a list. An
  org with one shared space, or none, shows none of this: no org row, no "Seen by", and only the
  tabs that say something.
- **Who waits while an org opens reads why.** After two seconds, a page says it's opening, and
  refreshes itself (`openingPage`, `waitingPage`, `Runtimes.opening`; pass `upgrading` on to
  `createRuntime`).
- **Cards point to cards:** a field of type `card`, one or several. The other card says "Linked
  from". Who can't see a card reads "A card you can't see", and never its title.
- **`reshapes` on a feature:** how what an older release stored becomes what this one reads, a page
  at a time, as an org opens and before anything runs, with a way back (`unshape`).
- **An index may hold a list,** with an entry for each of its values, in every store: what names one
  of some spaces is found as fast among 100,000 documents as among 1,000. `"in.1"` is a path, and
  `$elemMatch` takes several conditions on one element, `$regex` among them.
- **Agents have `list_agents` and `change_agent`,** and `update_workflow` does what Setup does, each
  for its person and on their yes where a person would be asked.
- `tabs`, `overview` with `Glance`, `placePath`, `useOrg`, `SeenBy`, `SeenTag`, `SeenPick`,
  `seen.set`, `seen.count`, `member.who`, `member.counts`, the shell's `moved`, `goBack`,
  `undoUpgrade`, `PriceRule.spaceIn`, and for lists and places, in spaces' contract, `seenIn`,
  `isIn`, `spaceAt`, `allSee`, `outOf`, `inBoth` and `inEither`. In the toolkit, `useAct`,
  `confirmStep`, `addedOf` and `ConfirmDialog`'s `icon`.

### Fixed

- **Someone in a space with no role in the org no longer reads who's in the org.**
- **A contact a document is shared with reads it as it is, not what it said before.**
- **What someone is asked to approve never names a space they can't see,** and `request_access` no
  longer turns a space's id into its name.
- **Two arrivals at once no longer fail** as someone joins or makes an org.
- **Closing a dialog gives the focus back to what opened it.**
- **`where.query` and `hints.query` hold all of an address's parameters, `in` among them,** so a
  page knows what its address says from where someone last worked.

### Upgrading

- **Stored data moves by itself, once, as each org opens.** Nobody uses an org while it does: about
  a second for a small one, 5 to 15 for 20,000 cards. People see a page that says so, and opens by
  itself. Pass the `upgrading` that `runtimes` (or `serve`) gives your `open` on to `createRuntime`,
  and the page says why. Let the old release finish what it's doing before you switch: an event it
  recorded and hadn't delivered keeps its old names.
- **Going back to rc.135 or rc.134** is one call for each org, with the app stopped, before the
  older release starts: `goBack(store, features)` (`pairz/features/spaces`), from this release's
  code. Start rc.134 without it and every org looks empty: nothing is lost, so stop it, go back, and
  start it again.
  - Nobody sees a thing there who didn't here. What several spaces see goes to the first on its
    list. What all see but some goes to one space that saw it, or to the Personal space of the org's
    owner. `goBack` answers each one (`narrowed`), to put where you want it.
  - What all spaces see stays everyone's in the org, and a conversation, a document or a workflow of
    theirs is on no space's page there.
  - It doesn't keep fields that point to cards, spaces that watch a workflow, or a routine's `last`.
    A plugin's parts that say `workflow` count as changed by someone there.
- **A space's id can't hold `:`** (Personal spaces' do), nor be `*` or start with `-`: look for your
  own that do before you upgrade.
- **Signing in alone shows nothing of what all spaces see:** it takes a role in the org, or a space
  in it. Someone with neither had the org's skills and integrations in their Personal space.
- **`in` is a list** on `document`, `thread`, `workflow` (was `board`), `card`, `routine`, `skill`,
  `agent`, `memory`, `mcpServer`, `envVar` (was `space`) and `pluginInstall` (was `space`). Read it
  with `spaceIn`, `placeIn`, `sees` or `seenIn`. `ctx.in` may be `"*"`, `"*guests"` or
  `thread:<id>`.
- **Boards' names:** the features `boards`, `boardsWeb` are `workflows`, `workflowsWeb`. The
  collection `board` is `workflow`, and so is a card's field. The Actions, events and scopes
  `board.*`, `board:*` are `workflow.*`, `workflow:*`. The tools `list_boards`, `read_board`,
  `create_board`, `update_board` are `list_workflows`, `read_workflow`, `create_workflow`,
  `update_workflow`; card tools keep their names, and their `board` is `workflow`. `boardUses`,
  `boardColumnItems`, `boardsText` are `workflowUses`, `workflowColumnItems`, `workflowsText`. The
  Views `board`, `board.*`, `boards.*` are `workflow`, `workflow.*`, `workflows.*`. The types and
  helpers `Board…`, `boardPath`, `boardsTab` are `Workflow…`, `workflowPath`, `workflowsTab`, and
  the words `boards.*` are `workflows.*`. `/board/<id>` leads to `/workflow/<id>`. Saved agents,
  routines, prices, keys and installed plugins are changed for you; words people wrote aren't.
- **A plugin made before says `boards`,** and is refused with what to write: `workflows`,
  `{{workflow.x}}`, `doc.workflow`. Those installed go on working.
- **`spaceTabs` and `orgSettings` are `tabs`** (`PageTab`). Give what was a space's tab
  `for: "space"`, and an org's section `for: "org", under: "settings"`, unless it serves both. On
  the org's page a View's item is `{ _id: "*" }`.
- **Agents are no longer members:** `member.set` with an agent, their viewer role, `orgTeams`,
  `agent.restore`, `agent.brought`, `joinEverywhere`, `leaveEverywhere`, `joinSpace`, `seatsOf` and
  `broughtTo` are gone. Call `seen.set { on: "agent", id, in }`. An agent that only read a space is
  taken off it.
- **`memory.move` is gone** (`seen.set`), `chat.move` answers `{ to }`, and a routine's `last` isn't
  stored.
- **The Views** `computers`, `computer.yours`, `connected-tools`, `space.members`, `org.members`,
  `plugins.space`, `plugins.org`, `mcp.space` and `mcp.org` are gone: `members`, `plugins.place`,
  `mcp.place`, and a Personal space's tabs. Signing in to an app returns with
  `?mcp=connected|failed`.
- Each conversation's first prompt is read whole by the provider once, as tools' names changed.

## 1.0.0-rc.135 — 2027-01-02

### Fixed

- **Where an app serves many orgs, people keep their orgs for as long as they use it.** A sign-in
  lasted 30 days from its start, and so did the session in each org from when they first went in. An
  org entered later outlived the sign-in: the org went on working, but the page could no longer ask
  which orgs they had, and took the refusal for an app with one. The org switcher went, and `/org`,
  billing with it, said "One organization here" until they signed out and in again. Now:
  - **A sign-in renews as it's used:** the page asks for the person's orgs as it opens, and as they
    come back to it a day later or more, and that renews it, once a day at most. It ends after 30
    days unused, or as before: signing out, a new password. There's no longest time in all.
  - **A session in an org isn't renewed.** It ends 30 days after they went in, staff's too, and the
    next page goes in again by itself, if they still may.
  - **No org's page opens without the sign-in.** Someone whose sign-in is over gets the sign-in
    page, then the page they asked for. That's also the way back for whoever has lost their orgs
    already: their next page asks them to sign in. A session in an org that's another person's
    doesn't open it either.
  - **A list of orgs that doesn't come isn't "one org".** The network gone, or a server busy or
    restarting, is waited out and asked again, and the page keeps the orgs it had meanwhile.
- **Google's button has no white box behind it on a dark page,** and on a phone it's as wide as the
  form, no longer past its edges.
- **On PostgreSQL, two upserts that make one new document at the same moment both succeed.** One
  makes it and the other updates it, as on the other stores. The later one failed as the first's
  duplicate (`duplicate_key`), which showed as an error on someone's first page in an org: as they
  came in, two steps kept their new profile at once. The store now asks a second time, and finds the
  document. An upsert whose filter misses the document that has its `_id` is still refused as its
  duplicate.
- **A conversation whose summaries stop still gets its answers.** When an org's credits ran out and
  its agents went on working on people's own plans, messages waited for their summaries (rc.120).
  After some hours they were more than one read may carry (16 MiB): summaries failed from then on,
  credit or not, where prompts start stopped moving, and then each message was answered with
  "something went wrong". A summarizer that failed for hours ended the same way. Now:
  - **Where prompts start moves whether or not the summaries can be written.** As before, a prompt
    takes up to twice the tail's maximum, and says how many earlier messages it leaves out.
  - **What waits is read from the conversation,** 64 messages at a time and each one alone, so no
    run or read grows with it. With no credit, an exchange in a conversation of 1,500 messages read
    135 documents, not 1,800.
  - **Nothing said is left out.** A message that a failed run never counted gets its line in its
    place, and so does a step whose tools ran for so long that the summaries had gone past its time.
  - **Prompts change once when it catches up,** as the last line is written, so the provider's cache
    holds as it did: on a test conversation the share read from it is what rc.134 had, with credit
    and without.
- **A turn of several hundred heavy steps no longer fails the message after it.** One read answers
  up to 64 MiB (it was Oxian's 16).
- **Memory notes that wait for credit are read 40 at a time,** not all at once first.

### Added

- **`session.renew`, in identity:** a session in use lasts another 30 days. It's the system's: a
  route calls it with its request's cookie, and sets the cookie again when it answers `renewed`. An
  app that serves one org doesn't call it, and its sign-ins last 30 days as before.
- **`untilAnswered`, in `pairz`:** sends a page's request again until it's answered, as the page
  does for its ticket.

**Upgrading.** Nothing to do. Someone whose sign-in ended before the upgrade signs in once. A
conversation already stuck answers the next message, and has its summaries written meanwhile, which
the org's credit pays for. Going back to rc.134 needs nothing put back, but messages still waiting
for a summary then never get one.

## 1.0.0-rc.134 — 2027-01-01

### Fixed

- **A server's memory no longer grows with every `run_code`.** Since rc.109, each run left a
  listener on its job's signal, and Node keeps a signal of `AbortSignal.any` with a listener until
  it aborts: the run's whole sandbox, up to 64 MB, stayed in memory even after its turn ended, until
  the process ran out. Now a run takes its listener off as it ends, however it ends. What it can
  use, its time and Stop are as before.

**Upgrading.** Nothing to do. Going back to rc.133 needs nothing put back.

## 1.0.0-rc.133 — 2027-01-01

### Changed

- **A board no longer reads every card it ever finished, and the latest finished come first.** Its
  page, its space's Board tab and its agents read all of its cards each time, so a board became
  slower with each one done. Now a column that stands for done (its stage, whatever its name) shows
  its cards from the last to the first, and only its latest 50 are read. The other columns are read
  whole, as before. With 20,000 finished cards, showing a board reads 30 pages of PostgreSQL (8 kB
  each) instead of 1,709, finishing one more card 58 instead of 1,739 (on SQLite, 19 ms instead of
  161), and a turn in the board's space 105 instead of 1,753. With 1,000 they're 24, 56 and 88.

  What this changes of earlier releases:
  - **A finished card goes on top of its column,** not at its bottom, unless someone says where:
    dropped on a place, it stays there, and cards are dragged within the column as in any other. So
    do people's menus, `card.move` and `card.create` without a place, agents' `move_card` and
    `create_card`, and the cards of a removed column that go to a finished one. The cards keep the
    `order` they have: a finished column is the same one shown the other way up, whoever put them
    there, and so is one whose stage changes to done. "Top", "bottom", before and after are said of
    what's shown. Code of your own that reads cards by `order` puts them as the board does with
    `shownIn`, in `@pairz/work/contract`.
  - **A finished column shows its first 50 cards,** and "Show older" under them shows 50 more. Its
    count says "50+" while it has older ones, as do the board's own, those in a space's list of
    boards, and the questions before a column or a board is removed.
  - **Filters go through every card, as before** (rc.120): the older ones are read as someone comes
    to the filters. Where only older cards have labels, the Label filter shows from then on.
  - **A link to an old card opens it,** as before. A new card's label suggestions come from the
    cards the board shows.
  - **`list_boards` and `read_board`** count and read a finished column the same way, in the same
    order, and say when there are older cards. `read_board` takes `latest`, how many to read. Cards
    named by their title are still found among all. Its "(no column)" part is gone: a column is
    never removed with cards left in it.
  - **"Run now" in a column's "When a card enters"** still lists every card, read once it's pressed.

### Added

- **`shownIn`, in `@pairz/work/contract`:** a column's cards as the board shows them.
- **`useOutputs`, in `pairz/web`:** a component gets what Views return, data included, and can ask
  for more with new hints. It's what the command palette reads with.

**Upgrading.** Nothing to do, and no card is rewritten: what was finished last was at the bottom,
and that's now the top. An agent's first prompt after the update is read whole by the provider, as
four tools' descriptions changed. Going back to rc.132 needs nothing put back.

## 1.0.0-rc.132 — 2027-01-01

### Fixed

- **An agent people made or changed keeps answering when the app drops one of its tools.** One saved
  with a tool the app no longer has failed every turn ("uses unknown tool"), and its page refused a
  change to its tools ("No tool"). rc.131 did it to those saved with `name_chat`. Such a tool is now
  left out as the agent is read: it answers with the tools it has left, and its page shows those.
  Nothing stored changes. An agent in the app's own code that names a tool there isn't still fails,
  and says which.

### Changed

- **The person's menu holds only what's theirs.** Where the app serves many orgs, "Organization
  settings" and, for staff, "All orgs (console)" were in two menus: the org switcher's, at the top
  of the sidebar, and the person's, at its foot. They're in the switcher's alone now, on the rail
  and on phones too, and in the palette as before.
- **Settings → General offers the page's languages in a select,** not a list of radios, so it stays
  one line however many there are. An app whose page comes in several says so in the `languages`
  resource (since rc.119, and now documented): `{ en: { label, href, current? }, pt: … }`. Without
  it, or with one, there's no choice to show.

**Upgrading.** `OrgsShown.menu`, what an `orgs` slot's hook put in the person's menu, is gone: a
front end that fills the slot itself links the org's pages from its `switcher`.

## 1.0.0-rc.131 — 2027-01-01

### Added

- **Agents and people title subthreads, and any conversation.** A subthread went by its first words,
  for everyone: a person could rename a chat, not a subthread, and an agent only a chat that its
  routine had started. Whoever may write in a conversation titles it now, a person or an agent
  working for one, and the latest title stands.
  - **Agents:** `send_message` takes a `title` for the thread its message opens (a subthread, a new
    thread, a chat in another space), and `rename_conversation` titles the conversation an agent is
    in, or another by its id. Every agent working for a person has it. An agent working from a
    private chat asks that person first, as it does to write where others read.
  - **People:** "Title (optional)" under the reply that opens a thread, and "Rename…" in a thread's
    menu, its page's and the palette. A message's replies, the list of threads and the way down to a
    thread say the title.
  - **The API:** `chat.rename` may be in a key's scope. It was only for a person signed in.

### Changed

- **A subthread's prompt says the thread it hangs from by its id, not its title** (rc.106). The line
  is in the system text, so a new title had the provider read all of a subthread's prompt again. No
  prompt says a title now: one changes nothing that's cached.

  What this changes of earlier releases:
  - rc.63: only a person renamed a chat, and a name they gave stayed. Whoever titles it last does.
  - rc.107: the web chat offered no Rename for a subthread. It does.
  - `name_chat`, and `renamable` on `chat.send` and `chat.open`, which said where an agent might use
    it, are gone.

**Upgrading.** As the owner first starts, `chat.upgradeTitles` runs once, and takes `renamable` off
your threads. Going back to rc.130 needs nothing put back: titles stay, and a routine's chats from
before can't be named by their agents there. Then:

- **`renamable` on `chat.send` or `chat.open` is refused.** Leave it out.
- Where an agent's instructions, its `tools` or a skill say `name_chat`, say `rename_conversation`.
- Every agent working for a person has a tool more. One with just as many as `toolSearch`'s `above`
  (16) now looks its tools up.
- The first prompt of each conversation after the update is read whole by the provider, as its tools
  changed.

## 1.0.0-rc.130 — 2026-12-31

### Fixed

- **An agent's words show as it writes them, in a long conversation too.** A page is told what
  changed over one stream, in order, and a list went whole each time anything in it changed. So each
  message, and each step of an agent at work, sent the page all the messages it shows (up to 120,
  with their tool calls), and the words being written waited behind them: the first few showed,
  nothing for some seconds, then the whole answer. A list now goes as what changed in it: a message
  added goes alone. In a conversation of 0.8 to 1.1 MB, with two agents at work beside the one that
  answers, the longest wait went from 4.5 to 9.6 seconds to 0.24 on a phone's network (10 Mbps), and
  from 3.5 to 0.24 on a desktop's (100 Mbps), and the page was sent 0.4 MB instead of 23. It's so
  for every list a page watches, and for `connect`'s `watch`.

**Upgrading.** Nothing to do. A page opened before the update is still sent whole lists, until it's
loaded again.

## 1.0.0-rc.129 — 2026-12-31

### Fixed

- **A turn reads as much of the database in a long conversation as in a short one.** On PostgreSQL,
  six subthreads opened at once in a channel of 27,000 messages read 4.4 million pages (8 kB each),
  65 seconds of its work. They read 58,000 now, in 0.4 seconds, and 77,000 at 270,000 messages. What
  went through the whole conversation:
  - **PostgreSQL didn't use the indexes a collection declares** as soon as a conversation was long.
    It keeps no statistics for an index that holds one collection, so it took any value to be in 1
    row of 200, and sorted a whole channel to find its latest 50 messages. The store now has it
    count those fields (`CREATE STATISTICS`), and `ANALYZE` samples 3,000 rows of its tables, not
    30,000.
  - **What an agent sees was found by three conditions on every message,** so one agent's read went
    past every step of the others. What's said, its own steps, and what it alone is told are now
    read apart, each through an index of its own. It's sent the same messages, in the same order.
  - **`read_tool_result` counted every message** to know whether to be offered. It goes by what the
    agent is sent, as its prompt does.
  - **Each message a person sent looked through the whole conversation** for a question to answer,
    and so did `message.questions`. They start from the turns that wait for a reply.
  - **On SQLite, each turn read every message** to know whether another had answered already. With
    270,000 messages a turn takes 50 ms, not 400.
- **Agents that start together ask the database once.** The same read, asked while it's on its way,
  is answered by it.
- **Billing** (`@pairz/billing`) added up a day's uses again every hour, and went through all of an
  org's uses each time. What's left already follows each use as it's saved (rc.120), so it's worked
  out from the log once as an org opens, then when a date or a change in billing asks for it, and
  before anyone's stopped. A use that couldn't be taken off, after its last try, has it worked out
  again. A month's uses from its first midnight read that day's total, instead of its uses.

### Added

- **An index may hold some documents only:**
  `{ fields: ["thread", "at"], where: { private: true } }` in a collection's `indexes`, MongoDB's
  `partialFilterExpression`. Its `where` asks a boolean's value, or whether a field is there.

### Changed

- **PostgreSQL makes a new index while others write** (`CREATE INDEX CONCURRENTLY`), and for as long
  as it takes. It held every write of the schema meanwhile, and gave up after 29 seconds. The store
  that needs it opens once it's there.
- **A seat taken away lowers a budget that goes by seats** at the nightly `billing.settle`, or as
  the org next opens, not within the hour. One added counts at once, as before.

**Upgrading.** The first start makes five indexes and counts the fields, and each org opens once
they're there: 7 to 10 seconds on PostgreSQL with 27,000 messages, and about a minute with 270,000
and 1.2 million uses. Other processes on the database write meanwhile (0.14 seconds was the longest
wait). One index is over events that used something: 0.4 seconds and 7 MB for 120,000 uses, 1.6
seconds and 68 MB for 1.2 million, and saving 20,000 uses takes 170 ms instead of 150. On SQLite the
first start took 1.7 seconds with 270,000 messages. Going back to rc.128 needs nothing put back: it
drops the message indexes it doesn't know, and the next start makes them again.

## 1.0.0-rc.128 — 2026-12-30

### Changed

- **What's said to an agent goes into its next response, whoever says it.** A message that came
  while an agent worked waited for a turn of its own. So when South sent West seventeen messages as
  West worked, West's next turn read them all, and sixteen more turns began with nothing left to
  say: each ended without a word, and woke South to end so too. Now there's one path for every
  message, from people and agents:
  - **It's sent right away.** While its agent works, it goes into the agent's next response, with
    all that came meanwhile. When the agent isn't working, it wakes it once, and that turn reads all
    that's waiting.
  - **An agent waiting for a reply isn't working:** a message wakes it, and what it paused goes on
    when the reply comes. So two agents can ask each other, and neither waits forever.
  - **One answer goes to everyone it read,** and each agent waiting on it goes on. So does a
    failure, and so does a stop.
  - **What someone else says isn't read into it.** It gets a turn of its own, done with what's
    theirs.
  - What comes as an agent writes its answer, it reads next, right after; a reply to what it sent,
    it still reads before it answers (rc.124).

  What this changes of earlier releases:
  - rc.106: a person's message always had a turn of its own. It has when its agent isn't working for
    them; else it goes into that work, whose answer goes to them.
  - rc.124: what agents send each other comes back once. Several messages from one agent, read
    together, come back as one answer. And replies alone were read between an agent's steps.
  - rc.118 stays: an update from an agent whose answer is awaited is read with that answer. Waking
    its reader for it brought the empty turns back.
- `ctx.queued` says who emitted each event (`actor`), and without a `key` answers for every key of a
  Processor, with what each is on.

### Fixed

- **Stop stops at once in a long conversation.** It went through every message agents had sent there
  before it was done, and they went on meanwhile: 43 seconds after 8,000 messages on PostgreSQL, 40
  ms now. It goes through what runs, is queued or waits alone.
- **"Ended without a reply" shows only to a person who asked,** in every front end. rc.127 marked
  the others as the agents' own, and `message.conversation` still answered them. They no longer take
  the place of what was said on the page, either.
- **An answer a reply came during isn't lost.** Its agent reads the reply first (rc.124), and when
  it had nothing to add, the person who asked read "Ended without a reply". What it had written
  stands.
- **A turn that read a reply that way, then waited on another, no longer fails as it goes on** with
  "something went wrong" (`duplicate_key`).

## 1.0.0-rc.127 — 2026-12-30

### Changed

- **A subthread stands alone, and an agent chooses what it sends to the channel.** What agents said
  in subthreads came back to the thread above by itself, through rules of its own: whose turn it
  went to, where it was read, when a copy's words were notes to itself. So a channel filled with
  what an agent told itself in its subthreads, and with "Ended without a reply". Now a subthread is
  a thread like any other. The same agents work there, the same way, from the conversation as it
  stood when it opened, and what's said there is read, answered and waited for there.
  - **`also: true` on `send_message` says it in the thread above too,** as "Also send to" does for
    people (rc.103). The message shows in both, with the way back to its subthread, and wakes whom
    it's to above, only there. It's a choice: agents are told to send up only what someone there
    needs, once, several results in one message, and to leave the rest there.
  - **An answer in a subthread wakes whoever asked for it, there.** Its agent sees whether that was
    sent up, and sends it if someone above is waiting for it.
  - **Opening a subthread, or a new thread, waits for nothing.** `await` and `notify` are for what's
    said in the thread an agent works in.
  - **A turn that ends with nothing to say shows only to a person who asked.** The agent that asked
    reads so in its prompt.

  What this changes of earlier releases:
  - rc.72: a message into a subthread waited for its reply. It no longer does.
  - rc.102: an answer from a subthread started the asker's next turn where it asked. It starts it in
    the subthread. That was made because answers landed where nobody looked: `also`, and what agents
    are told, are what keep that from happening now.
  - rc.106: `in: "parent"`, and the labels on replies written elsewhere, are gone.
  - rc.107: work an agent sent itself in a subthread came back to it. It sends it up.
  - rc.108: the line that tells an agent it's in the main conversation says what its subthreads see.
  - rc.118: a copy read its brief as its lead's. It reads it as its own message to itself.
  - rc.124: an empty ending showed to people when an agent had asked, and a turn that a reply woke
    began with a note on who reads it. What's sent comes back once in the thread it's said in, and a
    subthread's last answer doesn't go up by itself.

**Upgrading.** As the owner first starts, two upgrades run once, each saying what it did:
`chat.upgradeSubthreads` keeps the answers agents already gave across threads where they were read,
and lets go on the turns that waited for one; `computer.upgradeJobAsks` says on each job still going
what it was started for, so its end is answered to whoever asked. Call either with `dryRun` over
maintenance to see it first. Going back to rc.126 needs nothing put back. Then:

- `in: "parent"` is refused, and the agent is told of `also: true`.
- **Work handed over from another space can be answered too early.** Its agent's answer goes back as
  its turn ends, and a turn no longer waits for what it asked in a subthread or a new thread. It
  should ask in the thread it was handed the work in, where it waits, and is told so. Say it in your
  agents' instructions too, if they tell them to ask in subthreads.
- An agent with several subthreads open is woken by each result that's sent up, not once by all.
- Each subthread takes one model call more: its agent sends the result, then ends.
- Your agents' instructions, where they say that a subthread's answer comes back, should say to send
  up what's needed with `also`.
- `chat.notice` takes `trigger`, the message its agent's turn goes on with. It took it from `run`.

## 1.0.0-rc.126 — 2026-12-30

### Added

- **Agents know what their space's boards are for, and what's under way on them** (`@pairz/work`). A
  goal agreed in a long conversation left the prompt with its messages, and only an agent that
  opened the board saw it again. Now, each turn, an agent is told each board in use of its space:
  its name, its description, and its cards doing or blocked, with who has them. It's a turn context
  (`boards`), so it's said only when it changes, after what was sent, so the model's cache still
  holds that; in a subthread as it starts; and again once history summarizes what it was told. In a
  space with many boards or cards it says some of each and that there are more, which `read_board`
  has. `context: { boards: null }` turns it off.
- **A column says what stage of work it stands for** (`@pairz/work`). Its name is the board's own,
  "Lab work"; its `stage` is one of six: `backlog`, `todo`, `doing`, `blocked`, `review` or `done`.
  It was guessed from the name each time, so "Not started" was doing and "Paused" to do. Now it's
  kept on the column: agents say it as they make a board (`create_board`), an editor changes it in
  the column's menu ("Stage: Doing…"), and a new column nobody says it for takes its name's, in
  English or Portuguese. Renaming a column keeps it.

### Fixed

- **A long conversation's summary keeps to its size after a summarizer's call failed.** Since rc.120
  the next run goes on from the lines a failed one wrote, but never made the merges those lines
  complete. Lines without their merge could never get coarser, so they filled the outline past its
  maximum (`history.outline`), and each cut merged everything else as far as it could, the newest
  messages too: agents soon had a hundred recent messages in a line or two. A merge that's missing
  is now made when it's due. Conversations already like this mend at their next cut, when what a
  prompt starts with changes anyway, with nothing to run; what was merged too early stays so in the
  outline, and `zoom` still opens it.

**Upgrading.** As the owner first starts, `board.upgradeStages` says the stage of each column there
already, once, from its name or what it was made as. Then:

- `board.create` takes `columns` as `board.update` does, `[{ name, stage? }]`. It took names alone:
  send `names.map((name) => ({ name }))`. A plugin's `plugin.json` still lists names.
- Two columns whose names differ only in case, accents, spaces or dashes are refused as a board is
  made, as they were already when it's changed.
- A `Column` of the contract has its `stage`.

## 1.0.0-rc.125 — 2026-12-29

### Changed

- **A space has a default responder, and every conversation in it follows it.** A channel kept the
  agent that answered new chats when it was made, so choosing another in a space's settings changed
  only the chats started after. Now, in a space's settings, "Answers new chats" is "Default
  responder": it answers in every channel, thread and chat there, those already open too, unless one
  has its own.
  - **A channel or a thread chooses its own from its menu** ("Default responder: Maya…"): an agent
    of the space, no agent, or the same as the space. A thread under a message follows its channel.
    One under an agent's message is still with that agent, and a chat started with `@maya` with
    Maya, until someone chooses.
  - **It can be no agent,** for the space, a channel or a thread: people talk there, and agents
    answer when @named. This was "People only" (rc.103), for a thread alone.
  - An agent chosen that no longer works there is passed over: whoever answers in the space does.
  - It covers contacts' chats too: a line that names no agent has its space's default responder, or
    nobody, when that's no agent.
- **Threads is in the channel's menu,** beside its other actions, not a button in the header.
- **"No agent" is in the list beside `@`,** its last choice, for one message. The button beside whom
  the message goes to is gone.
- An agent that writes to a space or a chat where no agent answers by default says whom it's to. It
  went to the first agent there.

### Added

- **People can be tagged.** `@` lists the people of the space after its agents, and `@maria-santos`
  sends the message to Maria: no agent answers it, unless one is named too. It waits for her at the
  top of the sidebar, "Ana mentioned you", until she opens the conversation, and tells her devices
  when no page of hers is open (the push feature, where it's on). Once a message, and only if she
  can read it.
  - `thread.agents` lists whom `@` names in a space (`people`), `mention` holds what waits for each
    person, and `chat.seen` takes a conversation's off.

### Fixed

- A message sent by code to someone who can't read it no longer notifies their devices.
- A computer's job said to have ended comes with all it wrote. When it ended while its log was being
  read, its last output was sometimes missing.

**Upgrading.** As the owner first starts, `chat.upgradeResponders` leaves on each thread only its
own choice: a people-only one has no agent; channels, staff notes, threads under a person's message,
and chats a person started naming nobody follow their space; any other keeps its agent. It runs
once, and logs what each thread it changed said before (`was`), to put back by hand. Then:

- A channel whose space's default was changed since it was made answers with the new one from now
  on. To keep the old one there, choose it in the channel's menu.
- `chat.answering` takes `agents`: a list, `[]` for no agent, or nothing to follow the space. It
  took `by`. `chat.send` no longer takes `agents: false`: send it `to: []`. A thread's `peopleOnly`
  is gone: `agents: []`.
- `thread.agents` with `thread` says who answers there (`default`). Read it, not the thread's
  `agents`, which is only its own choice.
- `space.agent` takes null, and a space's `agent` may be null: no agent. A `roster` of your own may
  say the space's `people` (their ids), for `@` to name them.
- Words changed: `spaces.answersNew` is `spaces.responder`, `team.answersNewChats` is
  `team.responder`, `team.answersNewChatsHere` is `team.responderHere`, and `team.keywordNewChats`
  is `team.keywordResponder`. `chat.peopleOnlyChoose`, `chat.peopleOnlyHere`,
  `chat.agentsAnswerHere`, `chat.noAgentChoose` and `chat.noAgentOn` are gone.

## 1.0.0-rc.124 — 2026-12-28

### Changed

- **What agents send each other comes back once, and what came back asks nothing.** Agents could
  keep telling each other that there was nothing more to say, and stall when one asked whoever had
  asked it. Now:
  - A message in `notify` mode wakes its sender with the reply again, as in rc.106 to rc.122: the
    sender's turn goes on and gives its answer at once. Since rc.123 it waited for every reply.
  - An agent may ask whoever asked it, however far up, and is answered where it asked. Since rc.121
    such a question was refused, or read only with the answer, which left subthreads waiting.
  - An agent answers the agent that asked it once, as in rc.118. Since rc.119, what it said of a
    later reply, or of a job that turn started, answered that question again, one agent after
    another up the chain. A person who asked still reads it as theirs. As such a turn starts, the
    agent is told that the agent who asked doesn't read it there, and to send them a message if it
    changes the answer.
- **Replies are read as they come.** One to a `notify` message that comes while its sender works is
  read between its steps and before it answers, instead of in a turn of its own after it. Nothing is
  read from the store when nothing came.
- **An agent may end without a word.** What makes an answer a failure is why its model stopped, not
  that it's empty (rc.86): out of room, refused, or broken off still is one. A model that stops by
  itself with nothing to say ends its turn. Whoever asked is told so, once: agents read "(ended with
  nothing to say)", people "Ended without a reply". A turn a reply started posts nothing, and wakes
  nobody. `send_message` tells agents that a reply needs no reply.
- **Fixed limits from 1.0.0-rc.120 are gone.** Each stopped work at a number that protected nothing:
  - Routines in a row stopped at five, and events or other routines started each one 200 times an
    hour at most. A routine still never starts from its own work, through others, agents or jobs, so
    a chain goes through each routine once at most, and ends.
  - A board had 30 fields and a choice 50 options at most (`@pairz/work`).
  - A space kept 100 plugins from outside at most (`@pairz/plugins`).

### Added

- **`ctx.queued({ processor, key })`:** the events waiting their turn behind the one a Processor is
  on for a key, from the owner's memory, for work that takes in as it goes what would have been its
  next turn.

### Fixed

- **An agent always reads the message it's asked to answer.** When another message came just as its
  prompt was read, the oldest one in its thread could be left out: in a new subthread, the question
  itself.

**Upgrading.** A turn rc.123 left waiting for replies is kept as one that waits, as the owner first
starts (`chat.upgradeWaits`), and answers when they come. A message may be `silent`: an answer with
no text, for screens of your own. Take `runsPerHour` out of your `routines` resource, and
`RoutineSettings` out of your imports: both are gone. What comes back into the app from outside,
with a key or a webhook, says nothing of the routine that led to it, as before: a routine that calls
a service which then changes its own document starts again each time, where 200 an hour used to stop
it.

## 1.0.0-rc.123 — 2026-12-27

### Changed

- **An agent answers once, when everything it asked other agents is back.** After a message in
  `notify` mode its turn went on and ended, and each reply started another turn, which answered the
  same question again and could write to everyone again: a few agents writing to each other kept
  turning one message into more and more turns. Now the turn goes on, says what it wrote in the chat
  once it has nothing left to do, waits for every reply, and gives its one answer with them. `await`
  waits at once, as before, and for what the turn is owed from earlier too. Nothing is limited: a
  turn waits as long as its replies take, a failed or stopped one counts as in, and other messages
  to the agent are answered meanwhile.

### Fixed

- **A job left going before a Stop no longer starts agents again.** It says it ended in the chat,
  and wakes nobody. What's asked after the Stop is new work, as before.
- **A reply that comes while its agent writes something else is read after it,** wherever it was
  written, so a prompt no longer ends with the agent's own words.

**Upgrading.** Nothing to do. Messages sent before the update in turns over by then come back as
they did, in a turn of their own. What an agent says before it waits is a message to nobody (`to` is
empty), so contacts on WhatsApp or a call get only its answer.

## 1.0.0-rc.122 — 2026-12-26

### Fixed

- **One Stop ends everything agents set going in a conversation.** It missed turns queued behind the
  one it stopped, which started next, and work sent by a turn that was over already, whose reply
  woke its sender. A person's message that waits behind a stopped turn is still answered next, and
  so are their own subthreads.
- **Stop no longer fails when a waiting turn answers just as it's pressed.** It ended with
  "Duplicate _id", and the turns after that one went on.
- **`ctx.cancel` with an `event` reaches a delivery that waits its turn too,** which never runs.

**Upgrading.** Nothing to do. `cancel({ processor, key, event })` answers true for a delivery it
stopped before it started, where it answered false and the delivery ran.

## 1.0.0-rc.121 — 2026-12-26

### Changed

- **A space's Toolbox is gone: Plugins, Computers and Apps take its place.** Plugins has Skills and
  Integrations as sections, and a single one can still be added there. Computers has its
  Environments as a section, and each computer a Previews tab beside its terminal, jobs and files.
  Apps lists only what's published, and an app opens on a screen of its own: its addresses and
  domains, its job's logs, and its variables. In the person's Settings, Integrations and Computers
  are tabs of their own. Every address there was still opens its screen.
- **A tab can take over from one that's gone:** `was`, in `spaceTabs` and `userMenu`, is the old
  one's key, and addresses with it open the new one.

**Upgrading.** A `spaceTabs` or `userMenu` entry of your own with `under: "toolbox"` is now a tab of
its own: put it `under` `plugins` or `computer`, or give it an `order`. The words `spaces.toolbox`,
`shell.toolbox`, `computers.appsAbout` and `computers.appPort` are gone. In an app without
`@pairz/plugins`, Skills and Integrations are tabs of their own.

### Fixed

- **Agents who ask each other no longer go on without end.** An agent asked for something could ask
  back whoever asked it while they waited for its answer. That started another turn of them beside
  the one waiting, which could ask again, and one message to two agents doubled it: a single message
  grew into hundreds of turns. A question back now goes in the answer, as it does when a person
  asks: whoever asked goes on with it, and may ask again with theirs. A message to an agent the work
  is for, however far up, isn't sent, and the agent is told so. Word along the way (`notify`, said
  where they are) starts no turn: it's read with the answer. Nothing counts turns, messages or time:
  two agents may go back and forth for as long as they need.
- **A turn woken by a reply, or by a job's end, still answers who asked for its work** when it waits
  for another agent before it answers. Its answer went to nobody.
- **A published app gets all of its space's variables,** those marked "Apps only" too, which reached
  nothing, and its own (`env.set` with `app`, the preview's label) over them. It's a job on its
  space's computer, which had only what computers get. Once published it's given the rest and starts
  again with them, and so it does soon after a variable changes, its computer comes back or its job
  is replaced. Unpublished, it has only what computers get. No other job or shell there is given
  them.

**Upgrading.** Nothing to do. Turns left waiting on each other by an earlier version end by
answering. Each published app is given its variables once its computer takes this release's program,
which it does as it connects, and starts again if they change anything. A program run from source is
updated by hand. An app of your own that serves the computer's work (`computer.jobs.*`) has one
more, `computer.jobs.env`.

## 1.0.0-rc.120 — 2026-12-24

### Added

- **Events hold what they used.** `Event.usage` is a list of entries (what kind, what of, how much,
  its cost and price), in a column of its own, and stores read it as the documents of `sys.usage`. A
  store made before gains the column and its index as it opens. A store of your own implements both,
  `at` on an emitted event, and `Transaction.clear(collection)`: the conformance tests in
  `stores/tests/usage.test.ts` say what each does.
- **Work says what it used, on its own event.**
  `ctx.use({ type, subject, quantities, cost?, price? })` puts an entry on the event the work ends
  with: the nearest recorded Action's `action.completed` or `action.failed`, or one `job.used` event
  for work outside any. A transaction that rolls back keeps the entry on the event of its failure.
  It's one line in the job's memory: no call to the owner. Entries are tagged with the agent,
  person, space and thread from the actor. `use(ctx, …)` from `pairz/features/usage/contract` rates
  a use first. `ctx.emit(type, data, { usage })` puts entries on an event of yours. New guide:
  [usage and billing](docs/guides/usage-and-billing.md).
- **A correction, or a refund:** `usage.correct { entry, price?, cost?, reason? }`, for platform
  staff and the system, once per use. The use stays as it was, and the difference is an entry of its
  own (`corrects`) on a `usage.corrected` event, with the use's tags.
- **A Processor hears what's used** with `where: { usage: { $exists: true } }`.
- **Installed plugins change, and go** (`@pairz/plugins`). `plugin.update` brings one to the version
  the app offers: what nobody changed is replaced, what someone changed stays with the plugin's own
  offered beside it (`take`), and one that reaches or charges more waits for a yes to that version
  (`confirm`). `plugin.remove` takes away what it added, prices first; boards, cards, documents and
  chats stay, and the next install finds its boards. Both have screens in a space's Toolbox. See
  [plugins](docs/guides/plugins.md#another-version).
- **A search belongs to its agent and turn:** it's tagged as the turn's model calls are, and shows
  in the turn's activity.
- **Boards have fields of their own** (`@pairz/work`). A board says what each card holds (text, a
  number, a date, a choice, a checkbox or a link), when it's made or later, from its menu's
  "Fields…". Cards show and edit them, two show on the board, and it filters by choices, checkboxes
  and words. Taking a field off keeps the cards' values, and bringing it back shows them. A required
  field is needed for a card to leave the first column. Agents name fields as they do columns, and
  change them with a new tool, `update_board`. Boards and cards from before open as they were.
- **Features can say what they use on a board** (`boardUses`, a resource): taking off a column or a
  field that's in use is refused as `in_use`, naming what uses it, until it's confirmed. And they
  can add to a column's menu on the web (`boardColumnItems`).
- **Plugins (`@pairz/plugins`).** Things that go together (skills, agents, boards, routines,
  integrations) are installed in a space in one step. A plugin is a folder of text: `plugin.json`,
  its skills and its agents. An app offers it in its `plugins` resource, and those who manage a
  space install it from Toolbox → Plugins, after seeing what it adds, reaches and charges. Each part
  is made as that person would by hand. Everything wrong with a plugin is said before anything is
  made, and an install, an update or a removal is all done or not at all (one transaction; the whole
  org's, one for each space). `check(plugin, appOf(runtime.describe()))` says the same in a test.
  See [plugins](docs/guides/plugins.md).
- **`runtime.describe()` lists every event type** (`events`): collections' changes, calls' lifecycle
  and features' own.
- **`frontMatter` and `parseSkillMd`** (`pairz/features/skills/contract`) read a `SKILL.md`.
- **Price rules: charging for what happens.** A rule is data, a filter over events with a cost and a
  price, and the owner applies it just before an event is saved, in the same commit. It adds an
  entry of its own to the event's usage (a card finished takes $5), or changes the price of entries
  that match (an agent's AI is free, and still shows what it cost). `once` charges one time for each
  value of a field, whatever happens after. A price that can't be worked out marks the entry
  `unpriced` and stops nothing. A formula is a number, a field, or their sum or product. The usage
  feature declares the collection, `priceRule`. A collection of your own holds rules with `prices`,
  a grant's name: only that grant and the system write it, and only the system reads it. See
  [charging for what happens](docs/guides/usage-and-billing.md#charge-for-what-happens).
- **Actions that make things for people may join a transaction** (`atomic: true`): those that make,
  change and delete an agent, a skill, a board and a routine; `mcp.add`, with `later: true` for a
  server nobody signs in to (`mcp.refresh` asks it for its tools after), `mcp.remove`,
  `mcp.servers`, `member.remove`, `space.agent`, `space.roster` and `models.check`.
- **A plugin's prices install** (`@pairz/plugins`), in an app with the usage feature. A plugin the
  app offers itself may have them. One from anywhere else needs the platform's approval of that
  exact version (`resources.directory.pluginApproved`), or isn't installed. A board's column or
  field that a price reads isn't taken off without asking.
- **What plugins charge shows by plugin:** on Billing ("Reviews: 4 cards, $20.00"), and on Usage as
  a kind of its own, in the chart and the activity. Platform staff see charges that couldn't be
  worked out, and what two plugins both priced (`usage.prices`).
- **A limit on what nobody is charged for** (`@pairz/billing`). `uncharged: { limit, per: "month" }`
  in the `billing` resource: the most an org may use in a month at a price of 0, by what it cost
  you. At the limit only that stops, and what's charged for goes on. Those who run the org see how
  much of it is used in Billing; staff see the dollars. Pairz sets no limit. `usage.charged` says
  whether a use would be charged for, by price rules and your prices, and the query
  `usage.uncharged` adds up what wasn't.
- **A plan's budget can be flat:** `budget: { monthly }`, with or without `perSeat`.
- **Any code can ask before it spends:** `maySpend(ctx, { type, subject, tags })` from
  `pairz/features/models/contract`, and `unfunded(error)` for whether that's why something failed.
- **Routines start when something happens.** Beside its times, a routine can start on an event of
  its own space: `{ kind: "event", on: "card.updated", where: { … } }`, with a Processor's filter.
  The app names the events that may, in the `routineEvents` resource. What the routine says of the
  event's document is filled in (`{card.title}`), and its agent reads the whole of it, marked as
  content. The same event never runs it twice, and `post: "card"` keeps one chat for each document.
- **A routine can call a tool with no agent, or run another routine** (`tool`, `routine`). A tool
  that needs a yes leaves its run waiting, and it goes on once it's given.
- **Loops stop.** Work carries every routine that led to it, and one never starts from its own work,
  through others, agents or jobs. Five in a row is the most, and events start each routine 200 times
  an hour at most (`resources: { routines: { runsPerHour } }`).
- **A routine paused by something else says why** (`routine.pause { why }`, `pausedFor`).
- **A Processor may hear the events a resource names:** `on: { resource: "routineEvents" }`.
- `bodyOf(response, most)` reads a response within a limit, as it does a request.
- `pairz` exports `matches`, `checkFilter` and `valueAt`: a filter's reading, as Processors do it.
- **A board's column starts work when a card enters it** (`@pairz/work`, `columnActions` and
  `columnActionsWeb`, beside `boards` and Pairz's `routines`). "When a card enters", in a column's
  menu: send a message to an agent, call a tool or run another routine, with the card's parts and
  the board's fields filled in, in one chat for each card or wherever it should post. A column may
  have several, each on or paused, with its runs and "Run now" about a card. Each is a routine of
  the space, set up by those who may write there. A marked column has some.
- **Taking off a column or a field that a routine uses asks first,** naming the routine. Taken off
  anyway, or its board archived or deleted, the routine pauses and says why, and turns on again only
  once the column is back or it starts on something else.
- **`read_board` tells agents which columns start work** when a card enters them, and what.
- **For features:** a `boardUses` entry may say that a column `starts` it. A `boardColumnItems`
  entry may mark columns (`marks`). `gone` on a `routineEvents` entry says when what a routine
  answers to is gone, and the View `routine.form` is the form a routine is made with, where a
  feature says what starts it (`RoutineFormHints`).
- **An integration's tools ask first.** A tool that may change something (its server doesn't say it
  only reads) now waits for its person's yes, on a card in the chat: once, in this conversation, for
  this routine, always, or no. Until now the page said so and the tool ran anyway. What you let
  agents do is listed on the integration's page, where you take it back, and is forgotten when the
  integration is removed or moves to another address.
- **Which integrations an agent may use.** An agent's `integrations` lists them, on its page too:
  all when it isn't there, none when it's empty. It holds where tools are listed and where they're
  called.
- **Agents from outside.** An agent made with `outside: true` reads nothing of its person's Personal
  space or personal memories, uses only the integrations on its list, gets no computers, and writes
  only in the conversation it's in. What it hands to another agent is held to the same. A tool says
  it's not for them with `outside: false`. See
  [Agents](docs/guides/agents.md#an-agent-from-outside).
- **What an integration's tools use.** `mcp.add` takes `usage`: for each tool, what it uses and
  which numbers of its answers say how much. They go on the call's event as usage. A price its
  server sends is ignored.
- **`agentPanels`:** a feature adds its part to an agent's page (`@pairz/team`).
- **What a new org starts with** (`@pairz/plugins`). `pluginDefaults: { org: "crew" }` names the
  plugin that's installed by itself as a new org first opens. In an org made from a partner's link
  it's the partner's plugin instead, when the app offers it and it's approved for them. The first
  page never waits for it, and one that fails is tried again. An org from before gets none by
  itself.
- **A plugin for the whole org,** installed once by its owners and admins (`plugin.install` with
  `space: "*"`, or the org's page). Its skills and integrations are kept once, and its agents work
  in every space and in new ones. A space turns it on for a board, routines and prices of its own.
  Another version, and taking it away, cover every space. See
  [for the whole org](docs/guides/plugins.md#for-the-whole-org).
- **An org's own skills.** Its owners and admins make one with `skill.create { in: "*" }`: it's kept
  once, and the agents of every space read it. Someone from outside doesn't, nor an agent working
  for them. For features, `org: true` in the `shared` resource does the same for a collection.
- **An app's own team can be a plugin.** Its agents stay in code, with their ids, prompts and
  models: the plugin only `uses` them, and each says `default: false`. The app names `plugin.adopt`
  in its `upgrades`, and every org from before has the plugin as it is, without the agents it took
  off its team. See [what a new org starts with](docs/guides/plugins.md#what-a-new-org-starts-with).
- **A new space can start with a plugin.** Its page asks once it's named; "Start without one" is one
  press. The plugin's agent then answers the space's new chats (`plugin.install` takes `answers`).
- **The welcome has a step on what the org started with:** what it does, who came with it, what to
  do first, and the other plugins there are. An app gives it its own title with
  `welcome: { plugins: { title } }`.
- **For features:** `orgTeams` names what else brings agents to the org's team, and `spaceStarts`
  what a new space may start with.
- **Plugins from outside** (`@pairz/plugins`). With `pluginImports: {}` in its resources, an app
  lets those who manage a space bring a plugin written for Claude Code or Codex, a skill, or an MCP
  server from the registry: `plugin.import` with its address. It's turned into a plugin of ours,
  waits for the org's owners and admins, who read it whole and approve that exact copy and the tools
  it may use, and is then installed like any other. It never has prices, and its agents are held to
  less. A newer version waits for a yes of its own. A commit has to be in the repository's main
  branch, since GitHub also answers for anyone's fork of it. See the guide's
  [From outside](docs/guides/plugins.md#from-outside).
- **A skill may have 200 files,** where it was 50 (`skill.create`, `skill.update`), and
  `pairz/features/skills/contract` has `formatSkillMd`, which writes a SKILL.md.
- **Finding MCP servers.** An app with many orgs keeps one copy of the MCP registry's list, read
  again each hour (`mcpRegistry: {}` in the `directory` resource of `@pairz/directory`), and
  `plugin.search` looks in it by words. Without one, a server is brought by its name. A server the
  registry takes down leaves the search, isn't approved or installed any more, and the orgs that
  have it are told.
- **`mcp.look`** shows the tools of an MCP server to whoever decides on it: before it's installed,
  as it tells anyone, or after, with those its entry doesn't let.
- **An integration can say where its key goes.** `mcp.add` takes `header: { name, format }`, for an
  MCP server that wants a key as `X-API-Key: …` or `Authorization: Token {key}`. A key pasted in
  `mcp.connect` goes there, and nowhere else; without it, it's `Authorization: Bearer`, as before.
  On the web, connecting one that takes a key asks for it. Another header, or none (`header: null`),
  signs out those who gave a key for the old one. `headerProblem`, in the feature's contract, says
  why a key can't go in one.
- **`read_page` can check a page, not only read it.** With `details: true` it also gives the page's
  description, its language, whether it asks search engines not to list it (a robots meta or the
  `X-Robots-Tag` header), its header, main and footer text, its forms with their fields and where
  they send, its images with their descriptions, and every link with its words, its real address
  (`tel:`, `mailto:` and `#` ones too) and where on the page it is. It comes in parts and counts
  towards `readsPerTurn` as before.
- **Partners and their links** (`@pairz/directory`). Staff make an org a partner in the console's
  new Partners tab, with a link of its own, `/join/<name>`. Whoever signs up from it gets a personal
  org that's the partner's, and so is the first team org they make. That's saved as the org is made
  and never changes. An org's runtime asks who brought it, with the plugin to start from, the
  plugins approved and the share agreed: `resources.directory.partner()`. An app may set the share
  new partners start with (`directory.partners.terms`); Pairz has none of its own. New Actions:
  `partner.create`, `partner.change`, `partner.end`, `partner.list`; `org.create` takes `partner`.
- **Approving a plugin's prices** (`@pairz/directory`). Staff approve one exact version of a plugin
  to set prices, by the hash of its content, in the console's new Plugins tab, and can take it back.
  An org's runtime asks `resources.directory.pluginApproved({ plugin, version, hash })`. New
  Actions: `pluginVersion.approve`, `pluginVersion.withdraw`, `pluginVersion.list`.
- **A plan's refund or dispute is recorded** (`@pairz/billing`). It used to be left to staff: only
  credits' were. The org is found by the invoice the charge paid. Each refund is a payment of its
  own, with a negative amount, the payment it's `of` and the `part` that went back. The plan's
  credits stay until they lapse, as when staff recorded it.
- **A partner's share of each payment** (`payment.share`), for orgs a partner's link brought: in
  dollars, on the terms of that moment. A refund takes back its part. The org's people never see it.
  A refund staff record by hand says which payment it's of (`billing.pay`'s `of`), so the share goes
  back with it.
- **Paying partners** (`@pairz/directory`). The console's new Payouts tab shows what each month pays
  each partner, worked out over every org it brought, less what was paid. Staff approve the exact
  amounts, and each partner is paid once a month. Who said where a partner's money goes is on
  record. Off until an app sets `directory.payouts` and `operations.shares`. See
  [paying partners](docs/guides/many-orgs.md#paying-partners).
- **`stripePayouts`** (`@pairz/billing`) sends them with Stripe's Global Payouts. It hasn't been run
  against Stripe: it's written from the public documentation and tested with a stand-in.
- **A Partner tab** in the settings of an org that's a partner: its link, its default plugin, its
  customers counted, and what it earned.
- **A section of the org's page may be for some orgs only:** `when`, on an `orgSettings` resource,
  names the Action that says.
- **`aggregateTenants`** (`pairz/stores/postgres`): one grouped question to many tenants of a schema
  at once, each answered apart, for an app's own totals.

### Changed

- **What was used moves onto events, once,** the first time a store opens with this release: each
  document of `usage` becomes a `usage.moved` event with its own date, in one transaction. Each
  day's count, cost and price must come to what they were, or nothing changes and the app doesn't
  start, with the day named. No Processor hears those events. 200,000 uses took about 6 seconds on
  SQLite, and 300,000 about 34 on a busy PostgreSQL. **Back up first:** an earlier release opened on
  the store afterwards finds no usage.
- **Stopped work says how it ended.** Work stopped with `ctx.cancel` (a chat's Stop) hears it on
  `ctx.signal`, writes nothing more, starts no other Action, and has a second to end. Its calls now
  end on record as `action.failed` with code `cancelled`, with what they had used.
- **A model call cut short is accounted for.** Anthropic and Gemini say what was used so far, and
  that's charged. A call that fails, or is stopped, before its provider said leaves an entry marked
  `failed`, with no quantities and no charge.
- **Billing:** what's left of an org's credits and budget follows its saved events
  (`billing.charged`, a Processor), a few milliseconds behind them. A correction gives credit back.
- Usage rolls up by plugin too (`tags.plugin`), so closed days are closed again once, by the next
  `usage.close`. Entries of type `plugin` are a category, `plugins`.
- A Processor's failure (`processor.failed`, `processor.retried`) joins the log as every event does,
  so a rule may be for it.
- **At zero, everything that costs money stops** (`@pairz/billing`), whatever its price: summaries,
  memory notes, transcription and embeddings too.
  - Summaries wait and messages stay whole. The first message there's credit for has them written,
    each once.
  - Memory notes wait, and are written with the next message or a timer. `recall` goes by words.
  - A voice message is sent without its text, and says why.
  - What was finished at zero is owed, and the next credits pay it, as before.
- **A summarizer that fails halfway** keeps the lines it wrote, so trying again doesn't pay for them
  twice.
- **Work an event started doesn't read its person's Personal space,** whoever's agent it is.
- **What breaks for apps:** a routine's `text` and `agent` are optional in `routine.list` and its
  events, since it may call a tool or run another routine instead. A run's `outcome` may also be
  `running`, `done`, `waiting` or `refused`, and a run is written as it starts, then as it ended, so
  `routineRun.created` no longer says how it went: listen to `routineRun.updated`.
- **Work an event started uses no person's own app** (`mcpClient`). Whoever moves a card starts a
  routine that runs as its maker, so it could use the maker's sign-ins. It now has only the
  integrations with one account shared with the space, and those nobody signs in to. A routine that
  an event starts can't be set up with a tool of anyone's own, and one that has it fails and says
  so. Install the integration with one account for the space (`mode: "space"`) to use it there.
  `routine.tools { event: true }` lists what one may call.
- **A space's first channel is with whoever answers its new chats,** until someone writes in it. A
  channel opened while its space had no agent is answered once it has one.
- **An agent's prompt names only the agents who work where the chat is.** One that spoke in it and
  has left the space since isn't listed as there.
- A space's agents are listed with all of the app's before those people made.
- **An agent of the org's team joins every space, or leaves them, in one write.** The log has a
  `member.created` or `member.deleted` for each space, as before, and no `member.set` or
  `member.remove` call.
- **A payment's `amount` is what was paid**, after its coupon and before tax. A plan's was its price
  before the coupon. Payments kept before stay as they were.
- **A bank's inquiry about a charge takes no credits back.** It used to, for good. They go when the
  money does.
- **What's refunded and disputed is taken back once,** in any order, and never more than was paid. A
  charge refunded to end an inquiry takes its credits back: it took none.
- An org a partner brought isn't sold a plan by a Stripe seller in another currency with no `rate`,
  as no org was sold credits: its partner's share is in dollars.
- **Currencies with no cents, or with thousandths,** are counted as Stripe counts them. A payment of
  1000 yen was kept as 10.
- **A routine that others start does no more for its maker than they asked for.** A run its maker
  didn't start, or of a routine someone else changed since, goes without the maker's Personal space
  and own connected apps, as one an event starts does. Its page says so. An approval answered later,
  a hand-over and the end of a job keep to the same.
- **A card's words never become a command.** An input of a tool may be `literal`: a routine can't
  fill it from a card (`{card.title}`). The terminal's, a job's and the browser's own are.
- **Another version of a plugin also asks before** its routines start more often or on more, or an
  integration goes from each person's account to one for everyone (`plugin.get`'s `asks.starts`).
- **No space of a new org starts with nobody to answer** (`@pairz/plugins`). Where a partner's
  plugin is only for a space, the app's own default is installed for the whole org beside it.

### Fixed

- **On PostgreSQL, transactions held open run one after another,** as they do on every other store.
  In a runtime with no collection in memory (`durable: false`), such as a directory's, two begun at
  the same moment could both pass a check only one may pass: an org made a partner twice.
- **PostgreSQL loses no update to one made at the same moment.** An update no single statement makes
  (`$setOnInsert`, `$min`, `$max`, `$mul`, a nested path such as `"by.day"`) read the document,
  changed it and wrote it back with nothing held: of two at once, one could be lost. It now locks
  what it reads until it commits, in the order other updates lock in. Updates made in one statement
  are as they were.
- **A yes for once isn't asked again** when the run it let was cut short and starts over.
- **An ask that's taken back stays on the record**, answered no, instead of being deleted while
  something was still waiting for it.
- **Dropping the org's changes to one of the app's agents** (`agent.reset`) no longer takes the
  agent out of the spaces it works in.
- **A pasted key that can't be one is refused before it's sent,** without repeating it. One copied
  with a line break failed with the key in the error.
- **What a use cost is told to platform staff alone, however it's asked.** `usage.org`,
  `usage.activity` and the `usage.totals` query took `cost`, `costs`, `saved` and `rated` to group
  by or to filter on, from anyone: the key was the cost, or how many matched said it. They're
  refused now to whoever sees only prices. Prices, and `saved.price`, are as they were.
- **A use's time is kept in UTC** (`ctx.use`'s `at`), and one that's no time is refused. Another
  clock's offset counted it on the wrong day.
- **A page written to be slow no longer holds the process.** `read_page` took 9 seconds over 100 kB
  of `<`, and 4 times that for each doubling, with nothing else running meanwhile, `timeout`
  included. It now goes over a page once: about a second at most for 2 MB.
- **`read_page` keeps what follows a plain `<`** ("if a < b" lost its text up to the next `>`), and
  reads accented letters written as names (`&ccedil;`).
- **PostgreSQL: commits at the same moment no longer deadlock** on the positions they save.
- **The events that start routines show in the app's words.** Their titles, and what plugins say of
  themselves (descriptions, first words, prices' titles), go through `sayText`: an app gives them in
  another language as `"text.A card changes": "Um card muda"`.

### What breaks for apps

- `usage.record` and `ctx.record("usage", …)` are gone: say
  `use(ctx, { type, subject, quantities })` (from `pairz/features/usage/contract`), or `ctx.use`.
  Nothing writes `usage`.
- `meter` is `type`: in entries, in `usage.totals`' filters and `by`, in `usage.quote`'s input, in a
  `modelUse` listener's `use` and `may`, and in the attributes of the `pairz.usage.cost` and
  `pairz.usage.price` metrics. Update the queries of dashboards.
- `usage.rerate` is gone: new rates apply to new uses, and `usage.correct` puts one right. A
  document's `kind: "adjustment"` and `adjusts` are an entry's `corrects`.
- The `usage` resource's `spent`, and `billing.spent`, are gone: a Processor hears events with
  usage.
- `usage` takes no indexes: an app that adds one (`collections: { usage: { indexes } }`) doesn't
  start until it's removed. SQL that read its rows in `nodes` finds none: read `events.usage`.
- An entry's `_id` is `<event>#<n>`, and `usage:<old id>#0` for one that moved.
- `usage` in a Processor's `where` is what the event used, no longer a field of its data by that
  name.
- New event types: `job.used`, `usage.moved` and `usage.corrected`. The types `job.*` and
  `usage.moved` are the runtime's.
- `failed` entries are listed by `usage.list` and heard by `modelUse` listeners (`failed: true`, no
  quantities). Totals don't count them as uses.
- A conversation's upkeep (summaries, memory notes, transcription) now names its agent
  (`tags.agent`) when one's at work. Filter on `tags.purpose` to tell it apart.
- Agents in a space are offered one more tool, `update_board`, which counts towards
  `toolSearch.above`.
- `free` is gone from the `billing` resource, and nothing replaces it: take it out.
- The `spending` resource's check is told `{ type, subject, tags }` instead of `{ purpose }`, which
  is `tags.purpose` now. It's asked before `embeddings` and `transcription` too, as are the
  `modelUse` listeners' `may` for embeddings.
- `chat.send` no longer fails with `transcription_failed` when the org can't spend.
- Days of usage are rolled up again at the next `usage.close`; until then totals read the events.
- An agent or a routine that uses an integration's tool without `readOnlyHint` now stops for a yes
  the first time. "Yes, for this routine" or "Always" lets it go on by itself.
- A skill in a list may have the source `"org"`, so a screen of yours that shows sources needs a
  word for it. An agent's `default: false` now keeps it out of new spaces even when no other agent
  is a default. With `@pairz/plugins`, a page's welcome gains its step: take it away with
  `welcome: { plugins: null }`.
- `App` (`@pairz/plugins/contract`, what `check` takes) has `kept`, the tools no agent from outside
  may have: an app that writes one by hand, rather than with `appOf`, adds it.
- `/join/…` is now the directory's, where an app with many orgs is served. A stand-in for the
  directory passed to `directoryMember` needs `query` as well as `call` and `describe`.
- Subscribe the Stripe webhook to two more events, `charge.dispute.funds_withdrawn` and
  `charge.dispute.funds_reinstated`, and let each seller's restricted key read checkout sessions and
  invoices. Without that, a refund answers 500 and Stripe sends it again for days.
- Stop recording plans' refunds by hand: they would count twice.
- An API key can't make, change or schedule a routine: a person does, signed in.
- `agreed`, `hashes` and `said` of a `pluginInstall` are private: a query doesn't answer them.
  `plugin.get` says what it charges.

## 1.0.0-rc.119 — 2026-12-23

### Added

- **Integrations.** An app can be installed for just you, for a space, or for the whole org, and
  each one has one status everywhere it shows: ready, needs setup, or needs you to connect. The same
  list shows in Profile → Toolbox → Integrations, in a space's Toolbox, and in the org's settings.
  Only people who manage a space or org can install, set up or remove apps there. Apps that need no
  sign-in connect without a stand-in connection, and a client secret stays out of the record. Above
  the message box, "Can use N" lists what the agents can use, and anything that needs you comes
  first.
- **Settings and Toolbox.** Profile has tabs, with Toolbox holding Computers, Environments,
  Integrations and Skills. Items such as a computer or an app open on their own screen with Back to
  their list, and the address survives a reload. There's an All channels page, and a light/dark
  choice. The menus are in Portuguese too.
- **A new space starts with its channel.** A shared space gets the app's starter channel (for
  example "general", set by chat settings' `starter`) as soon as it's made, ready to type in.
- **Files and Apps in a space.** Files lists every file sent in the space and opens the message it
  came with. Apps has one row per preview, named by its job. Messages have their own addresses
  (`#m-<id>`).
- **Several computers in a space.** They're listed, and each opens as its own item with Back to the
  list. With just one, it opens in place.

### Fixed

- **Agent turns no longer stall until someone writes.** When an agent asked another without waiting,
  the answer, and the report of any job that answer started, went to nobody, so the asking agent was
  never woken. They now go back to whoever asked, one step at a time up the chain, so two agents
  still can't keep answering each other.
- **Toolbox no longer opens blank** on a space page.
- **Editing an app's settings is safe.** If a changed address is refused, the old settings are kept.
  Switching an app to "no sign-in" drops its Client ID, secret and setup, and signs people out only
  once the new address checks out.

## 1.0.0-rc.118 — 2026-12-22

### Changed

- **An agent works for whoever's message started its turn, in any space.** Asked by Ana in a shared
  space, her run also reads her own Personal space (read only; never through an API key; Bob's runs
  only ever read Bob's). Posting what it draws from there asks no yes. A post drawing on another
  space the readers can't see still asks. Her Personal-space memories, and results from her own apps
  that aren't shared with the space, reach the agent under a note saying they're hers: use them for
  her request, and share what her request calls for. A note, not a gate. Conversations shared with
  an outside contact still don't reach her Personal space.

### Fixed

- **Answers after a job reach who asked.** When an asked agent finishes its work through a job, the
  result goes back to the original ask, even after a progress note closed the wait; a lost job ends
  the wait with an "outcome unknown" line instead of hanging.
- **Word along the way doesn't start a second run.** A message to an agent that's already working,
  or a progress note, no longer spawns a duplicate run of it.
- **A shell per thread.** Each agent gets its own terminal per thread (a subthread has its own), and
  a busy shell refuses new input that doesn't name its command.
- **A copy reads its lead's brief as its lead's.** A brief handed to a subthread copy no longer
  reads as "You → yourself", so the copy doesn't redo or misread it.

## 1.0.0-rc.117 — 2026-12-22

### Added

- **Edit an app's settings.** Connected tools cards have "Edit settings": change the server address,
  Client ID or secret. The saved secret is never shown; leaving it empty keeps it. Changing the
  address or the client signs everyone out of that app until they sign in again.
- **Remove an app.** "Remove app" (confirmed) deletes the app's address, its saved client and every
  sign-in to it. "Disconnect" now says what it does: signs you out and keeps the settings. Only the
  person who added the app, or a manager of its space, can edit or remove it.

### Fixed

- **No more "Connected" without a sign-in.** A server that lists its tools before anyone signs in
  but offers a sign-in (Google Workspace's Gmail MCP) now starts the sign-in on Connect, as does any
  connection given a Client ID. A call the server refuses for want of a sign-in turns the card to
  "Sign in again", which also repairs connections saved wrongly before.

## 1.0.0-rc.116 — 2026-12-22

### Fixed

- **Signing in again with your own OAuth client.** rc.114 let a person give a Client ID and secret
  for an app that registers no clients (Google Workspace's MCP servers), but only the first sign-in
  used them: "Sign in again" and "Finish sign-in" (`mcp.authorize`) started without them and failed
  ("registers no clients by itself"). They now use the client the server was added with.

## 1.0.0-rc.115 — 2026-12-22

### Fixed

- **Signing in to Google Workspace's MCP servers.** Their resource metadata names the authorization
  server `https://accounts.google.com/`, and Google's own metadata names itself
  `https://accounts.google.com`. The client compared the two as text and refused the sign-in ("The
  authorization server's metadata names another"). It now compares them as URLs: the same address
  written two ways is one issuer, and metadata naming a different one is still refused.

## 1.0.0-rc.114 — 2026-12-22

### Added

- **Connect with your own OAuth client.** Some apps register no clients by themselves, neither
  dynamically nor from a client metadata document (Google Workspace's MCP servers among them). The
  Connect dialog (Settings and a space's Tools) has an "Advanced: your own OAuth client" fold for
  sign-in connections: the redirect URI to register with the app (with a copy button), a Client ID
  and a Client secret. The secret is sent once to `mcp.connect` and never shown again. When an app
  says it registers no clients, the fold opens by itself and says what to do. `mcp.here` returns
  `callback`, the redirect URI.

## 1.0.0-rc.113 — 2026-12-22

### Changed

- **The models catalog is models.dev's of 2026-12-22.** It adds Claude Opus 5.6 and Sonnet 5.6 and
  GPT-6.3 Astra, at their predecessors' prices, so apps can name them and their uses are priced.
  Gemini 3.8 Flash, Gemini 4 Carbon and Gemini 4 Argon now cost what Google charges since its price
  change (twice what they did). Models models.dev no longer lists are gone from it (Groq's Llama 3.3
  70B among them): an app that still names one prices it with a `cost` resource.
- **The computer program says why a lasting drop keeps it away.** rc.111 logged why a connection was
  lost; a retry now also logs its cause when it differs from the last one said ("still reconnecting
  (<why>), attempt N…"): one line per new cause, not one per attempt.

## 1.0.0-rc.112 — 2026-12-22

### Added

- **Connected tools screens.** `mcpClient` has its own pages in the web kit: a "Connected tools" tab
  in Settings (the person's own apps, in every space) and a "Tools" tab in each space (its shared
  apps and the person's own). Connect from the catalog or by address, with a sign-in or an API key;
  see each app's tools, read-only or "can change things · asks first"; switch a tool off; sign in
  again when a sign-in ended; disconnect, which deletes its credentials. Light, dark and phone
  layouts. One request loads a screen: `mcp.here { space? }`, with no token or secret in it.
- **Shared connections (service accounts).** A space's managers connect a team or bot account for
  everyone there (`mcp.connect { …, shared: true }`, or `mcp.set { shared }`). Everyone's turns in
  that space use it, as that account, and only there. Never the org's catalog servers nor a personal
  one.
- `mcpClient.loopback`: reach an MCP server on `localhost`/`127.0.0.1`/`[::1]` over HTTP, for local
  tests only. Off, only public HTTPS addresses.
- `scripts/plain-mcp-server.ts`: an MCP test server with no sign-in (an API key per caller; three
  read-only tools and one that changes things).

### Fixed

- **A person's MCP sign-in stays theirs.** An unshared connection is used only on turns its owner
  started, resumed turns included: in a shared space, another member's turn (or a reply that resumes
  it) no longer reaches someone else's connection. rc.111 let it.
- A sign-in about to expire renews by itself; one the server ended, or that can't renew, says why
  (`reason`: `revoked` or `expired_no_refresh`, with a `problem` to show) and asks to reconnect.

## 1.0.0-rc.111 — 2026-12-19

### Fixed

- **A page no longer bundles Code Mode's sandbox.** Since rc.109, chat's contract, which every page
  with chat's front end loads, reached `run_code`'s runner for its limits, so every app's browser
  bundle carried QuickJS's chunks (5 files, about 52 KB, never fetched; one of them the
  `module-asyncify` chunk behind rc.109's blank page). Code Mode's limits are in a file of their
  own, and QuickJS is the server's alone. A test bundles a page with chat's front end and checks.

### Changed

- **The computer program says why a connection dropped.** It logs the error that ended it (a
  socket's close code and reason, when there is one), once per drop, and a pool VM's connection says
  when it's back. It reconnects as before: from 250 ms, doubling, 30 s at most. On cloud computers
  whose VMs keep their serial port's output, a drop can be traced after the VM is gone.

## 1.0.0-rc.110 — 2026-12-19

A hotfix: on Node, a bundled page could load the wrong file and stay blank.

### Fixed

- **`bundle` (`pairz/web/node`) names the page's own entry.** It took the first of esbuild's outputs
  with an entry point, but each module the page imports lazily is one too. With rc.109, Code Mode's
  QuickJS came first in Compass's bundle: `code.json` named its `module-asyncify` chunk, and every
  page stayed blank. It now takes the output made from the entry itself.

## 1.0.0-rc.109 — 2026-12-19

### Added

- **MCP servers by catalog, each person on their own sign-in.** An org's admins list MCP servers
  (address, the tools allowed, the client id to sign in with); a space turns each on as `allowed`,
  `approval` (the default) or `off`. Every person connects with their own account: an agent uses the
  sign-in of whom it works for (a routine, its owner's), never another's. A tool switched off
  (`toolsOff`) is neither offered nor callable. Connections made before keep working as "existing"
  until approved or removed.
- **Tool search across every tool.** Past 16 tools, an agent gets its always-loaded tools plus
  `search_tools` and `call_tool`: it finds the rest by name, description and inputs (BM25, top 5),
  and calls them with the same permissions, approvals and pauses as a direct call. Tools switched
  off or on someone else's connection are never found. A connection now loads up to 500 tools (was
  64); tools a server lists but a connection doesn't load are counted and said once. Live on GPT-6.1
  Terra with 81 Linear tools: 8/8 unnamed tools found and used, tool definitions ~3,000 tokens a
  turn instead of ~28,800 (−89.5%). Settings: `chat.toolSearch.above`, `.always`.
- **Code Mode (`run_code`).** Beside search, an agent can run JavaScript that calls tools marked
  `code: true`, in a fresh QuickJS sandbox (64 MB, 2 min by default or `chat.toolSearch.codeMs` from
  5 s to 10 min, at most 50 calls; no network, files, environment or imports). Each inner call is
  its own step in "Show work"; a tool that would need a person (a yes, a question, a sign-in) fails
  at once; Stop ends the run. Off with `chat.toolSearch.code: false`, or `PAIRZ_RUN_CODE=off` in the
  server's environment (read every turn).

### Known gaps

- Tool search and Code Mode were checked live on GPT-6.1 Terra only; Anthropic's adapter and
  engine-run agents (Claude Code, Codex, Cursor) weren't run live.

## 1.0.0-rc.108 — 2026-12-18

A hotfix for agents that send each other work. An agent in the main conversation is told that what
it answers there stays there, unread by the agents it sent work to, and how to reach them; and a job
notice an agent's window no longer shows wakes it no more.

### Fixed

- **An agent in the main conversation knows where it is.** With `send_message`, its `system` says
  its answers stay in the conversation, that an agent working in a subthread or another conversation
  doesn't see them, and that it reaches one with `send_message` and the place's id. In Compass, a
  lead's reply to a helper's report went in the channel, as if the helper read it, and the helper
  never got its changes. The line is the same every turn, so the provider's cache keeps it (it
  changes once, with this release).
- **A notice older than an agent's window starts no turn.** A notification's turn (a reply to what
  an agent sent without waiting, or a job's end) doesn't run when its prompt wouldn't show the reply
  that woke it. A run of many steps pushed its first job notices out of the window, and each woke
  its agent once the run ended, with nothing new to read; the notices the window shows still wake
  it, once, together. An answer an agent gave in a space it handed work to, which comes back home as
  its own, counts as read like any reply, so it still wakes it.

## 1.0.0-rc.107 — 2026-12-18

Agents see the subthreads in their conversation and go back to them, and an agent can send itself
work in another thread of it, several at once. Nothing an agent was already sent changes: its prompt
only grows, so the provider's cache keeps it. In the web chat, threads open by their address, in one
lane with the way back, replies inside a thread open threads of their own, and a channel lists all
its threads. And an agent can put a file it sent into the chat on a computer.

### Added

- **Agents see subthreads.**
  - A message an agent opened a subthread with says which in other agents' prompts
    (`[subthread <id>]`), and the send's result says it too.
  - A subthread a person opens later, by replying under a message, shows in agents' prompts where
    that reply came, as who started it (`[in subthread <id> "…"] ana started this subthread.`): the
    message it hangs from stays as they were sent it, and what's said there stays there. The message
    records the reply (`firstReply`), in the reply's own commit.
  - Replies written in a subthread say its id: `[in subthread <id> "…"]`.
  - `list_conversations` lists the conversation's subthreads first, at every depth, each with what
    it hangs from and the subthreads it's inside (forks aren't among them).
- **Agents go back to subthreads.** `send_message` with a subthread's id as `thread` says something
  there, as `in: "subthread"` would, to anyone in the space; who it's for answers there, and the
  reply comes back.
- **An agent may send itself work in another thread of its conversation**: a subthread, new or there
  already, or a thread its subthread hangs from (`in: "parent"`, or its id). Runs are by thread and
  agent, and one waiting on replies holds none, so another run of it takes the work on there, with
  the conversation so far; several sent in one step run in parallel, and each answer comes back to
  it. Both runs read the message as sent to them (`You → yourself: …`). A run in a subthread an
  agent opened inherits the conversation up to the step that opened it, not that step: what it reads
  doesn't depend on when the step committed. Where it runs already, an agent still can't message
  itself.
- **Web chat: threads by address, one lane, nested replies.**
  - The open thread is in the channel page's address (`?thread=<message>:sub`): a reload or a shared
    link opens it, and Back closes it.
  - One lane, with breadcrumbs (`#launch › first words › nested`); opening a nested thread replaces
    the lane's content. The thread page has the same breadcrumbs in its banner.
  - Messages inside a thread have "Reply in thread" and reply counts; a nested thread's messages
    stay in it (they used to stream into the lane, then vanish).
  - The thread's message shows who's writing before the first reply.
- **Web chat: a channel's Threads.** A button in the channel header lists every thread in it, at any
  depth, latest activity first: each by its name or the first words of the message it hangs from, a
  nested one with the threads it's inside, with its replies and when. One opens in the lane; on a
  thread's page, as a page. The list and the staff notes take turns in the lane. It reads
  `thread.recent` with `under`, which now lists subthreads at every depth (`Listed`: `root`,
  `path`).

### Changed

- **`chat.move` refuses a subthread on its own** (`invalid`): it goes wherever its conversation
  goes, as staff notes do. The web chat no longer offers Rename or Move for one; a thread page's
  title is the thread's title, else the first words of the message it hangs from.
- **Web words:** `chat.threadTrail` and `chat.alsoSendToThread` are new; `chat.threadIn` and
  `chat.openParent` are gone (nothing uses them). An app that overrode them can drop the override.

### Fixed

- **An agent can put a file it sent into the chat on a computer.** `send_file` now tells the agent
  the file's id, and the agent's own message with files shows each one's
  (`[sent: report.pdf, id
  …]`), as `save_file` takes it: a file goes from one computer to another
  through the chat. Before, the agent had no id to give for a file it had sent. Files sent before
  show theirs too.
- **Questions from agents working in a subthread wait for the turn to end**, as the channel's own
  do, and a question shows once with a thread open, in the thread.
- **A thread page under an archived channel says so**, with Restore.
- **A subthread page doesn't badge the messages it inherited** as written in a side thread.
- **Postgres: runtimes starting together make their schema's indexes once.** Stores sharing a pool
  wait on the one making them, and an index another process made at the same moment (Postgres
  answers with a duplicate in its catalog, `pg_class_relname_nsp_index`) counts as made. rc.106's
  first start on Compass hit this once.

### Upgrading

- `chat.upgradeFirstReplies` runs once as the owner first starts with rc.107 (one of chat's
  `upgrades`): each message a person opened a subthread under before gets the reply that opened it.
  Operators can call it (`POST /maintenance/actions/chat.upgradeFirstReplies`, `dryRun` to see
  first).
- Prompts change once, where they now say subthreads' ids: each agent's prompt cache is written
  again once after the upgrade, as with any release that changes a tool's description.

## 1.0.0-rc.106 — 2026-12-18

One mechanism for everything that comes back to an agent. Tools are actions, and every call is on
the record. Whatever comes back (a reply, a person's answer, a job's end) is a message replying to
what was sent. Replies that land while an agent works are taken in together, once.

### Changed

- **Replies that come while an agent works are taken in together, once.**
  - rc.105 woke an agent once per `notify` reply. Two agents notifying each other woke each other
    turn after turn, each round in a new subthread.
  - Now a turn takes in every reply and notification waiting for it in its place, and a wake for
    something already taken in exits.
  - A turn woken by a notification answers nobody. A person's message always gets its own turn,
    which answers them.
- **Everything that comes back is a reply.**
  - Another agent's answer, a person's reply or yes, a hand-over's result and a job's end are each a
    message replying to what was sent (`replyTo`). Every writer of a message delivers it in its own
    commit (`deliver()`), so a reply costs no processor run.
  - The last reply to an `await` send resumes the turn once.
  - A reply to a `notify` send wakes the agent at home.
  - The `call` record is gone. `chat.upgradeCalls` migrates open calls (see Upgrading).
- **Every tool call and every step's model call is on the record.**
  - Tool calls run as `chat.tool` and model calls as `chat.step`, both recorded actions.
  - A retried turn answers them from the log: the model isn't asked twice, and a tool that returned
    never runs again.
  - The model's `state` (thinking, reasoning, engine sessions) stays off the log, as before.
  - `intent` is gone. `chat.upgradeIntents` commits open intents as their steps.
  - The MCP server's `tools/call` is recorded, with its input checked first. `mcp.public` calls stay
    unrecorded, so anonymous callers can't fill the log.
- **Everything a run sends goes through one action, `chat.post`.** Messages, questions and
  hand-overs all go through it, and the hop limit is checked there, and only there.
- **Agents talk in the conversation by default, channels included.**
  - A subthread opens only with `in: "subthread"`.
  - In a subthread, the agent's prompt says so: the thread it hangs from, the message that opened
    it, and a marker where it starts.
  - Replies written elsewhere are labelled `[in subthread "…"]`, `[in the main conversation]` or
    `[in another conversation "…"]`.
- **Stop:**
  - clears what a turn waits on;
  - answers it "(stopped)";
  - stops its computer jobs and interrupts its terminal commands;
  - returns `{ stopped, runs }`.

  Replies to a stopped turn start nothing.
- **A job's end is a system notice at home,** replying to the call that started it, and noted in the
  thread. The `jobWatch` record is gone; `computer.upgradeJobs` migrates open jobs.

### Added

- **Upgrades that run before anything else.** A feature names its one-time data migrations in
  `upgrades`, in order. The owner runs each pending one to completion as it starts, before any
  processor, timer or request, and records it in `sys.upgrades`, so it runs once per store. One that
  fails stops the app from starting (`upgrade_failed`), naming it and its error, so nothing runs on
  half-migrated data.
- **`send_message`'s `in: "parent"`:** from a subthread, posts in the thread it hangs from. It's
  refused anywhere else.
- **A terminal command still running when its call answers** comes back as a notice when it ends,
  with how it ended, its exit code and the end of its output.
  - There's no notice if the agent saw the end itself.
  - The computer program's new `computer.terminal.wait` does the waiting. Older programs poll by
    `commandId`, as before.
- **Retention for calls' input and result.**
  - An action's `retain` (`"30d"`, an hour at least; `false` keeps it for good), or
    `createRuntime({ retain })` for the rest, sets how long the record keeps what calls were given
    and answered.
  - The owner sweeps at start and hourly (`retainSweep`), 500 events a commit, using a new
    `events_action` index. The index is built only when something retains; on PostgreSQL it's built
    concurrently, and rebuilt if left invalid.
  - Events stay, marked `dropped: true`, and errors stay. Blobs aren't collected.
- **`deno task bench` counts per exchange:** model calls, writes, events, processor runs and bytes,
  with `--compare` against a baseline (`docs/plans/perf/`).

### Fixed

- **A "yes, this once" is used once, by the call that asked.** Two identical calls each need their
  own yes, and a double-clicked yes makes one grant: `chat.approve` answers an ask only while it's
  pending.
- **No card is left to answer after its turn fails or is stopped.**
- **Notify replies past `maxHops` wake nobody,** as in rc.105.

### Breaking

- **`ctx.ask` and `ctx.answer` are removed.** A tool asks with chat's `question()` (or `ask()` for a
  yes). The call runs again as `<callId>:again` once answered, before the model goes on.
- **The `call` collection and the `Call` type are removed** from chat's contract. The `call`,
  `jobWatch` and `intent` collections stay declared only for their migrations, until the next
  release.
- **`chat.stop` returns `{ stopped, runs }`.**
- **Notification turns' ids end in `:notified`** (they were `:settled`).
- **`send_message` no longer suggests subthreads in channels;** see above.

### Upgrading

- **The first start runs chat's and computers' upgrades** (`chat.upgradeIntents`,
  `chat.upgradeCalls`, `computer.upgradeJobs`) before serving anything. They need nothing from you.
  - Turns waiting on replies keep waiting, and replies that came in meanwhile are checked off.
  - Notify and job wakes rc.105 still owed are sent.
- **It also builds chat's new `message` index on `home.thread`.** On PostgreSQL that's a
  `CREATE INDEX` on `nodes`, which holds the schema's writes while it runs, once.
- **Unused rc.105 "yes, this once" grants are not taken by turns;** the person is asked again.

## 1.0.0-rc.105 — 2026-12-17

### Fixed

- **Stop and the last reply no longer race.** Stop silences a turn's calls before anything else, so
  a reply that lands at the same moment wakes nobody. A turn that was waiting on replies counts as
  stopped even when its last reply has just come in: it's answered "(stopped)" instead of being left
  neither stopped nor resumed. A turn restarted after it was answered or silenced exits.
- **Stop ends only the work the stopped turn started.** Recursive Stop now follows only the child
  turns the stopped turn started that still owe it an answer, and cancels them by their exact run
  (the runtime's cancel takes an `event`), so another turn running in the same thread is left alone.
  Child turns still queued are answered "(stopped)" and never run.
- **A failing engine no longer fills the computer's memory.** A process opened for a prompt that
  fails now closes right away, instead of staying open 30 minutes while each retry opened another. A
  computer keeps at most 8 engine sessions open (`maxSessions`), closing the one idle longest when
  it needs room, never one in the middle of a prompt. Cursor's "Additional usage is off for your
  team" is now a plan limit (`limit`), so the person is told their plan is out of usage.

## 1.0.0-rc.104 — 2026-12-17

### Changed

- **One call record for everything a turn waits on.** A message an agent sends (`send_message`), a
  background job it starts and a question its tools ask a person (an approval) are each a `call`:
  the turn that made it, its mode (`await` or `notify`), who still owes an answer, and where the
  result goes. A turn that awaits resumes once, when everything it waits on has answered, as whom it
  worked for (staff, key limits, routine kept). With `waitForReply: false` (notify), the answer
  comes back to the thread the agent asked from and wakes its turn once, in another chat or space
  too. `collections/wait.ts` is gone; turns still parked on an old wait record start a fresh turn
  when answered.
- **Background jobs on the call record.** A job's id comes from the call that started it, so a
  retried start runs nothing twice; after a restart, a start whose job is gone says "unknown" and
  starts nothing. A job that ends tells its agent in the chat, as the system, once.

### Fixed

- **A conversation whose folded work has a tool's own View opens again.** rc.103's "Show work" fold
  showed each step's tool View (a computer's step, say) as the page drew the fold, after the
  message's View had returned; the runtime refuses that, and the whole page went blank. The
  message's View shows them in its body now (`features/chat/tests/work-web.test.tsx` holds the
  test's `show` to the runtime's rule).
- **Stop takes back what a turn started.** Stop cancels the stopped turn's running jobs (without
  waking anyone) and removes its unanswered approval cards, so a yes given after Stop runs nothing.
  Jobs from finished turns and kept servers go on.

## 1.0.0-rc.103 — 2026-12-17

### Added

- **An agent's work folds under its answer.** In the chat web, a finished turn's steps (tool calls
  and their results) fold under one "Show work (N steps, T s)" line on its answer, which opens the
  full view; while a turn goes on, one "Working… (step N)" row stands in for them, and a stopped
  turn says "Work (N steps, …)". Messages people send meanwhile stay in view (`features/chat`,
  `lib/work.ts`).
- **Settings with tabs.** `userMenu` entries marked as tabs show under `/settings` (Profile, Your
  AI, Notifications, Computers; `/settings/<key>`), and the account menu says Settings in their
  place. An unknown tab opens Profile (`features/web-shell`).
- **People talk without an agent.** "No agent" on a message (`chat.send` with `agents: false`) sends
  it to the people only; a thread can be made people-only (`chat.answering`, `peopleOnly`), where
  agents answer only when @named; and a message @naming only people goes to them, not to an agent.
  pt-BR words for all three.

### Fixed

- A customer or contact whose message came with "No agent" crashed `chat.send`; "No agent" is a
  member's choice, and a contact's message goes where a contact's goes. Readers and contacts can't
  make a thread people-only.

## 1.0.0-rc.102 — 2026-12-17

### Fixed

- **A turn has a home: an answer from a subthread or a new thread starts the asker's next turn where
  it asked.** An agent that asked another in a side thread (a subthread, or a new thread) and didn't
  wait had its next turn start in that side thread when the answer came, so its final answer landed
  where the person wasn't looking. Now the answer is delivered to the thread the question was asked
  from (`lib/delivery.ts`), and the asker sees it there.
- **Stop ends a turn and what it started, not every subthread.** Stop in a chat stopped every turn
  in its subthreads and new threads, the same agent's included, even one the person had opened and
  was working in themselves. Now Stop ends the chat's turn and only the side threads that turn
  started with a message still awaiting a reply; a person's own subthread, and threads started by
  turns already over, go on (`actions/chat.stop.ts`).

## 1.0.0-rc.101 — 2026-12-15

### Changed

What an existing app sees change, with no change of its own: its record's actors rewritten in place
as the owner starts (back up first: this release is forward-only), smaller actors, and stricter
answers where the old rules stopped looking.

- **An actor keeps the facts the rules read, worked out as it's made, never its past: its size no
  longer grows with the work before it, and the actors on an app's record are rewritten as its owner
  starts.** 1.0.0-rc.100 capped how much of an actor's past was kept (8 steps of `via`, 6 of
  `for`'s), and the rules still walked what was left, each its own way and only so far. Now code
  acting as someone (`ctx.as`, `acting`) keeps who it came via (`via`) and whom it works for (`for`)
  as they are (kind, id, where, key, origin…, and whose work theirs was), and works out once who
  works on the principal's behalf (`behalf`: the nearest that is anyone but a person, a contact or
  the system, or works `for` someone, else a key or what set it going; `null`, the person's own
  work). The rules read fields: `onBehalf`, `principalOf`, `personOf`, a new `behalfOf`, chat's
  `originOf`, and the spaces feature's `elevate`, which reads `behalfOf` to find the agent at work.
  An agent's actor is as large on its hundredth job in a row as on its first (under 2 KB, where it
  was 7 MB after 11). `behalf`, `principal` and `root` are fields Pairz sets: an app never does.

  The owner holds a job's code to its job by `root`, a digest of the job's actor, instead of finding
  the job's actor in `via`. Every actor code makes inside a job carries its job's `root`, and so
  does `ctx.actor` there: app code that stores or returns `ctx.actor` keeps it too (a digest,
  harmless). The owner takes it off what it keeps (the record, timers) and off the actor a job
  starts as. Trusted code could name another job's: it catches what wasn't made in the job, as
  before, and proves nothing more.

  As the owner starts, before anything runs as one, actors stored before are rewritten in place:
  each event's `actor` and a `processor.failed` event's `data.actor` (by the store,
  `Store.migrateActors`, a batch at a time), and `sys.timers`' `actor`. The store keeps the last
  event it looked at, so each start reads only the tenant's events after it, a range by seq, 5,000
  events a statement at most (none runs into the client's statement timeout, however few old actors
  the range holds): the first start reads the whole log once (on a log of 780k events with 1,900
  actors of several megabytes, each actor once); later ones, what was written since, an older
  owner's included. An actor that can't be made again stays as it was, refused as below, and the
  owner says how many.

  Answers that change, each where the old walk stopped short or read a kind:
  - Work an agent's code did as its person 5 or more steps down (`ctx.as()` of `ctx.as()`…, then as
    the person) was taken for the person's own (`inPerson`): now it never is.
  - The spaces feature found the agent at work along `via`, 8 steps in 1.0.0-rc.100: work that went
    on job after job (each a few steps, so within its job) and then called an Action on a grant's
    authority that a contact couldn't call, in a conversation shared with a contact, was let through
    once the agent was more than 8 steps back. Now it's refused, at any depth.
  - Whose work it is (`principalOf`) was undefined past 4 steps; now it's found at any depth.
  - Code that came via anyone but a person, a contact or the system works on the principal's behalf,
    as code via an agent did (`kind: "agent"`): stricter for any other kind (an app's own kinds;
    Pairz's `anonymous` and `public` callers; and its maintenance operator, `kind: "maintenance"`,
    whose writes through the maintenance API record it as `behalf`): code acting as a person from
    one is never the person's own. And for one that works `for` someone, of any kind.
  - Code acting on 9 or more times within one job is no longer refused.

  What a recorded actor holds changes: `via` and `for` hold no past, and say `behalf` (and whose
  work theirs was: `for`, or `principal`). An app that read an event's past through nested `via`s
  finds the event that caused it (`cause`) instead.

  Limits: the migration rewrites the record in place and can't be undone, and running 1.0.0-rc.100
  or older on the store after it is unsafe: an older owner reads migrated actors wrongly (a job's
  notice to a person reads as the person's own work). Back up the database first: this release is
  forward-only. An app's owner and its executors upgrade together: an older executor's work as
  someone else is refused by a new owner (it doesn't say its job), and a new executor's, in a job
  whose actor came via someone, by an older owner. Only the nearest who works on the principal's
  behalf is kept: an agent made from another without a conversation (`thread: undefined`) hides the
  earlier from the spaces feature. An actor stored before and not rewritten (a store of the app's
  own without `migrateActors`, which the owner warns of, or one that couldn't be made again) is
  never taken for a person's own work, nor for nobody's: `onBehalf` says it's done for someone,
  `principalOf` and `behalfOf` refuse it unless whom it works for says, and code acting from it is
  refused (`forbidden`). Tests: `runtime/tests/actor-past.test.ts` (every shape of actor Pairz
  makes, an agent working for nobody's included, checked against copies of the old walks; work 6 to
  20 steps down; the agent found 30 steps down; 24 jobs in a row at the same size; actors stored
  before refused, then migrated to the same answers, one of megabytes and one 1.0.0-rc.100 cut),
  `runtime/tests/actor-migration.test.ts` (the record's and timers' actors rewritten in memory,
  SQLite and Postgres, a second run changing nothing, an older owner's events after it rewritten at
  the next start; 2,000 random old shapes; one that can't be made again left, and the owner
  starting; a delivery stored before running as it did once migrated, refused without),
  `runtime/tests/authority.test.ts`, `features/spaces/tests/audience.test.ts` (a grant's Action 13
  steps down across jobs, 11 in one job, and from an agent working for nobody, in a contact's chat).

## 1.0.0-rc.100 — 2026-12-14

### Fixed

What an existing app sees change, with no change of its own: actors that stop growing, and a cloud
computer that wakes.

- **An actor keeps only so much of its past: an agent that waited on job after job doubled its actor
  each time, and stored it on every event.** Code acting as someone (`ctx.as`) kept the whole actor
  it acted from (`via`), and an agent's turn kept the whole of whom it works for (`for`), past
  included. When a job an agent watched ended, the computers feature told the agent's person in the
  agent's job, and the agent's next turn held that past twice: as its person's, and as its own. Each
  notice in a row doubled it: in one app, a conversation's actors went from 6 KB to 7 MB in 11 jobs,
  and the database stopped answering. `acting` now keeps 8 steps of who acted before, and 6 of the
  past of whom an actor acts for: everyone in them, as they were (kind, id, where, key, origin, whom
  they act for). The rules that decide read 5 steps at most (`onBehalf`, `principalOf`, chat's
  `originOf`), so none answers differently. The owner, which lets a job's code act only within its
  job, finds the job's actor as it's kept: where the chain is as long as it's kept, or with only the
  pasts of whom they act for cut; a shorter chain that leaves out whose job it was still isn't
  within it. Actors stored before keep their size; the next ones made from them are kept so. Tests:
  `runtime/tests/actor-past.test.ts` (10 jobs in a row for a person, a routine, a key and a contact,
  every rule answering as with the whole past; 30 jobs at the same size; a job whose actor is longer
  than what's kept, and one stored before, writing a few steps away from it),
  `runtime/tests/authority.test.ts`.

  Limits: code acting on 9 times within one job (`.as()` of `.as()`…, 3 at most in Pairz's features)
  leaves its job's actor out, and is refused. The spaces feature finds the agent at work (for a
  grant Action in a conversation shared with contacts) along `via`, now 8 steps: work that went on
  for more steps than that since the agent is let through as if no agent were at work. An app whose
  executors run apart from its owner upgrades the owner first: an old owner refuses a new executor's
  kept actors.
- **Work at a desk wakes its cloud computer when the app says it's asleep, whatever the desk last
  heard.** A desk could say its computer was online after it went (its `computer.gone` failed, or
  the app stopped without one), and only an offline desk was woken: every tool failed "isn't
  connected" and nothing woke it. A desk of a cloud computer marked `asleep` or `cold`
  (`computer.mark`) now wakes it first too, from an agent's tools and from a person's panel
  (`computer.work`, `computer.upload`). Test: `features/computers/tests/prepare.test.ts`.

## 1.0.0-rc.99 — 2026-12-10

### Changed

What an existing app sees change, with no change of its own, first: its check, a `Select`'s options,
and a detail page's date-times.

- **An app's Action that writes with `record: false` says why, or `pairz gen --check` fails: an app
  with one fails its check until it does.** Every business write is on the record; `record: false`
  is for reads and working state. So an Action of the app's own features whose file writes (a
  collection's `insertOne`, `updateOne`, `replaceOne`, `deleteOne`, their `Many` forms,
  `findOneAnd…`, `bulkWrite`, or a `transaction`) and says `record: false` gives its reason in a
  comment just above it, or after it on its line. `SURFACE.md` shows it on the Action's line
  (`· writes off the record: <reason>`), for review. Without one, `pairz gen` lists the files and
  says what to do, and `pairz gen --check` fails: **an app with such an Action fails its check**
  until it drops `record: false` (naming a secret field in `private` instead) or says why. The scan
  reads the Action's own file, as text: a write in a helper it imports isn't seen
  ([Writes off the record](docs/guides/the-compiler.md#writes-off-the-record)). Tests:
  `cli/tests/surface.test.ts`, `testing/compiler.test.ts`.
- **`Select placeholder` adds a first option of no value: an app that passed `placeholder` and its
  own empty option shows two.** `placeholder` did nothing on a `Select` before (a `<select>` has no
  placeholder); it's now `<option value="">` with its words, first, muted while it's the choice. An
  app that gave both (`placeholder="Choose…"` and `<option value="">Choose…</option>`) drops its own
  option. Test: `hosts/web/tests/toolkit-forms.test.tsx`.
- **`DetailList` shows a date-time with no zone as written: what a detail page says changes.**
  `2026-11-16 14:30:05` (a day-time, as `DateTimePicker` and `nowIn` write it) was read as an
  instant in the browser's zone and said in words ("3 hours ago", the date on hover); it's now its
  date and time as written ("Nov 16, 2026, 2:30:05 PM"), whatever the page's or the app's zone. A
  field that kept an instant without its zone now shows the clock time stored, not the reader's:
  write it with its zone (`toISOString()`). One with a zone (`…Z`, `-03:00`) is an instant, as
  before. The guide's
  [time zones: instants and day-times](docs/guides/the-web-toolkit.md#time-zones-instants-and-day-times)
  says which a field keeps (a record's own time is a day-time, so a changed zone setting never moves
  it), and how to convert between them (`nowIn`, `dateOfDayTime`). Test:
  `hosts/web/tests/time-zones.test.tsx`.
- **`ctx.disconnect` in a transaction ends the browsers once it commits, and none if it rolls
  back.** It threw in an atomic Action called into one, and in a `transaction: true` Action. There
  it now answers 0 at once, and ends them after the commit. So a password an admin replaces in a
  transaction ends the person's sessions only if it commits.
- **A field a closed schema refuses is named, with the fields it takes.** A document or an input
  with a field its object doesn't have (`additionalProperties: false`, as the compiler makes them)
  said `input: not allowed (#/zip)`; it now says
  `input: field "zip" is not allowed; the allowed fields are name, city (#/zip)`, and inside an
  object `…the allowed fields of "address" are city (#/address/zip)`, through local `$ref`s. An
  update's `$set` of such a field says the same. `detail.field` is as before. Test:
  `runtime/tests/updates.test.ts`.
- **An index on a field the schema lacks names the field and the schema's fields:**
  `Collection "expense" indexes "supplierId", a field its schema doesn't have: its fields are amount, supplier. Add "supplierId" to the schema, or index one of its fields`.
  A field it has but doesn't type as a scalar is said as before. Test:
  `runtime/tests/warnings.test.ts`.
- **An icon name the toolkit doesn't have draws a plain ring** instead of nothing, and the console
  says which name, once. Test: `hosts/web/tests/layout.test.tsx`.
- **Each web topic has one home in the docs.** The reference's table exports, PDFs, barcodes and
  theme point to [the web toolkit](docs/guides/the-web-toolkit.md), which now holds every option,
  limit and example they had, and [a business app's screens](docs/guides/a-business-apps-screens.md)
  keeps its recipes and links to the toolkit for each piece's details.

### Added

- **Importing existing users is all or nothing.** An app's Action with `transaction: true` brings
  people from the system it replaces, with their roles and the password hashes that system kept, in
  one transaction: identity's Actions are atomic now, so they join it (`person.set`,
  `password.import`, `password.set`, `password.remove`, `email.import`, `credential.revoke`, and
  spaces' `org.join` and `member.set`), and a failure midway leaves no person, account, role or
  record of the app's behind. Called any other way, each runs as before.
  [Importing existing users](docs/guides/serving-on-the-web.md#importing-existing-users) has the
  Action, the hashes `password.import` reads (bcrypt's `$2a$`, `$2b$` and `$2y$`, Pairz 0.x's
  `salt:hash` and Pairz's own) and its limits. Test:
  `features/password-sign-in/tests/import.test.ts`.
- **`testClient`, in `pairz/testing`: drive the running app as its web page does, with no browser.**
  A Pairz page talks to its server over its socket, so an end-to-end test that sends what the page
  sends had to drive a real browser for every step, many times slower than the protocol.
  `testClient(url, { features })` is the page's own code without one: it signs in as the sign-in
  page's form does (`{ identifier, password }`, `{ email, password }`, or `{ name }` for dev
  sign-in), trades the session's cookie for a ticket at `/connect`, connects over the same socket,
  and runs the app's front-end Views in the test, their reads from the server under the person's
  rules. Then `call`, `query`, `observe(view)` with `until(test)` to wait for what it shows, `db`
  for a form's plain save, `fetch` for the app's routes, `signOut` and `close`. Cookies are kept as
  a browser keeps them. The sign-in screen's `post` moved to `hosts/web/signin-post.ts` and the
  page's `/me` lookup to `shownOf` in `hosts/web/session.ts`, so both use the same code.
  [End to end](docs/guides/the-compiler.md#end-to-end-the-app-as-its-page-drives-it). Test:
  `testing/client.test.ts`.
- **Test mode: `createRuntime({ testMode: true })`, for a test server on this machine.** A suite
  signs in far more often than a person, and each app relaxed the limits with code of its own. Test
  mode lifts them all: sign-in's tries (password and email sign-in), each person's tickets a minute
  and browsers at once. The runtime answers only this machine's requests (a loopback socket, to a
  loopback host, nothing saying it was forwarded) and refuses anything else with a 403, sockets
  included; `listen` and `serve` refuse to serve it on any address but loopback; and it doesn't
  start where the app's `links` origin is public. **A limit:** it trusts loopback, so a proxy or a
  forwarder on the same machine (nginx's default `proxy_pass http://127.0.0.1:…`, a raw TCP
  forwarder) makes whoever it passes on "this machine": never turn it on where one passes outside
  traffic to the app
  ([end to end](docs/guides/the-compiler.md#end-to-end-the-app-as-its-page-drives-it)). Features see
  it as `ctx.testMode`. `fromHere(request)`, dev sign-in's test of a request from this machine,
  moved into the runtime (`pairz`), with `forwarded`.
- **Matching an existing screen, with props:** `Field hintAlign` (`start`, `center`, `end`) places a
  field's hint or error; `Heading align`, as `Text`'s; a table column's `headerAlign` places its
  header apart from its cells; `DataTable toolbarLayout` orders the toolbar's parts and puts each at
  its start or end (`{ start: ["search"], end: ["content", "export"] }`), and `searchPlaceholder`
  says its search box's words; `Select placeholder`, a first option of no value (see Changed). The
  guide's [matching an existing screen](docs/guides/the-web-toolkit.md#matching-an-existing-screen)
  lists them with the props already there (an `Input`'s `addon`, `addonEnd`, `icon` and `end` for a
  currency sign or a unit, each picker's placeholder), and puts a table's own `empty` words first.
  Tests: `hosts/web/tests/data-table.test.tsx`, `toolkit-forms.test.tsx`, `layout.test.tsx`.
- **A table's files can keep numbers and booleans typed, when it asks:**
  `tableExportOptions={{ values: "typed" }}` writes the field at a column's key when it's a number
  or a boolean, else the column's words, in JSON's two shapes and every other format. A column with
  a `text` of its own then exports the field, not its words: a price kept in cents and shown as
  `$12.50` exports `1250`, a status code shown as "Paid" exports `2`. The default is as before: each
  cell the screen's words. [Exporting a table](docs/guides/the-web-toolkit.md#exporting-a-table).
  Test: `hosts/web/tests/json-export.test.ts`.
- **Each toolkit piece's props are a type of its name, from `pairz/web`:** `InputProps`,
  `FieldProps`, `ToolbarProps`, `TextProps`, `DataTableProps<Row>`, `TabsProps<Value>`,
  `PickerProps<Value>`, `RowsEditorProps<Row>` and the rest, beside the option types already there
  (`Tab`, `ConfirmOptions`, `MenuItem`, `Column`…), and `ICONS`, `IconName` and `IconLike`. The
  guide lists the option types and every icon name.
  [The web toolkit](docs/guides/the-web-toolkit.md). Test: `hosts/web/tests/option-types.test.ts`.
- **The API in brief, and `pairz docs`: a coding agent looks things up instead of reading every
  guide.** [`docs/digest.md`](docs/digest.md) lists every export of every entry point, a line each,
  within 48 kB: a function's parameters, with an object parameter's keys (a component's props), a
  constant's type, the icons' names, and the types by name, then the first words of its doc.
  `npx pairz docs <name>` prints one export whole: its import, its signature with each option's doc,
  its doc, and the sections that explain it. `npx pairz docs <words>` prints the section whose
  heading says them, and `npx pairz docs <page>#<heading>` one section as the docs link it; a long
  page prints its outline, and `npx pairz docs` lists every page and its sections, with their sizes.
  It reads the installed package's docs. `llms.txt` gives each page's size, and AGENTS.md and the
  Agent Skill send agents to the digest and `pairz docs` first. Both pages are made from the code
  (`deno run -A scripts/digest.ts`, `--check` in CI).

### Fixed

- **An upsert of a document out of the caller's reach is refused, not made under the rule's id.**
  Under a rule that fixes a field (a person reaches only their own record, `{ _id: actor.id }`), an
  upsert whose filter named another value (another person's `_id`) matched nothing, and made a
  document under the rule's value instead: the caller's own record, with what was meant for
  another's (or failed as its duplicate, when it was there). It's refused now, as an insert out of
  reach is: `That "person" document would be out of your reach.`, by every way in (an Action, REST's
  `?upsert=true`, the socket). An upsert whose filter names a document out of reach by a field the
  rule doesn't fix is a limit: [rules](docs/reference.md#rules-guard-and-labels). Test:
  `runtime/tests/actor.test.ts`.
- **`person.set` keeps the person it names, whoever's code calls it.** Called from an Action acting
  for a person (an admin's), it wrote that person's own record instead, since their reach is only
  themselves. It writes as the system now, as password sign-in's Actions do.

## 1.0.0-rc.98 — 2026-12-10

### Changed

- **Each of Pairz's features has its own entry point, and the themes' are gone. This breaks every
  app.** `pairz/features/agents`, `access`, `interfaces`, `compute` and `billing`, and every entry
  under them, are gone, with no aliases. A feature is `pairz/features/<name>`, with `/web`,
  `/terminal` and `/contract` where it has them (`pairz/features/chat`,
  `pairz/features/dev-sign-in`, `pairz/features/spaces/web`, `pairz/features/chat/contract`), so an
  app loads only the features it imports. Google's tokens are `pairz/google`, and `openapi` is
  `pairz/features/openapi`. **Renamed:** `usageFeature` is `usage`, `terminalFeature` `terminal`,
  `accessTerminal` `spacesTerminal`, `chatChannelsPtBR` `chatChannelsPtBr`, and the contracts'
  `AccountProfile` and `WhatsAppSection` are accounts' and WhatsApp's `Profile` and `Section`.
  `access` is gone: list `spaces, identity, contacts`. `AGENT_ROLES` is in
  `pairz/features/spaces/web`, so no server loads React through spaces' contract.
  [Entry points](docs/reference.md#entry-points).

  **Moving an app:** take
  [`scripts/themes-to-features.ts`](https://raw.githubusercontent.com/pairzhq/pairz/v1.0.0-rc.98/scripts/themes-to-features.ts)
  (Node 24, no dependencies) and, in the app's folder, after updating Pairz:

  ```sh
  node themes-to-features.ts . --dry-run   # what it would change, writing nothing
  node themes-to-features.ts .             # rewrites the imports
  ```

  An import from an old entry becomes one per feature its names went to
  (`import { spaces, devSignIn } from "pairz/features/access"` is two), the renamed names are
  renamed (a name the file has already, or has where a rename could change what it means, keeps the
  old one as its alias), `...access` in an array is its three features, `directory.member` is
  `directoryMember`, and `@pairz/directory/contract`'s browser half comes from
  `@pairz/directory/web`; `jsr:` and `npm:` specifiers keep their version (a pinned one needs
  1.0.0-rc.98). It lists what's for a person: a namespace import or an `import()` of a theme, a name
  the file declares itself, and old entries left in prose or an import map (with a version too). An
  app on 1.0.0-rc.95 or older runs rc.96's `plugins-to-features.ts` first. Test:
  `scripts/tests/themes-to-features.test.ts`.
- **Pairz's features, and the packages', are folders built by the compiler,** as an app's are
  (`features/<name>/`, `packages/<pkg>/features/<name>/`), their schemas from types. A feature's
  `contract.web.ts` is what only the browser loads, re-exported by its `web.ts` alone, and its
  `contract.server.ts` what only the server loads, by its `mod.ts` alone (computers'
  `computerDownloads` and `startPool`, from `pairz/features/computers`). Nothing they declare
  changes but `@pairz/directory`'s, **which breaks**: `directory.member` is
  `directoryMember(dir, org)`, and staff's console calls `org.list`, `org.suspend`, `org.rename`,
  `org.place`, `org.delete`, `code.list`, `code.create` and `code.revoke` over the REST API as the
  staff member, so the record names who it was (`org.delete` takes the org's name as they typed it,
  `confirm`). The routes that called them as the system are gone (`/console/orgs`,
  `/console/orgs/:org`, `/console/orgs/:org/:what`, `/console/codes`, `/console/codes/revoke`); an
  org's SQL download stays, at `/console/orgs/:org/export`. The directory's browser half is its
  `contract.web.ts`, so `@pairz/directory` loads none of it on the server.
- **`@pairz/directory/contract` is the directory's contract on the server too, and no longer its
  browser half. This breaks the front ends that import it.** It has `directoryMember` and the types
  of the directory's settings and records (`DirectorySettings`, `OrgInfo`, `OrgDoc`…), and loads no
  React; `useOrgs`, `enterOrg`, `refreshOrgs`, `type Orgs` and the rest of the browser half are
  `@pairz/directory/web`'s, where `themes-to-features.ts` moves an app's imports of them.
- **Pairz's tools' inputs now say they're closed, as chat always enforced** (chat closes every
  tool's input it offers and checks): each is written from its `run`'s type, in a file of its own
  (`resources/tools/<name>.ts`), with `additionalProperties: false`. What each takes is the same.
- **`pairz gen` fails on `Infer<typeof X>` of a schema it can't read as literals,** one that isn't
  `as const` or holds a value TypeScript doesn't read as one (`description: words`,
  `maximum: 60 * 60`), naming that value: it wrote the widened TypeScript type instead, without the
  schema's whole numbers, bounds or formats. It fails too, naming the field, on one inside a type it
  reads from TypeScript (an intersection, `Readonly<…>`, a generic interface), and reads one through
  an alias, generic or not (`Nullable<Infer<typeof X>>`, `type Either = Infer<typeof X> | Code`), as
  it reads a tagged alias's constraints there (`Nullable<Code>`).
- **`T | null` in a type is `type: [T, "null"]` in its generated schema**, with `T`'s constraints
  beside it, as a hand-written schema says it, not `anyOf`. `@integer` on `number | null` gives
  `type: ["integer", "null"]`. An object or an embedded schema or null (`Open | null`,
  `Infer<typeof schema> | null`) is `anyOf: [T, { type: "null" }]`, and a union's `anyOf` keeps the
  order written (it was sorted). What it accepts is the same; run `pairz gen` to update the build.
- **A string literal, or a union of them, is `{ type: "string", enum: [...] }`** in a generated
  schema, one literal an enum of one (it was `const`). Model providers' tool schemas want the type.
- **`Record<string, T>` has no `properties: {}`** in its generated schema; `{}` keeps them.
- **`connect(url, { over: "http" })` reads and watches with `QUERY`.** Its `find`, `findOne`,
  `countDocuments`, named queries and watches send their JSON as a `QUERY`'s body, not in the
  address. Where the platform's `fetch` can't send a `QUERY`, and once one is refused other than by
  the API itself (a proxy or a CDN that drops it, with any status but a gateway's 502, 503 or 504)
  or by a Pairz from before it (405), it asks as before: a collection's `GET`, a query's `POST`, a
  `GET` to watch. The API's own refusal (a View `unavailable`) is its answer
  ([The client](docs/guides/rest-and-the-client.md#the-client)). Test:
  `hosts/web/node/tests/client-api.test.ts`.
- **`GET /api/` lists only what lets the caller in.** Its Actions and queries are those whose
  `allow` admits the caller, asked as `describe` asks it (or may, depending on the input), and for a
  key, those its scope names too. A collection whose rule plainly lets nothing through (a field
  `$in: []`) isn't listed, nor is a View nothing registered. A new `emits` lists the events the
  caller may emit.

### Added

- **`QUERY` on the REST API: a read with a body.** HTTP's safe method with a body
  ([RFC 10008](https://www.rfc-editor.org/rfc/rfc10008)) reads as `GET` does, with its JSON in the
  body instead of the address: `QUERY /api/collections/<name>` with
  `{ filter, sort, limit, skip, count }`, `QUERY /api/queries/<c>.<q>` with the params, and
  `QUERY /api/views/<name>` with the item. It answers what the `GET` answers, under the same rules,
  scope and errors, and with `Accept: text/event-stream` it's a watch. A collection's body refuses
  any other field. It's never a write: it calls no Action, the cross-site rule lets any site send
  one, as a `GET`, and the API's CORS lists it. Node 24, Deno, Bun, workerd (from v1.20250624.0) and
  browsers send and take it
  ([QUERY: a read with a body](docs/guides/rest-and-the-client.md#query-a-read-with-a-body)). Test:
  `runtime/tests/api.test.ts`.
- **`GET /api/openapi.json`: the REST API as an OpenAPI 3.1 document, made for its caller.** It
  comes from the same view of what the caller may use as `GET /api/`: someone signed out sees what's
  open to them (and gets the document, where `GET /api/` answers 401), a person what lets them in, a
  key only its scope. Each Action is a `POST` with its input as the body and the `Idempotency-Key`
  header; each collection has the operations its rules allow, its schema without private fields;
  named queries, Views and events follow. Errors are `{ error: { code, message, detail? } }`, and it
  names the developer key (Bearer) and the session's cookie. Schemas are JSON Schema 2020-12, as
  `jsonSchemaDialect` says. OpenAPI 3.1 has no `QUERY` field, so each read says it in its
  description ([the OpenAPI document](docs/guides/rest-and-the-client.md#the-openapi-document)).
  Test: `runtime/tests/openapi.test.ts`.
- **`pairz gen --package`: a package of features, rather than an app.** Each feature's entry points
  go into its own folder, to commit with it (`features/<name>/mod.ts`, and `web.ts` or `terminal.ts`
  when it has something there), exporting the feature by name (`ordersWeb`) and by default, and
  re-exporting its `contract.ts`. `--runtime <path>` imports the runtime by path (Pairz itself),
  `--check` fails while an entry is stale.
  [A package of features](docs/guides/the-compiler.md#a-package-of-features).
- **A folder under `routes/` is a segment of the path:** `routes/orders/open.ts` is `/orders/open`.
  A file or folder named `[name]` is a parameter, `[...name]` the rest of the path:
  `routes/hooks/[line].ts` is `/hooks/:line`, `routes/files/[...path].ts` is `/files/:path*`.
- **Open objects from types:** an `unknown` index signature (`[field: string]: unknown`, or
  `& Record<string, unknown>`) gives an object schema without `additionalProperties`, its named
  fields checked and any other taken, for a collection's documents and an Action's input alike.
- **`Json`, Pairz's type for any JSON value:** a field typed `Json` takes any value (`{}` in its
  generated schema), `Json[]` any array (`type: "array"`). `unknown` stays an error, so that a field
  that takes anything is one someone meant.
- **`Record<string, never>` is an Action input with no field:**
  `{ type: "object", additionalProperties: false }`. **`NoFields`**, from `pairz`, gives the same
  with `properties: {}`, the schema an Action without an input parameter gets.
- **Unions from types:** kinds alone are one type list, null last
  (`string | Record<string, unknown> | Json[]` is `type: ["string", "object", "array"]`), and any
  other union is an `anyOf`, in the order written.
- **An event's schema from its type:** `defineEvent<T>({ description, allow? })` in
  `events/<name>.ts`, and `pairz gen` writes its `schema` from `T`, by an Action input's rules
  ([An event from its type](docs/guides/the-compiler.md#an-event-from-its-type)).
- **A resource kind can be a folder, an entry a file:** `resources/<kind>/<name>.ts` is the entry
  `<name>` of `resources.<kind>`, and an entry with a typed `run(input: I, …)` and no `input` gets
  its `input` from `I`
  ([A resource's entries](docs/guides/the-compiler.md#a-resources-entries-a-file-each)). Chat's
  `tool()` takes no `input` then: `tool({ description, run: (input: I, ctx) => … })`.

### Fixed

- **An optional `boolean` is a boolean in a generated schema,** not `enum: [false, true]`.
- **A doc comment on its field's line counts,** after the token before it, as in
  `{ sku: string; /** @minimum 1 */ quantity?: number }`, for an Action's input, a collection's or
  an event's: `pairz gen` dropped its tags and words. Test: `testing/input-schema.test.ts`.
- **`pairz gen` finds a Deno app's TypeScript without `node_modules` when another npm package, such
  as React, comes first in the app's module graph.**
- **`pairz gen` reads `Infer<typeof schema>` on Deno, optional fields included,** where it read
  `any` (an npm package's own dependencies come from Deno's cache), and a workspace package's bare
  `pairz` no longer fails with "Debug Failure" without a `tsconfig.json`.

## 1.0.0-rc.97 — 2026-12-10

### Fixed

- **A connected account whose token never ends is kept.** A provider may answer the sign-in code
  with an access token that has no `expires_in`, isn't a JWT with an `exp`, and comes with no
  refresh token. Accounts took it for an hour's token: it showed an `expires`, and an hour later
  `account.token` tried to renew it, found nothing to renew with and ended the account as
  `needs_reconnect`. Now an answer that states no end, says none of itself and brings no refresh
  token doesn't run out: the account stays `connected` with no `expires` and no renewal schedule,
  and `account.token` serves the token until the provider refuses it. An answer with a refresh token
  or a stated end behaves as before.

## 1.0.0-rc.96 — 2026-12-09

### Changed

- **Plugins are now features, and an app is a set of features that a runtime runs. This breaks every
  app.** Elsewhere, a plugin is an optional add-on to someone else's core. In a Pairz app the
  plugins were the app, so before 1.0 the word goes. Pairz has four words now:
  - **Runtime:** the engine every app runs on: actors, rules at the data, the record, events, jobs.
  - **App:** a set of features that a runtime runs, listed in order in `app.ts`.
  - **Feature:** an area of an app, its data, rules, Actions and screens, made of the six
    primitives. Pairz ships standard features, `@pairz/*` packages ship product features, and an app
    writes its own.
  - **Primitive:** Collection, Action, Processor, View, Resource and Adapter, as before.

  It's a clean break: the old names are gone, with no aliases. **Renamed:** `definePlugin` is
  `defineFeature`; the `Plugin` and `Plugins` types are `Feature` and `Features`; `terminalPlugin`
  is `terminalFeature`. `app.ts` exports `features()`, not `plugins()`. The `plugins` option is
  `features` wherever it's taken: `createRuntime`, `connect`, `web`, `widget`, `widgetsOf`,
  `boundaries`, and `themeOf`, `wordsOf` and `signInPageOf` take the features. An app's folders are
  `features/<name>/`, with `feature.ts`, `feature.web.ts` and `feature.terminal.ts`; `pairz gen`
  writes `.pairz/build/features/<name>/` (`#pairz/features/<name>/mod.ts`), `SURFACE.md` names
  `features/<name>/`, and `pairz gen --eject [feature]` maps `#pairz/features/<name>/*`. Pairz's
  entry points are `pairz/features/*` (`pairz/features/agents`, `pairz/features/access/web`…), and
  the old names' packages follow (`copilotz/features/*`). The reference pages are in
  `docs/reference/features/`, their data in `features.json` (its list under `features`); the design
  record is `design/features.md`, the skill's walkthrough
  `skills/pairz/references/feature-walkthrough.md`, and the compiler guide's
  [A feature, end to end](docs/guides/the-compiler.md#a-feature-end-to-end). Messages, warnings and
  the docs say feature. `requires: ["chat"]` is the same. Nothing stored changes: data, sign-ins and
  the computer program are as they were.

  **Moving an app:** take
  [`scripts/plugins-to-features.ts`](https://raw.githubusercontent.com/pairzhq/pairz/v1.0.0-rc.96/scripts/plugins-to-features.ts)
  (Node 24, no dependencies) and, in the app's folder, after updating Pairz:

  ```sh
  node plugins-to-features.ts . --dry-run   # what it would change, writing nothing
  node plugins-to-features.ts .             # moves plugins/ to features/ and rewrites the code
  npx pairz gen                             # the build, the names and SURFACE.md, again
  ```

  It moves the `plugins/` folder beside each `app.ts` to `features/` and each `plugin*.ts` to
  `feature*.ts`, and rewrites names and paths in code (`definePlugin`, `Plugin`, `plugins()`,
  `{ plugins }`, the app's own `settingsPlugin`, `pairz/plugins/…`, `#pairz/plugins/…`) and in
  `package.json`, `deno.json` and `tsconfig.json`. It skips `node_modules`, `.pairz` and `.git`, and
  never touches a CHANGELOG. It leaves comments, Markdown (the app's own AGENTS.md) and other tools'
  plugins (Vite's, ESLint's, `remarkPlugins`…) as they are, and lists every "plugin" left, for a
  person to fix. Then commit what `pairz gen` wrote, and run `npm run check`. Test:
  `scripts/tests/plugins-to-features.test.ts`.

## 1.0.0-rc.95 — 2026-12-09

### Changed

- **AGENTS.md and the docs: three rules agents got wrong in a business app built on rc.94.** Docs
  only; no code changes. **Guards:** once a collection changes only by its Actions, refuse `direct`
  writes, not every write. An Action's own writes aren't `direct`, so it still writes as its caller,
  under the rules. Never a bare `ctx.as()` around an Action's writes to get past the app's own
  guard: the rules then never see the person. **The record:** `record: false` is for reads and
  working state (suggestions, a cart's edits), never for the business event itself, like a sale. To
  keep a password or a large field off the record, name it in `private`. **Record dialogs:** a
  record's add or edit dialog is a `RecordDialog`, whose `onSave` saves the change or calls the
  Action that does. AGENTS.md's rules, the reference's "Plain saves and Actions" and `record` row,
  and the screens guide's common mistakes say so.

## 1.0.0-rc.94 — 2026-12-08

### Added

- **`SURFACE.md`: what a change did to who may do what, as a diff.** A reviewer, or a review agent,
  should first read what a change did to who may do what, then open only the code behind the risky
  lines. An app is declarations, so `pairz gen` now writes `SURFACE.md` at its root, from
  `describe`, for the app's own plugins (those named as their folder in `plugins/`, as `gen --check`
  compares names; never Pairz's or an installed package's). For each, a fact a line, riskiest first:
  who may call each Action and named query (person · agent · contact · public · key: ✓, ✗ or
  "depends on input") and the tool that gives it to agents; what goes past the caller (an `as` grant
  on an Action or a Processor, and the `.as(…)` and `grant(…)` calls in the plugin's files); its
  rules (a `byCollection` guard's collections, `shared` entries); its data (collections, closed or
  not, and their fields); what reacts (Processors, schedules); routes; tools for agents and whom
  they're offered to; and the resource kinds and keys its code reads. Sorted, with no dates or
  versions, so the same app always writes the same file. Commit it: `pairz gen --check` fails when
  it's stale or missing, and says to run `pairz gen`, so any pull request that changes the surface
  shows it as a diff, in any review tool. **After updating, run `pairz gen` once and commit
  `SURFACE.md`.** The compiler guide's
  [Reviewing a change: the surface first](docs/guides/the-compiler.md#reviewing-a-change-the-surface-first)
  has an example, a diff, and what it doesn't show: what happens inside an Action, and edge cases,
  stay the reviewer's. `byCollection`'s guard names its collections (`collections`), which
  `describe` lists (`guards`). `@pairz/work` commits its own. Tests: `cli/tests/surface.test.ts`,
  `testing/compiler.test.ts`, `packages/work/tests/assembly.test.ts`.

### Changed

- **A release whose computer program didn't change waits for no Mac.** The publish workflow made
  every release on macOS, though only a changed program is built there (its macOS binaries are
  signed on a Mac): 1.0.0-rc.93's was cancelled after 15 minutes in the queue for a Mac runner, with
  the program unchanged. Now a Linux job compares the program's `source`
  (`scripts/computer/build.ts --source`) with the last release's manifest first. The same program is
  that release's binaries, taken on Linux; a changed one is built and signed on a Mac, as before.

### Fixed

- **`pairz gen --check` doesn't fail an app because Pairz added a name.** It compared the whole
  committed `pairz-env.d.ts`, installed packages' names too, so a release that added one
  (1.0.0-rc.91's `chat.keep`) made every app's file stale, and `npm run check` failed until
  `pairz gen` ran. Now it compares the app's own names whole: those of its plugins in `plugins/`,
  each named as its folder, and their Views. An installed package's names, and those of a plugin
  written elsewhere, are compared only as far as the file has them. `pairz gen` still writes them
  all, and a name a package removes still fails the check. Test: `testing/compiler.test.ts`.
- **The npm package's bin is written as npm keeps it:** `cli/mod.js`, not `./cli/mod.js`, which
  `npm publish` rewrote, warning that `"bin[pairz]" script name cli/mod.js was invalid and removed`.
  It wasn't removed (`npx pairz` works from 1.0.0-rc.93), but the warning said it was. The old
  `copilotz` package's bin likewise. `pairz --help` now prints the usage and exits 0, and the npm
  smoke test checks both: the bin as `npm pkg fix` (what `npm publish` does) leaves it, and
  `pairz --help` from the installed package.

## 1.0.0-rc.93 — 2026-12-08

### Changed

- **An agent's tool steps start no jobs of their own.** Each step ran 2 Processors: history weighed
  it and rewrote the thread's outline, and WhatsApp's "typing…" looked for a chat to show it in,
  whatever the conversation. Now:
  - **History** weighs a turn's steps with what the turn writes after them: its answer, its wait for
    replies, and every tenth step (`<turn>:10`, `:20`…), each read with its turn. So a long tool
    loop that takes the tail past its budget still has the older conversation cut while it runs, as
    a prompt built again mid-turn reads it. The loop's own steps stay whole, as before.
  - **WhatsApp** shows "typing…" again on a timer: every 20 seconds (WhatsApp hides it after 25),
    while one of the chat's agents has a step under way, until something goes back to the phone, for
    up to 5 minutes after their message. `whatsapp.typing` is now that timer's Action, and
    `whatsapp_typing` keeps no `shown`.

  On Compass's plugins, offline: a step costs about 3 calls to the owner instead of 7, and no job
  instead of 2; a 20-step turn 158 calls, 9 jobs and 67 transactions instead of 234, 48 and 86. A
  tool turn (2 steps) 99 calls and 8 jobs instead of 102 and 10.
- **A turn's live document is written at most every 150 ms, instead of 50,** and a step's first
  words at once, so they show as soon as they come. A 2.3-second streamed answer makes 109 calls
  instead of 128, and an open conversation page reads 339 documents for it instead of 605 (355
  instead of 1,324 at 1,000 messages). A plain turn makes one call more (93 → 94), when its answer
  comes in one piece: its first words, written as they come.
- **Showing a conversation reads, in one go, whether agents still wait on the messages to you in
  it** (`message.questions`): one read of the waits for all of them, instead of one for each. The
  web's conversation View makes 14 calls instead of 33 (20 messages to the person). Same questions,
  in the same order; the View now runs again when a wait on any of them changes.

### Fixed

- **A Processor delivery cut short at every start isn't started forever.** A stop or a crash in the
  middle of a delivery left it before its Processor's cursor, so each start delivered it again, and
  none counted as a try: a turn that crashed the app (or ran past every deploy) ran again at each
  start. Now the first event each Processor is given back at start, the one that held its cursor,
  counts: it's on the record as `processor.retried` (after `restart`), and after 3 tries it's
  `processor.failed`, code `interrupted`, and the cursor moves on. A turn that fails so tells the
  conversation: "… failed: it was interrupted before it could finish, so it stopped. Try again."
  Tests: `runtime/tests/close.test.ts`, `plugins/agents/tests/resume.test.ts`.
- **`deno task bench`'s "approval" scenario finishes.** Its agent asked the person with
  `send_message`, which since 1.0.0-rc.72 doesn't wait (a word to a person in their chat goes on):
  its scripted model sent again at every step, in a turn with no `maxSteps`, until the process ran
  out of memory. Its tool now asks with `ctx.ask`, and the turn waits for the yes and goes on, as
  approvals do.

### Added

- **Budgets of calls to the owner.** `bench/ops/budget.test.ts` holds a full app's plain turn (about
  70 calls, 8 jobs, with a conversation empty or of 300 messages) and a 20-step turn (135 calls, 9
  jobs) under ceilings about 20% above, and `bench/ops/page.test.tsx` showing a 20-message
  conversation (13 calls). On 1.0.0-rc.92 the 20-step turn made 211 calls and 48 jobs, and the page
  21 calls.

## 1.0.0-rc.92 — 2026-12-07

### Changed

- **Memory recall on PostgreSQL ranks the vectors first.** `nearest` with pgvector read every
  document of the collection before ranking, so a recall cost what the org's memories add up to. It
  now ranks the vectors alone, reads and filters the documents of only the nearest (a pool of
  `limit` × 5, at least 50, ties at its edge included), and widens the pool eightfold when the
  filter keeps too few, until it holds every vector. Same results as before. On Compass's largest
  org (3,237 memories), the same 20 results in 25 ms instead of 60, reading 100 documents instead of
  3,237. Test: `stores/tests/vectors.test.ts` "nearest finds what the filter keeps far down the
  ranking, and keeps ties in order".

## 1.0.0-rc.91 — 2026-12-07

### Added

- **Many stores behind one address, for any unit.** A unit is what one store holds, the app's to
  choose (an org, a project, a shop). `runtimes(open, { unitOf })` now routes: its
  `fetch(request, unit?)` sends each request, sockets included, to its unit's runtime, opened if it
  isn't, with the base it came under; no unit is a 404, and a way's `failure` answers by its code.
  `unitOf` is one way or several tried in order: `atPath("/s")` (`/s/<id>/…`, under `/s/<id>`),
  `byHost(find)` (at the root), `byCookie(name, at?)`, or any function. An id read from a request is
  one a path, a cookie and a file name hold (`UNIT_ID`). `toUnit(request, unitOf, send)` is the
  router's work for any `send`. See the new guide, "Many stores behind one address", with a store
  per unit three ways: a SQLite file, a PostgreSQL tenant over one pool, a Durable Object.
- **The base travels with each request.** One unit may be reached several ways (`/o/acme/…`, a host
  it claimed), so the unit and base a router sets on a request (`setUnit`) is what its runtime takes
  off the path and its page tells its code; `page.base` is the default when none is set. Routes get
  it as `ctx.base`.
- **`pairz/workers`: Pairz on Cloudflare Workers.** `unitObject(open)` is the Durable Object class
  whose instances are units' owners, and `unitWorker({ binding, unitOf })` the Worker that sends
  each request to its unit's object by the same `unitOf`. The object keeps which unit it is and a
  secret of its own (`open` gets it, for `links`), takes the client's address from
  `cf-connecting-ip`, runs its timers on its alarm (`alarmClock`, which also keeps it up while work
  is pending), and never holds requests in `blockConcurrencyWhile`. `pairz/stores/durable`
  (`durableStore(ctx.storage)`) is the SQLite store on the object's own database, and
  `pairz/blobs/r2` (`r2Blobs(env.BUCKET)`) keeps blobs in R2. `examples/workers` runs under
  `wrangler dev`, and CI runs its smoke test (no Cloudflare account): sign-in, calls over REST and
  the socket, two units apart, a restart.
- **Pairz in a server the app already runs: `toNode` and `toBun`** (`pairz/web/node`).
  `toNode(fetch)` gives an `http.Server`'s handlers, `request(req, res)` and
  `upgrade(req, socket, head)`, so Express, Fastify or a plain server mounts Pairz under a prefix:
  its REST API, its pages and its own socket (`/oxian`), with the whole path as the browser asked it
  (Express's `originalUrl`) and the client's address the socket's. `toBun(fetch)` gives
  `Bun.serve`'s `fetch` and `websocket`. A route's own socket (`ctx.upgrade()`) still needs Pairz's
  listener: there it's a 501.
- **Sign-in through the app's front, signed, and only where the app says.** With
  `caller.signIn:
  true` (off by default; it needs `caller.front`), a request carrying the front's
  secret may be a person the front signed: `await vouch(request, { secret, person, unit?, ttl? })`
  puts an HMAC of the person, the unit and an expiry (60 s unless `ttl` says, 10 minutes at most) in
  `x-pairz-person`, which the runtime checks in constant time. That person is `front:<id>` (an id of
  letters, digits, `_`, `-` and `.` the app assigns; `throughFront(actor)` says so), in that unit
  alone, for routes, REST, `/connect` and so the socket its ticket opens, before any plugin's `who`.
  An unsigned, forged, expired or other unit's header is ignored and taken off, so no route reads
  it. Nothing outlives the front's word: no cookie or session is made, a REST stream ends once the
  signature expires, the directory gives a front's person no session and no org, and
  `units.disconnect(actor)` (new: every unit open) ends their sockets, tickets and streams at
  sign-out. Dev sign-in still refuses what a front forwards. The signature's key is derived from the
  secret, and routes never see the front's headers (`carryFrom` keeps its word on a request a route
  makes from another). `vouch` drops what a client said of where it came from and sets
  `x-forwarded-for` to the `address` it's given. In a pool, a unit's runtime reached with no unit
  signs nobody in. `toNode`'s and `toBun`'s `front: { secret, person, unit, address? }` sign for an
  app's own server, the socket's address unless `address(req)` says (behind a proxy). **For
  fronts:** a front that adds `caller.front`'s secret and passes clients' headers on (a Worker's
  `new Request(url, request)`, nginx) vouches for no person a client names; sign people in only with
  `vouch`.
- **`caller.front` is checked at start, whatever plugins the app runs:** a secret under 16
  characters stops `createRuntime`, as it already did where MCP or a site chat read it.
- **A guide, "Pairz inside an app you already have":** units called in the process (`call`, `query`,
  `observe`, `subscribe`, `emit`, as an actor, with ids for retries, one owner per store), Pairz's
  pages from the app's own server (Hono, Express with `toNode`, Next.js route handlers and what they
  can't do), the prefix and the unit, and sign-in through the front.
- **`pairz bundle <entry> --out <file.json> [--single]`** writes the browser's code, bundled ahead
  of time, as the JSON a page's `code` takes: for a host that can't bundle as it serves (Workers).

### Changed

- **The directory finds an org as any router finds a unit, and forwards with `orgs.fetch`.** By
  address with `atPath("/o")` and by a claimed host with `byHost`, the org's checks between, then
  `orgs.fetch(request, unit)`; its own forwarding code is gone. Each request carries its base, so an
  org's runtime no longer sets `page.base` (`resources.org.base` stays, for computers). On a host an
  org claimed, its routes now get requests at the root, with no base.
- **A plugin's CSS is `.css` files, and the compiler makes them modules.** Pairz's plugins and
  product packages kept their layout as template strings in 20 `style.ts` files. Now each is a
  `.css` file beside the components, and a generated `x.css.ts` beside it exports its text: the
  components import that and render it as before (`<style href precedence>`), so every runtime, npm,
  JSR and bundler imports plain TypeScript. `pairz gen` writes them for the `.css` files in each
  plugin's `lib/` (as `@pairz/work`'s), and `scripts/describe.ts --docs` for Pairz's own; `--check`
  fails when one is stale or missing. A file's opening `/** … */` comment is its documentation, left
  out of the text. The CSS rendered is byte for byte what it was.

### Fixed

- **The docs say plainly how Cloudflare Workers runs Pairz.** They showed
  `export default { fetch:
  runtime.fetch }` for workerd, which would start an owner in every
  isolate of an app that keeps data. Workers runs Pairz with the owner in a Durable Object, through
  `pairz/workers` (above).
- **The SQLite store's module says no `import … from "node:process"`, even in a string.** Its read
  apart, a child process's code, began with one, which a scan of a Workers bundle took for an import
  (the module itself loads `node:process` only when it starts a read). The child uses the global
  `process`, as Node, Deno and Bun all have.
- **The SQLite store binds a list as one parameter wherever it takes one.** Deleting many documents'
  vectors and finding an event's of many types bound a parameter per item, past the 100 a statement
  a Durable Object's SQL takes. Both bind one JSON array now, read with `json_each`, as `$in`
  already did.
- **The SQLite store runs on a database that brings its own transactions.** A Durable Object's SQL
  refuses BEGIN, COMMIT and SAVEPOINT, so the store couldn't open on one. `SqliteDatabase` may now
  have `withTransaction(work)`, which commits what `work` wrote or rolls it back when it throws; the
  store uses it for `open` and every transaction, else BEGIN IMMEDIATE as before.
- **On workerd, the page's socket names the protocol it chose.** The runtime's own socket answered
  its 101 without `Sec-WebSocket-Protocol`, so Chrome refused it and the page reconnected over and
  over. Now it says it, as a route's own socket already did: both take workerd's pair one way.
- **Web sites without `links` start off, as MCP's servers do, instead of stopping the app.**
  `webLines` still refused to start when the app declared a site and no `links` ("web sites need the
  app's secret…"). Now its sites are off: it says so once at start, `/web/<name>` answers 404, and
  `describe` reports it as `check.off`. A site's own mistakes (no `in`, an agent the app hasn't got,
  a limit that isn't one) still stop the app.

- **A tool's result is kept small where it's saved, so a conversation with big screenshots opens.**
  rc.89 shrank results only on their way to a model: what was saved kept a browser's screenshots as
  base64 (one conversation held 27.7 million characters of them), and every read of it sent them
  whole, past the host's 16 MB limit and its deadline. Now `runTool`, which both an agent's turn and
  MCP's `call` go through, keeps each result small as it's saved: an image, PDF, audio or video in a
  data URL becomes a private file of the conversation, named in the result by a line, and the model
  sees it after the results (one over ~3.7 MB is named as too large); text over 32,000 characters
  keeps its start, the whole of it a file `read_tool_result` reads on, in the same turn too (it was
  offered only from the next). rc.89's step at the model call is gone. `chat.keep`, run once on
  deploy and by maintenance (`dryRun` says what it would do), keeps results saved before small.
- **A slow statement no longer costs a process its store's lease.** The lease was renewed on the
  writes' lane, so one statement that ran out its 30 s, and everything queued behind it, held its
  renewals past the lease's 15 s: the process heard it had lost the lease and stopped. On a
  PostgreSQL server, a pool now has a lane of its own for the lease (`leases()`, one connection,
  opened when a lease is first taken), so a slow moment stays a slow moment.
- **Authorizing an executor's storage operation no longer serializes its actors.** `authorize`
  compared the claimed actor and the job's by canonical JSON, three or more times per operation
  (once more per level of the `via` chain), copying every object: in production, 72% of the main
  thread during one agent's long turn. `sameJson` (runtime/registry.ts) decides the same equality
  (key order and undefined fields don't count) in place, copying nothing and stopping at the first
  difference; `authorize`, `within` and an update's changed fields use it. A call's fingerprint
  still uses `canonical`. On PGlite it's the one session, as before.

## 1.0.0-rc.90 — 2026-12-06

### Changed

- **A plugin missing a setting it needs starts with that part off, instead of refusing to start.**
  Google sign-in without its `clientId`, email sign-in and MCP's servers without `links`, memory
  extraction without its model, email without an adapter it can send with, and dev sign-in where
  `links` is public stopped the app, so a course listed them in the host by its settings. Now each
  starts with that part off (its routes 404, its Actions refuse), says so once at start through
  `warn`, and `describe` lists what turns it on: an app lists every plugin, always. A check returns
  those words (`check` may return a string); what it throws is still a mistake.

### Fixed

- **Pairz's read tools say they only read, so a public MCP server offers them.** Boards'
  `list_boards` and `read_board`, documents' `list_documents` and `read_document`, memory's
  `recall`, history's `zoom`, routines' `list_routines`, skills' `read_skill` and a computer's
  `list_files`, `read_file`, `list_jobs`, `job_logs` and `web_search` had no `annotations.readOnly`,
  so a public server refused them. Now each says so.
- **An agent hears the runtime's refusals of its call again.** Since rc.88 a model reads only a
  public failure's words, and the runtime's own refusals weren't public, so an agent calling an
  Action it may not call, or with input the Action refuses, read only "Something went wrong running
  that tool" and couldn't tell its person or mend its call. The runtime's refusals of a request (who
  may call what, its input, a name it doesn't know, something not there) are public now: they
  describe the caller's own request. Its plumbing's (a job's, a worker's key) stay private.

## 1.0.0-rc.89 — 2026-12-06

### Fixed

- **A tool's images go to the model as images, and a long result is cut with a way to read the
  rest.** A tool result carrying a `data:image/…;base64` URL (the browser's screenshot) went to the
  model as text: a 1.7 MB screenshot was about 1.2M tokens, past Gemini 4 Neon's 1,048,576, so every
  later call in that conversation was refused, "Continue" included. Now every model call
  (`llm.stream`: turns, the history's summarizer, fallbacks) lifts such images out into files, sent
  as a user's images are, under the same limits (one too large is named instead); and a result's
  text over 32,000 characters is cut, saying how long it was. Agents read the rest with
  `read_tool_result` (by offset, or a word to find). Saved conversations are read the same way, so
  ones that hit the limit go on.
- **A conversation starts with the user, even when its window opens mid-turn.** A subthread carries
  over its channel's latest messages, and that window could open on an agent's own tool call from an
  earlier turn. Gemini refused it ("function call turn comes immediately after a user turn or after
  a function response turn"), so the turn fell back to another model. Now results cut off from their
  calls are left out, and a history that starts with the model gets a line first, "(Earlier messages
  are left out.)", in every adapter that shares `answerable` (Gemini, Anthropic, Chat Completions).

## 1.0.0-rc.88 — 2026-12-06

### Changed

- **What only the browser reads has a place in a plugin's folders: `resources/web/`.** The compiler
  sent `views/web/` to a plugin's `web.ts` and every resource to the server's `mod.ts`, so a space's
  tab (`spaceTabs`), the command palette's entries (`palette`), a conversation's tool Views
  (`toolViews`), `suggestions` and `welcome` needed a plugin written by hand in the browser's list.
  Now a resource in `resources/web/` goes to `web.ts`, as a View in `views/web/` does, and one in
  `resources/terminal/` to `terminal.ts`. [The compiler](docs/guides/the-compiler.md).
- **`@pairz/work` is made as an app is.** Its plugins were hand-assembled (a `mod.ts` and a
  `web.tsx` each listing their declarations). Now they're laid out as an app's (`plugins/boards/`,
  `plugins/documents/`: a file per declaration, named as it registers), and `pairz gen` assembles
  them into the `.pairz/build/` the package ships; a test fails while that assembly is stale. Its
  exports, names and behavior are the same.
- **A front end's own fields have a place too: `plugin.web.ts`.** A generated web plugin had no way
  to say what it draws in (`requires: ["web-shell"]`), since `plugin.ts` is the server's. Now
  `plugin.web.ts` and `plugin.terminal.ts` give that host's plugin its fields, as `plugin.ts` does
  the server's.
- **No CSS is the app's rule, said so.** AGENTS.md forbids an app's own CSS, while `@pairz/work`'s
  board has its own (columns side by side, cards dragged across them), which the toolkit has no
  piece for. The rule now says why both hold: Pairz's plugins and packages are where a missing piece
  gets built, their CSS layout-only on the theme's variables (`testing/styles.test.ts`); an app uses
  theirs, or composes the toolkit's, and reports the gap.
- **An app's tests have a computer: `fakeComputer`, from `pairz/testing`.** Pairz's own fake
  computer was internal (`plugins/compute/tests/`), so an app couldn't test its agents' computer
  work offline. It's the testing entry's now: it connects on the runtime's in-process topic with a
  person's code, answers a command, files and jobs without running anything, and lists what it was
  asked, so a test sees a command wait for its person's yes.
  [A computer in tests](docs/reference/plugins/computers.md#a-computer-in-tests).
- **`failure` takes the field it's about: `{ public: true, detail: { field: "name" } }`.** A refusal
  about one field needed `Object.assign(failure(…), { detail })`, so apps wrote a helper for it. Now
  `detail` is an option, the same property REST, a browser and `refusedField` read; `Object.assign`
  still works.
- **A guard knows which fields an update changes.** It's told `changed` (an update's operators'
  fields; a replace's, every field), so `direct && changed?.includes("column")` keeps one field to
  the Actions while people edit the rest with plain saves, from REST, a script or a View's handler.
- **A named query's input comes from its params' type.** In a plugin built by `pairz gen`, a query
  written `(orders, params: { customerId: string }) => …`, or as `{ run, allow }`, gets its `input`
  schema, as an Action does, so outside callers' params are checked. A hand-written `input` wins.
  Outside callers sending extra or ill-typed params to a typed query are refused now, and a param
  type the compiler can't read (`Record<string, unknown>`) asks for `input` by hand. `@pairz/work`'s
  three queries get theirs.
- **Settings change resources, never the plugin list.** `pairz gen` reads `plugins()` with no
  settings, so a plugin listed only when a setting is given had no checked names (`email.invite`
  needed a cast). The rule, in AGENTS.md and the compiler guide: list every plugin always; without
  its key it runs offline (the model on `fake/echo`, mail on the `console` adapter). Getting
  Started's salon lists its email plugins so.
- **A tool's input takes only the fields it names.** A hand-written tool schema left open let a
  model pass fields the tool didn't mean to take (a card's `column` into a tool that edits its text,
  moving it around `card.move`). Now every tool's input is closed as it's offered and checked
  (`additionalProperties: false` on each object that names its fields, unless it says otherwise), an
  Action's too; an outside server's tools keep their schemas.
- **A single-org app names its people: the `orgPeople` resource.** Nobody was in the org until the
  host called `org.join`, with ids that email and Google sign-in only make at a first sign-in, so
  apps seated their owners in `server.ts`. Now `orgPeople: { "ana@example.com": "owner" }` (by id or
  sign-in email) lets each in with that role as they're made or sign in; someone in the org keeps
  their role. [The org's people](docs/reference.md#the-orgs-people).

### Fixed

- **Computers' and routines' tools let errors through too.** They caught every error and answered it
  as text (`Couldn't make it: …`, `Error: …`), so a bug read as an answer and internal words reached
  the model. Now they catch nothing, as boards' and documents' do: their refusals (a schedule that
  doesn't read, a preview with no port, a computer's own answer) are public failures, told to the
  model as they were, and anything else is the one generic line.
- **Boards', documents' and webTools' tools can go on an MCP server.** They had no `tool:<name>`
  View, what a model outside reads of a call, so a server offering one didn't start
  (`offers "list_boards" without its tool:list_boards View`). Each now has one: its answer as said.
- **The `computer` context says only what's true for the agent.** It counted a tool by its name, so
  an agent whose only `web_search` was webTools' was told about a computer, and every agent heard
  that its browser and web searches ran there. Now it counts the computers plugin's own tools, as
  resolved, says nothing to an agent without one, and names a browser or searches only where the
  agent has them. It and the tools' answers name no command an app may lack (`/computer connect`,
  `deno task computer`).
- **A tool's failure tells the model only a public failure's words.** An agent's turn gave the model
  any tool error's message (a driver's, a provider's `401`, an address inside), while MCP already
  said only that it failed. Now one rule, chat's `toldOf`, serves both: a public failure's words,
  else "Something went wrong running that tool. Try again in a moment.", the real message logged.
  webTools', openapi's and the declassifier's refusals, meant for the model, are public.
- **The docs say how a tool reaches an agent.** An agent gets the tools it lists in `tools` and
  those that offer themselves (`offer`). Some of Pairz's plugins' tools offer themselves where they
  apply (boards', documents', memory's); others are listed like an app's own (a computer's
  `terminal`, chat's conversation tools, webTools'). AGENTS.md and the reference say so, and each
  plugin's reference page says whom its tools are offered to (`describe()`'s tools carry `offer`).
- **The offline model answers at once.** `fake/echo` waited 15 ms before each word, so a long thread
  took seconds to run offline. Now it's instant; `fake({ delayMs })` still types slowly for a demo.
- **An actor's `via` is typed.** It was one of `Actor`'s `unknown` extra fields, so reading who
  brought work here (`event.actor.via.id`) needed a cast. Now `via?: Actor`.
- **`useStanding(ctx.call)` type-checks with the app's checked names.** It took a `call` of any
  string, which a View's `call` typed by `pairz-env.d.ts` isn't, so apps wrote a bridge. It asks
  only `org.me`, and now says so: any `call` fits.
- **`pairz init` apps start quietly.** Node printed ".env not found" for each process when a course
  added `--env-file-if-exists`, and SQLite's ExperimentalWarning, and the server printed a URL
  object. Now the server reads `.env` when there is one, the scripts pass
  `--disable-warning=ExperimentalWarning`, and it prints its address.
- **The visitors guide no longer puts `chatWeb` on a site's page.** Chat's conversation reads what a
  visitor doesn't reach (its space, who's in it, staff notes), so a site draws its own chat, as
  Getting Started's chapter 8 does.
- **A contact's insert is refused for what it is.** A visitor's insert from its page or over REST
  was refused with a message about reads; now it's
  `A contact adds to "<collection>" only through
  Actions.`, a public refusal, wherever the write
  comes from.
- **A tool that is an Action is listed over MCP with the Action's description and input.**
  `tools/list` read the raw `tools` entry, so `{ action: "booking.cancel" }` went out bare and
  ChatGPT never learned its fields. Every place that lists the app's tools now resolves them one way
  (`toolsOf`).
- **`RecordDialog<T>` takes an `interface`.** It required `T extends Record<string, unknown>`, which
  an interface doesn't meet, while AGENTS.md's records are interfaces. Now `T` is any object type.
- **New developer keys start `pairz_`.** They started `cpz_`, Copilotz's prefix. Keys made before
  work as ever (a key is found by its whole secret's hash), and a key's hint shows the prefix and
  four characters, as before.
- **Every named query says what it answers.** None of the 61 named queries had a `description`, so
  their reference pages, `describe()` and `GET /api/` listed them without one. Now each has a line,
  and those that were bare functions are `{ description, run }`, with the same callers as before.
- **A fresh clone passes `npm run check`.** `pairz gen --check` failed when `.pairz/build/` was
  absent (it's ignored: a fresh clone, or another tag checked out), so apps added
  `"prepare": "pairz gen"`. Now it writes that build and fails only on a stale or missing
  `pairz-env.d.ts`, which is committed, or a declaration it can't generate. CI runs `npm run check`
  alone.
- **`thread.prompt` doesn't tell again what an agent was already told.** A person's read didn't
  include what the agent was told (it's private), so its turn part repeated contexts the next call
  wouldn't send. Now the query reads that as trusted code (`chat.told`, internal), so its turn part
  is what the agent will be sent, and the history still leaves it out.
- **A schema refusal says the rule its field broke.** In a closed object, a field that failed
  `minLength`, `pattern` or its type was reported as "False boolean schema."; now it reads
  `String is too short (0 < 1). (#/title)`, and a field the schema lacks `not allowed (#/due)`, the
  same for writes, updates and Action inputs: one rule picks the error, everywhere.
- **Each front end requires the plugin it draws.** `routinesWeb`, `skillsWeb`, `usageWeb`,
  `tiersWeb`, `creditsWeb`, `boardsWeb` and `documentsWeb` read their plugin's data and call its
  Actions without requiring it, so their reference pages didn't say to add it and an app that forgot
  it started anyway. Now each requires it, as `chatWeb` and `spacesWeb` do theirs.
- **A release moves every docs page that names it.** `scripts/version.ts` listed the pages by hand
  and missed `docs/guides/installing-a-computer.md` (its download path still said rc.64) and
  `docs/reference/plugins.json` (rc.86 in rc.87). Now it moves the version in every page under
  `docs/` that says it, by one rule.
- **`hidden` hides every layout piece, and the toolkit guide's token defaults are the real ones.**
  `Spacer`, `Divider`, `Toolbar`, `Split`, `ListGroup` and `Screen` dropped `hidden` and every other
  element prop. Now each passes its other props to its element, as `Stack`'s and `Card`'s do, and a
  test walks every layout piece. The guide gave `input-radius-lg`'s default as `${RADIUS}`; it's
  `var(--input-radius, var(--radius-lg))`, and the tokens test now checks each default's value, not
  only its name.
- **Maintenance SQL inserts documents on PostgreSQL.** The maintenance role couldn't insert into
  `nodes`: a new row takes its `n` from `nodes_n_seq`, which the role had no `USAGE` on, and the
  checks refused one that had. Now the role is granted it (add
  `GRANT USAGE ON SEQUENCE app.nodes_n_seq TO runtime_maintenance;` to an existing one), and the
  checks accept that grant alone: not `UPDATE` (`setval`), nor any other sequence.
- **An app can serve MCP and use outside MCP servers.** `mcp` and `mcpClient` both declared
  `mcp.call`, so a runtime with both didn't start (`Duplicate action "mcp.call"`). The client's
  Action is now `mcp.use`; `mcp.call` stays the server's. Agents' tools need no change; app code
  that called the client's `mcp.call` itself calls `mcp.use`.
- **Boards' and documents' tools let errors through, as tools should.** `@pairz/work`'s tools caught
  every error and answered it as text, so a write in another space that needs the person's yes
  (`needs_approval`) never asked them, and a bug read as an answer. Now they catch nothing: a call
  that needs a yes waits for it and runs once answered, and the Actions' refusals are public
  failures, so their words reach the model, in the app or over MCP.
- **`pairz init <name>` names the app `<name>`.** Every app it made was the `orders-app` package,
  pinned to the exact Pairz that made it. Now the package is named after its directory
  (`npx pairz@next init compass` makes `compass`) and depends on that Pairz or a later compatible
  one (`"pairz": "^1.0.0-rc.87"`), so an app moves to the next release candidate with `npm update`,
  not an edit.

## 1.0.0-rc.87 — 2026-12-05

### Fixed

- **Antigravity uses the agent's tools, not its own.** On a Gemini plan, asked in plain words to
  clone a repository and start a preview, Antigravity reached for its built-in tools, was denied by
  its hook ("off in Pairz: the agent's own tools only") and gave up ("the system blocked it")
  instead of using `mcp_pairz_terminal`. Its own tools are still offered to its model over ACP, so
  now it's told which to use: the session's rules start with "Your tools are the ones named
  mcp_pairz_…; your built-in file, command and web tools are off.", and the hook's reason says what
  to use instead ("Your built-in tools are off here. Use the tools whose names start with mcp_pairz_
  instead: mcp_pairz_terminal to run commands; mcp_pairz_read_file, … for files."). Claude Code,
  Codex, Grok Build and Cursor need no such line: their own tools are removed before their model
  sees them.
- **Signing out works for every plan's CLI.** Your AI's "Sign out" on a Gemini plan always failed
  (`unsupported`: "agy can't be signed out from here…"). Antigravity's sign-in is a file in the
  folder the program keeps for it (`~/.gemini/antigravity-cli/antigravity-oauth-token` there), apart
  from the person's own `agy`, and it has no sign-out it runs headless: signing out removes that
  folder. Every other CLI's own sign-out is now checked after: where it failed or left the CLI
  signed in, its folder goes too, and a sign-in kept there with it. Only one still signed in after
  that fails (`unsupported`), saying to sign out in that CLI on the computer itself. The plan shows
  signed out, and Connect signs it in again.

### Changed

- **Your AI is the person's AI subscriptions, a row each.** It showed mechanics per plan ("Running
  on My cloud computer (online). About 16¢ per hour of work, and it sleeps 10 minutes after.",
  "Connected as … on the server: always ready") and their computers in the same page. Now each plan
  the app has is one row of one list, in the plans' order: its name, what it pays for ("Pays for
  Claude models", "Pays for GPT models"; Cursor's "Claude, GPT, Gemini, Grok, GLM and Composer"),
  and how it stands (Connected, or Connect, or Fix), with its `···` menu to sign out as before. How
  it runs shows only where it matters, a line each: "Needs one of your computers on", its account to
  sign in again, a model at its limit until it resets, and, through a cloud computer, "Works through
  your cloud computer: about 16¢ an hour while it works" (the `computer.cost` View's new `plan`
  mode). On the server or the person's own computer, nothing more. The connect flow is as it was.
  What each plan pays for is `models.plans` (new), from each plan's `serves` map and the catalog's
  model names: the same for everyone.
- **Your computers has a page of its own, `/computers`.** The person's computers (each one's state,
  the plans it runs, its month and its Terminal) moved off Your AI to the `computers` View, with a
  link back; Your AI keeps a row that goes there ("Your computers", `computer.yours.link`, in
  `accountSections.computers`). An app with a page of computers of its own shows the same list as a
  section: `computer.yours`, as before.
- **The model picker says when a subscription runs through a cloud computer.** Where the person's
  plan that would run a model runs on a cloud computer of theirs, it reads "Your Claude · computer
  time only" (team's `paidYoursComputer`) instead of "$0"; on their own computer or the server,
  "$0" as before. `models.offered` with `plans` says where the asker's plan runs
  (`OfferedModel.yoursOn`: `own`, `cloud` or `server`), as its `connectedPlans` source says it
  (`PlansConnected`'s `on`): `computer.connected` answers `{ plan, models?, on }` for each plan,
  where its calls would run first, and `account.connected` `{ plan, on: "server" }`.

## 1.0.0-rc.86 — 2026-12-05

### Added

- **One message to several agents.** `send_message`'s `to` takes a list of agents as well as one
  name: one message, shown once with everyone it's for, that each of them answers, and that its
  sender waits on until every one has (unless `waitForReply` is false). Its description says so: "To
  tell several agents the same thing, send one message to all of them". Before, an agent telling
  East and West the same thing sent two near-identical messages, which read as a duplicate. Several
  at once go to agents in the space's own conversations; a person, another chat or another space
  gets one message at a time.

### Fixed

- **A model that runs out of room while thinking is told to answer, never posts an empty reply.** A
  Gemini model at a high effort could spend its whole output limit thinking (29,997 of 30,000
  tokens), stop at `MAX_TOKENS` with nothing written, and the agent posted an empty answer, with no
  error. Now every adapter says how a call stopped, in one set of words (a `stop` chunk: `end`,
  `length` at its output limit, `refusal`): Anthropic's `stop_reason`, Gemini's `finishReason`,
  OpenAI's Responses `incomplete` (whose use is now metered too) and Chat Completions'
  `finish_reason`, and a plan's CLI where it says (`max_tokens`). It's on `llm.generate`'s answer
  (`stop`), on the call's use (`tags.stop`, when it isn't `end`), and on the log for `length`. A
  call stopped at its limit with nothing written is asked again on the same model and effort, with
  what it thought (its state, as a next step sends it: Claude's signed thinking, OpenAI's reasoning,
  a plan's session; Gemini's thought summaries, as text, when it signed nothing) and one line
  telling it to answer; then once more an effort lower, where the catalog has one; then it fails
  `out_of_room` (for good), and the list's next model answers. An agent whose models all run out of
  room says so in its chat ("South failed: it ran out of room while thinking…"), and an answer its
  model wrote nothing in, in a turn that called no tools, is a failed answer too. A turn that did
  its work through tools may still end without a word (a call hung up, a message sent). A model out
  of room, then another failing otherwise, ends the turn as out of room: it isn't run again.
- **A plan at its limit is remembered until it resets.** Every call to a model on a plan at its
  limit went to the person's computer and failed in about 1.5 s ("You've hit your Fable limit ·
  resets Dec 6, 11am (UTC)") before the next option answered. Now the limit is kept on the computer,
  by model (`engines.<engine>.limits`), until the time its CLI says it resets (a date and a time, or
  a time, in UTC or a zone it names); until then a call for that model goes straight to the next
  option, without asking or waking the computer. A limit that doesn't say when it resets (a brief
  "too many requests") isn't kept: the next call tries the plan again. Another model on the plan
  isn't held back. Your AI's plan card says until when ("claude-fable-5-2 is at its limit until …").

## 1.0.0-rc.85 — 2026-12-05

### Fixed

- **Agents on a Gemini plan can use the computer's tools (again).** On Antigravity (`agy acp`), an
  agent's call to one of the computer's tools was refused, and the person saw the refusal notice:
  over ACP, Antigravity loads no permission rules from its settings, allow, ask or deny (its open
  bugs [#1966](https://github.com/google-antigravity/antigravity-cli/issues/1966),
  [#1781](https://github.com/google-antigravity/antigravity-cli/issues/1781),
  [#1785](https://github.com/google-antigravity/antigravity-cli/issues/1785)), so it asked about
  them, and it names them `mcp_pairz_<tool>` ("Run mcp_pairz_read_file"), a name the program didn't
  know. The program now knows a call is the agent's by its name and kind, never its title: `name`
  exactly `mcp_pairz_<tool>` for one of the session's tools, of kind `other` or none (its own
  command is titled with the command line, so "Run mcp_pairz_terminal" as a title proves nothing).
  Antigravity's own tools are denied by hooks the program writes in its home
  (`~/.gemini/config/hooks.json`: `PreToolUse` denies every tool but `mcp_pairz_…`, telling its
  model "off in Pairz: the agent's own tools only", and approves the agent's), since its settings'
  deny rules weren't applied either; not on Windows, where the shell that runs a hook isn't
  documented. The settings stay, for when Antigravity reads them over ACP, and the program still
  refuses anything else that asks.
- **A refusal logs what was asked.** When the program refuses a tool an engine asked for, the
  computer's log and the app's (`refused`, with its new `request`) keep the request as the engine
  sent it, what looks like a secret redacted, at most 2 KB, so a change in how a CLI asks shows the
  next time.

## 1.0.0-rc.84 — 2026-12-05

### Added

- **The MCP client: agents use outside MCP servers' tools, connected at runtime.** A new plugin,
  `mcpClient` (beside `webTools`), lets a person connect an MCP server to a space while the app runs
  (`mcp.connect`), with no restart: every agent in that space gets its tools, named
  `<connection>_<tool>`, through chat's one tool path, so API models and engines (Claude Code,
  Codex, Cursor) alike call them. A connection is its person's, used only in turns that work for
  them; a space's manager can share theirs with the space (`mcp.set { shared }`), and switch it off
  for some agents (`mcp.set { off }`). Tokens stay in the app, sealed at rest with the accounts'
  sealing (`mcpClient.key`), never on a computer.
- **Sign-in as the MCP spec of 2026-07-28 asks.** OAuth 2.1 with PKCE (S256), `resource` and
  `state`: the server's protected-resource metadata, or, where a server has none, its authorization
  server's metadata at its own address; then a client id by the first that works: one registered by
  hand for that issuer (`mcpClient.clients`, each bound to the servers it may sign in to), the app's
  client metadata document (`/oauth/mcp-client.json`, where the authorization server says it reads
  them), or dynamic registration. `iss` is checked where the authorization server says it sends it;
  `offline_access` is asked for only where it's offered; tokens are renewed when they can be, and a
  connection that can't is `needs_reconnect`. A token can also be typed in, for servers without
  OAuth.
- **Both protocol versions.** Streamable HTTP, stateless 2026-07-28 (`server/discover`) first,
  falling back to the 2025-11-25 handshake (`initialize`) for servers that don't speak it yet.
  Server addresses pass the web tools' private-address guard (`loopback` opens localhost, for
  development only); requests, responses, results and tool counts have limits.
- **Chat: `toolSources`.** A resource of tools that come from data rather than code, asked each turn
  as the turn's agent and again when a call runs (`ToolSource`, `sourcedTools`). A tool of the
  `tools` resource wins a name.

## 1.0.0-rc.83 — 2026-12-04

### Added

- **Members' subscriptions whenever possible: one switch for the org.** On the org's Agents page,
  next to "Members can use", its owners and admins tick **Use members' subscriptions whenever
  possible** (`tiers.plansFirst { on }`, kept on the org's `modelChoice` as `plansFirst`). On, every
  model of an agent's chain runs on the member's plans before any runs on credits, as every turn did
  before this release. The page warns, while it's on, that agents may end up on the same model and
  lose what makes them complementary. `modelChoice.offered` says it (`org.plansFirst`, where the app
  has plans), and prices a tier for the person looking as their turns run it.
- **A tier's fallbacks on members' subscriptions.** A tier names `fallbacks`, one model per maker,
  each as a chain's entry (`"anthropic/claude-opus-5-5"`, or `{ model, effort }`): with the switch
  on, they're tried after any agent's chain (those people made too), on the member's plans only,
  never on credits, before the chain's credits. The tier editor has them as one row under the kinds
  of work ("When a member's subscriptions run none of these"); `tiers.save` takes them (`fallbacks`,
  null for the app's; one kept keeps its settings), and refuses one no plan of the app's runs, as
  the app's startup check does for its own tiers. An app without plans never uses them; a tier
  without them has none.
- **The models plugin: `plansFirst` and `planFallbacks`.** Beside `harnesses` and `served`, a model
  list takes `plansFirst: true` (every model on the person's plans before any API) and
  `planFallbacks` (models tried after the list on their plans only, never on an API). `models.check`
  answers either.

### Changed

- **Staff's agents ask a computer's owner before every piece of work.** When platform staff (the
  app's support access in a customer's org, with `@pairz/directory`) direct an agent on a computer
  that isn't theirs, its owner is asked before every command, job, write, publish or destroy,
  whatever the computer is set to ask (a cloud computer made with `approve: []` too) and whoever
  answers there. The owner answers "Yes, this once" or "No". Nothing they allowed before (always,
  for a conversation, for a routine) covers it, a "Yes, always" to another ask doesn't either, and
  staff can't answer it. The agent tells staff it's waiting for the owner's yes, and the owner sees
  the card wherever the app shows what agents ask them. On the computer's page, staff can look but
  not change anything: its terminal, jobs, writes and uploads are refused, and so are making,
  opening, publishing or taking away its previews and their custom domains. The org's own people
  work as the computer says, as before. Before, an agent working for staff cloned a repository and
  started a server on a customer's cloud computer set to ask nothing, and nobody was asked.
- **A tier's order comes first now: the default runs a chain model by model.** Where the app has
  people's plans, a turn runs the tier's first model on the member's plans that run it, then on
  credits, then the next model the same way, so a tier's choice of models holds. Before, every model
  ran on their plans before any ran on credits (someone with only ChatGPT got GPT-6.2 Sol on it
  before Opus on credits). An org that wants that turns the switch on (above); an org that never
  said is off. A model list given `harnesses` without `plansFirst` runs the same way (`models.check`
  too), and a plan at its limit hands over to the next entry: without the switch, the same model on
  credits.
- **Edited agents keep getting the app's new tools.** The org's version of one of the app's agents
  keeps only what the org changed of its tools, `tools: { add, remove }`, so tools the app gives its
  agents later (rc.82's `publish`, `save_file`, `send_file`) reach it, switched on in its editor.
  `agent.update` still takes the whole list. An agent the org made keeps its own list.
  - **An override saved before this release** kept its whole list: it reads as the app's tools plus
    what the list has beyond them, nothing taken away, and is kept the new way on its next save. So
    a tool the org took off one of the app's agents before rc.83 comes back once: take it off again
    in the agent's editor.

### Fixed

- **A computer owner's answer to staff's agent lets the turn go on.** When an agent worked for
  platform staff and the computer's owner answered its ask, the conversation went on as the staff
  person without their staff access, so the answer failed ("out of your reach") and the turn never
  resumed. An ask now keeps that it's for staff (`approval.staff`), and the answer goes on as them.
- **Agents on a Gemini plan can use the computer's tools, and a plan's CLI never refuses a tool in
  silence.** Gemini's agent (Antigravity) asked before each of the agent's tools, and the program,
  guessing from what it said a tool did, refused `pairz/terminal` (an `execute`): every computer
  tool on a Gemini plan came back denied, nothing reached its person to approve, and the agent told
  them to approve a request that never came. There's one approval system now, the app's:
  - **The CLIs don't ask.** The program starts each with settings that allow the agent's tools by
    its server's name and keep the CLI's own off: Antigravity's `mcp(pairz/*)` rule, Claude Code's
    `--allowedTools mcp__pairz`, Codex's `default_tools_approval_mode = "approve"`, Grok Build's
    `--always-approve` with no tools of its own, and Cursor's SDK, which runs tools without asking.
  - **What one asks anyway** is answered by whose tool it is, never by its kind: one named exactly
    as one of the session's tools with the agent's server (`pairz/terminal`, `mcp__pairz__terminal`,
    in the request, or in the tool call a request names by its id alone), allowed; anything else,
    refused. Antigravity titles its own command with the command, so a title that only starts with
    the server's name (`pairz/../…`, `pairz:;curl …`) is refused. Claude Code's questions reach the
    program now (`--permission-prompt-tool stdio`) instead of being denied unseen, and Codex's
    asking to call the agent's server is a yes.
  - **A refusal is never silent.** The model is told, where its CLI takes words, that the computer's
    AI app blocked it and nobody can approve it; the answer says the same to the person, once per
    tool and step; and the app counts it (`pairz.engine.refused`, by engine) and logs it. The
    program says it as a new prompt event, `refused`, which an older app skips.
  - **A wait and a block are told apart.** A tool waiting for a yes in a turn now adds that it's a
    question on a card in the conversation, and that the agent goes on once it's answered.
  - **Checked.** The suite replays each CLI's permission requests, as its vendor documents them or
    as it was seen to send them, through the program, with no CLI or plan; and
    `node scripts/engines-check.ts --from <root>` runs each signed-in CLI live, in a scratch copy of
    its home, before a release is tagged.
- **Pages work on older browsers again.** Since 1.0.0-rc.81 the web host calls
  `Promise.withResolvers` as it starts (Chrome 119, Safari 17.4, Firefox 121), and pages also use
  `AbortSignal.any` (Chrome 116): an older Chrome showed a blank page after sign-in. The web host
  and the widget install both first where they're missing (`hosts/web/polyfills.ts`), and an app
  that bundles the npm package (`pairz/web/node`'s `bundle`, Vite, webpack) keeps them: the
  package's `sideEffects` names them, where `false` let a bundler drop the import.
- **Your AI lists every plan the app has.** It listed only the plans that ran a model some tier
  named, so a plan whose models no tier had yet (Grok's, once Compass's tiers stopped naming Grok)
  disappeared, though connecting it is what makes its models free in the picker. Every plan shows
  now, in the plans' order, each still tested on the first tier model it runs.
- **`agent.known` shows the org's version of one of the app's agents over the app's,** with the
  app's model and its tools, rather than without a model.

- **Cursor's names for three more models.** `CURSOR_NAMES` gains `gemini-3-flash` (Google's
  `gemini-3-flash-preview`), `glm-5p3` and `glm-5p3-flash` (Z.ai's `glm-5.3`, `glm-5.3-flash`), read
  from a Cursor plan's own model list (56 models; the rest are the makers' API names or Cursor's
  own).

## 1.0.0-rc.82 — 2026-12-04

### Added

- **WebSockets through previews.** A preview carries a WebSocket to its job's port, both ways, for
  as long as it's open: a dev server's live reload, or an app's own sockets. The browser's handshake
  reaches the port's server as it was (its path, cookies, `origin` and the subprotocols it offers),
  and the subprotocol the server chooses is the browser's. Text, binary and each side's close (its
  code and reason) go through, over the computer's own connection (`computer.ws`), each side reading
  only as fast as the other sends on. While a socket is open, its computer is kept awake (the
  `computerWake` hook's `touch`, every minute). Who may open it is asked as for a page, once, as it
  opens: a member's cookie, or anyone for a `link` preview. A members' preview's socket opens only
  from its own pages (its `Origin`; another host's page gets 403), since a socket has no CORS and
  the cookie goes from any page on the same site.
  - **Update the computer program.** A computer whose program doesn't serve `computer.ws` (its
    `info.serves` doesn't list it) answers a socket with a 501 that says to update it. A computer
    updates itself when the app offers a newer release. One that's offline answers 503: a socket
    doesn't wake it, the page's own requests do.
  - **Limits.** A message is 256 KiB at most under `listen` (1 MiB under `Deno.serve`). A socket
    closes with 1009 when more than 4 MiB waits for the other side. Each open socket is one of the
    computer's 256 jobs at once. Someone who leaves the space keeps a socket they opened until it
    closes. WebSocket's own pings are answered at each end, not carried through.
- **A route takes a WebSocket with `ctx.upgrade({ protocol? })`.** It gives `{ socket, response }`:
  the route answers with `response`, and `socket` is a browser's `WebSocket` for events, `send`,
  `close` and `bufferedAmount` (`RouteSocket`). It works under every listener: Deno's own upgrade
  under `Deno.serve(runtime.fetch)`, Oxian's under `listen` (Node, Bun and Deno), a `WebSocketPair`
  on workerd. A request that isn't an upgrade, or doesn't offer `protocol`, is a 400. A route that
  uses Oxian's `upgradeWebSocket` keeps working under `listen`. The voice relay and
  `examples/web-node/routes.ts` use `upgrade()` now.

- **Publishing is a preview made public under a name.** `computer.publish { label, name }` puts a
  preview at `https://<name>.<domain>/` on each of the app's publish domains (`computers.publish`
  `{ domains, reserved?, cname? }`: `["pairz.app", "copilotz.app"]`, the same app on all, no
  redirect), open to anyone, its job kept running. A name is a DNS label (3 to 40 lowercase letters,
  digits and hyphens, none first or last; never a word kept for the app, one ending `-preview` or
  starting `xn--`), one across the whole app: where many orgs are served it's claimed once at the
  directory, as the name, so changing the domains needs no new claims. Published again under another
  name, it moves. `computer.unpublish { label }` lets the name go;
  `computer.publish.check { name, label? }` says whether a name is free, and where it'd be.
- **Who may open a preview changes in place.** `computer.preview.visibility { label, visibility }`:
  its address stays (before, a new link was made). A published one stays open to anyone.
- **Custom domains.** Offered where the app says where a domain points (`publish.cname`); without it
  `domain.claim` refuses and the page doesn't show them. `domain.claim { host, name }` gives the DNS
  records to make: the TXT record `_pairz.<host>` with a token, and its CNAME where the app says
  (`publish.cname`). `domain.verify { host }` looks the TXT record up (the `dns` adapter: DNS over
  HTTPS, Cloudflare's resolver, by default) and, found, serves the host for the name: claimed at the
  directory, and given to the app's TLS where it has one (a `customHostnames` resource,
  `{ add, remove }`, which Compass fills with Cloudflare for SaaS's custom hostnames).
  `domain.remove { host }` and `domain.list { in? }`. Unpublishing a name takes its domains with it.
- **A published app keeps running.** Publishing marks its job kept (`computer.jobs.keep`, new in the
  computer program). A kept job that ends on its own is started again as the same job, after a
  second, then twice as long each time it ends again, up to a minute; once it's stayed up a minute,
  a second again. Agents keep a job too: `start_job`'s `keep`.
- **Agents publish only after their person's yes, every time.** The `publish` tool (a job, a port or
  a preview of the space, and a name) and the `preview` tool's `visibility: "link"` ask the
  `publish` kind first ("publish shop at https://shop.pairz.app/ from job web"). The Actions that
  open a preview to anyone refuse an agent calling them itself.
- **A visitor waits on a page, not a hang.** A browser opening a preview or a published app whose
  computer is asleep gets "Waking up <name>…", a page that reloads itself, while it wakes (one wake
  for every visit); a fetch gets a 503 with `Retry-After`. A computer off that nothing wakes (a
  person's own) says it's offline at once, rather than after 90 seconds. A port nothing answers on
  yet (the server starting, or starting again) shows "Starting <name>…" rather than the program's
  502.
- **On the web,** a preview's menu publishes it under a name (a dialog that checks the name as it's
  typed and shows its addresses); a published one shows its addresses and its custom domains: add
  one, the records to make, check DNS, remove it. Their words are the app's (`computers.publish…`,
  `computers.domain…`; in pt-BR in `ptBR`).

- **The tier editor offers every model the org can run, each saying how it's paid for.** Team's
  picker with `plans` (`model.pick`'s hint; the tier editor sets it) asks `models.offered` with
  `plans: true`: each maker's model says the app's plans that run it (`plans`: "Claude", "Cursor")
  and the first of the asker's connected plans that does (`yours`). It reads "Your Claude · $0", or
  "Credits · …" where a key covers it, or, for a model only plans run, "Members without Claude or
  Cursor fall back to the next model" (it can be chosen for a tier) or, in a person's own org,
  "Connect Claude to use". The plans aren't providers of their own there; a plan's own models are
  (Cursor's Composer, and what the asker's Cursor lists that's no maker's model).
- **Any model can be first in a tier.** A fallback moves up to the model's place ("Try it first").
- **An org puts its tiers in its own order.** `tiers.order` `{ tiers }` (each of the org's tiers,
  once, lowest first), and "Move before"/"Move after" on a tier's card: a new tier goes anywhere,
  not only last. A cap is "up to" a tier in that order. Back to the original keeps a tier's place.
- **"Members can use": all tiers, up to one, or only the default.** One select on the org's Agents
  page, `tiers.cap` `{ tier }` or `{ fixed: true }`. Only the default: every chat runs on the org's
  default, and nobody chooses one for a space, a conversation or themselves (`tiers.choose` below
  the org fails `forbidden`, for owners and admins too, until it's changed); the composer says the
  tier with nothing to switch. `Shown.org.fixed` says so.
- **Cursor's names for models.** A plan's `serves` map can name a model its own way, and a plan with
  a list now runs a model by that name too (the API's name first). Cursor's table, `CURSOR_NAMES`,
  goes into `cursor-plan`'s map: `gemini-3.1-pro` is `google/gemini-3.1-pro-preview`, and
  `composer-2.5` is Cursor's own.
- **A finance role.** An org's `finance` people are members who also see what the whole org used
  (`usage.org`, `usage.activity`, the Usage section's everyone), as owners and admins do; everyone
  else sees their own, by model and day. It runs nothing: Billing stays with owners and admins.
  `seesOrgUsage` (spaces' contract, and the web shell's for a standing) says who does.

### Changed

- **Preview domains are a list.** `computers.previews.domains` (the first is where new previews go);
  `domain`, a string, keeps working as a list of one. Every preview's label answers on every preview
  domain, so `…-preview.copilotz.app` links keep working beside `pairz.dev`. Where many orgs are
  served, a preview's label is claimed as a name (`claimName`) rather than one host; previews made
  before are claimed that way once, as a deploy first starts (`computer.claimNames`).
- **The directory claims names.** `host.claim` takes `<name>.*`: that first label on every domain, a
  host's own claim coming first. An org's `directory` resource gains `claimName`, `releaseName` and
  `nameFree` (`host.free`).
- Published names and custom domains reach the app on hosts other than its own, so they need the
  app's own hosts named (`hosts`), as an app serving many orgs has.

- **Subscriptions pay automatically, in one order.** A turn runs each model on the person's plans
  that run it, in the plans' own order (a maker's plan before Cursor's), before any credits. There's
  no order for a person to keep.
- **Your AI shows a connected plan that runs none of the tiers' models** (Cursor's, say), tested on
  the first model it lists, instead of hiding it.

### Removed

- **A person's order of their plans.** `tiers.harnesses`, `modelChoice`'s `harnesses`, and Your AI's
  "Use my plans in this order" are gone, with `planList`'s `order`. A person's choice saved with an
  order still reads (its order passed over), and their next choice drops it.

### Fixed

- **A page bundled with `bundle()` draws again.** Since 1.0.0-rc.81 the web host and the widget load
  React's DOM client as they draw; split off by esbuild, its CommonJS names came only as the chunk's
  default, so the page stayed blank (`createRoot` undefined). Either shape is taken now
  (`hosts/web/dom-client.ts`), and a test bundles and runs it.
- **A voice line's call under `Deno.serve(runtime.fetch)`.** Its relay took the socket with Oxian's
  route upgrade, which only `listen` completes, so Deno answered Twilio's socket with a 204. It
  takes it with `ctx.upgrade()` now.

### Known limits

- A custom domain at a zone's apex needs a DNS provider that flattens a CNAME there (or an ALIAS); a
  domain stays the org's that verified it until it's removed, even if its DNS moves.
- Unpublishing leaves the job kept; stop it, or start it again without `keep`, to let it go.
- Another instance of the directory may answer an old claim for up to a minute after a change.
- Two people of one org publishing the same new name at the same moment may both succeed; the last
  one has it.

## 1.0.0-rc.81 — 2026-12-03

### Added

- **The sign-in page links the app's terms and privacy policy.** `signInPage.legal`
  `{ terms?, privacy? }` (URLs) puts a line under the ways in, "By continuing, you agree to the
  Terms of service and Privacy policy", each a link (in a tab of its own), as Google's review of an
  app's OAuth sign-in asks. Its words are the app's (`legal`, `legalTerms`, `legalPrivacy`, `terms`,
  `privacy`; in pt-BR in `ptBR`). Without it, nothing shows.

### Changed

- **Copilotz is now Pairz.** The package is `pairz` on npm and `@pairz/pairz` on JSR, the product
  packages `@pairz/work`, `@pairz/team`, `@pairz/billing` and `@pairz/directory`, the CLI `pairz`
  (`pairz init`, `pairz gen`), and the agent skill and plugin `pairz`. The website is
  https://pairz.ai, Compass is at https://compass.pairz.ai, previews are on `pairz.dev` and
  published apps on `pairz.app`. The default theme draws the new logo.
- **Your imports keep working.** `copilotz` and `@copilotz/*` keep working through 1.x: each is now
  a re-export of its new package at the same version (deprecated, gone in 2.0), with every entry
  point and `COPILOTZ_ABOUT` (now `PAIRZ_ABOUT`) as before. The `copilotz` command runs `pairz`, and
  in an app that depends on `copilotz`, gen writes `copilotz` as it did, so `copilotz gen --check`
  passes as it is.
- **Environment variables are `PAIRZ_*`.** Each `COPILOTZ_*` the code reads is read as `PAIRZ_*`
  first, then under its old name through 1.x, with one warning naming the new one: the computer
  program's `PAIRZ_CHROMIUM`, `PAIRZ_BROWSER_WINDOWS`, `PAIRZ_SEARCH_URL`, `PAIRZ_COMPUTER_STATE`,
  `PAIRZ_POOL_TOKEN` and `PAIRZ_BROWSER_DEBUG` (its installed service carries both names), the
  examples' `PAIRZ_EXECUTOR_KEY` and `PAIRZ_TRACE_SQL`, and the suite's `PAIRZ_TEST_POSTGRES_URL`,
  `PAIRZ_LIVE` and `PAIRZ_TEST_*`. The API snippet's key is `$PAIRZ_KEY`.
- **Moving to the new name**, when you like:
  1. `npm uninstall copilotz @copilotz/<name>` and `npm install pairz @pairz/<name>` (on Deno, map
     `"pairz": "jsr:@pairz/pairz@^<version>"` and `@pairz/<name>` in `deno.json`).
  2. In your code, `copilotz` becomes `pairz` and `@copilotz/` becomes `@pairz/`, in imports and
     `declare module`; `COPILOTZ_ABOUT` becomes `PAIRZ_ABOUT`.
  3. Rename the `COPILOTZ_*` variables you set to `PAIRZ_*`.
  4. The generated files: in `package.json` (or `deno.json`), `"#copilotz/*": "./.copilotz/build/*"`
     becomes `"#pairz/*": "./.pairz/build/*"`, and your imports of `#copilotz/plugins/…` say
     `#pairz/plugins/…`; in `.gitignore`, `tsconfig.json`'s `include` and your linters' ignores,
     `.copilotz/` becomes `.pairz/` and `copilotz-env.d.ts` becomes `pairz-env.d.ts`. Delete
     `.copilotz/` and `copilotz-env.d.ts`, run `pairz gen`, and commit what it writes. Until you do,
     gen writes where your app maps it (`.copilotz/build`, `copilotz-env.d.ts`), importing the
     package your app names. Scripts that say `copilotz gen` say `pairz gen`.
- **New names for new things; what's there keeps working.** What's stored or installed takes a
  neutral name, neither the old one nor the new, so a later rename never touches it; everything else
  says Pairz. What a release before 1.0 left moves where that's safe, and where moving could lose
  data or break what's installed, it stays where it is and is used there.
- **What 1.0 does on its first start** (nothing to do):
  - **PostgreSQL.** The lease's table `copilotz_lease` becomes `runtime_lease`. A deploy's new
    process takes the lease in the old table first (the old process hands over, as ever), and moves
    it only once it holds it; a view named `copilotz_lease` stays, so a process of an older release
    started later (the platform restarting the old revision, a rollback) waits on the same lease
    instead of taking one of its own. Keep that view until no release before 1.0 can start, then
    drop it (`DROP VIEW copilotz_lease`); and never run a release before 1.0 on a database 1.0 made
    (it has no view). The default schema is `app` for a new database; a store in `copilotz`, the
    default before 1.0, is used where it is, and the app says so once. To move it, stop the app, run
    `ALTER SCHEMA copilotz RENAME TO app`, and start it again. A schema you name is only ever that
    one. The tenant setting the views read is `runtime.tenant` (`SET runtime.tenant = 'org_1'` in
    `psql`), and the views are made again with it. SQLite's `$regex` function is `runtime_regex`.
  - **Signed links and sealed secrets.** The keys derived from the app's secret now take the salt
    `links`, and accounts' tokens and spaces' secrets the info `accounts v1` and `environment v1`.
    What was signed or sealed before still opens, until 2.0: links, web visitors' secrets (each the
    contact it was), MCP conversations (their contact and chat), invitations and sign-in codes,
    tokens and secrets. Sealed values are sealed anew the next time they're written; nothing is
    rewritten. `secretsOf` gives each of the app's secrets again, marked for `keyOf`, after its own:
    use them with `keyOf` only. A web visitor's chat starts over, as after a change of the app's
    secret, and every MCP call now looks up which of its conversation's ids is there. Rolling back
    to a release before 1.0 after 1.0 has run loses what 1.0 sealed anew (tokens it renewed, secrets
    changed) and what it signed (links, visitors' cookies): those can't be read by the older one.
  - **Computers.** On its next start (an update starts it again), the program moves its state from
    `~/.config/copilotz` to `~/.config/computer` (`%LOCALAPPDATA%\Copilotz` to
    `%LOCALAPPDATA%\Computer`; if it can't, it's used where it is), itself from `~/.copilotz/bin` to
    `~/.computer/bin` with the PATH its installer set, and, as it runs, its service:
    `local.computer` (launchd), `computer.service` (systemd) and the task `Computer` are installed,
    then `com.copilotz.computer`, `copilotz-computer.service` and `Copilotz computer` go. It stays
    the same computer, with no new code; a step that fails is said and tried again next time. Its
    spaces' folders stay where they are (`~/Copilotz/<org>`: they may hold absolute paths), and so
    does each one's own folder (`.copilotz`: agents' CLIs keep their sign-ins by its path); new ones
    are under `~/Computer` and `.computer`. Its binaries are `computer-<os>-<arch>`: a pool VM's
    startup script that downloads `copilotz-computer-linux-<arch>` from a release's manifest asks
    for `computer-linux-<arch>` from 1.0 (a VM on an older release updates itself from the app as
    before, and a cloud computer's disk keeps its folder). Its MCP server, as agents' CLIs see it,
    is `pairz` (`mcp__pairz__…`).
  - **Browsers.** Local storage under the old prefix (documents' unsent drafts, panels, the last
    chat of each space, a terminal's history) is read under the new one, and the service worker's
    old caches go. Cookies never had the name: nobody is signed out.
- **What an app changes, if it uses it:**
  - **CSS** that targets the toolkit's classes or variables: `.copilotz-*` is `.pairz-*`,
    `--copilotz-*` is `--pairz-*`, the layers `copilotz-base` and `copilotz-toolkit` are
    `pairz-base` and `pairz-toolkit`, and `<style precedence="copilotz">` is `precedence="pairz"`.
  - **Routes, files and headers.** `/__copilotz/…` is `/__pairz/…` (`/__pairz/hosts/resolve`,
    `/__pairz/previews/grant`, `/__pairz/grant`), the host's files under `/assets/copilotz/` are
    under `/assets/pairz/`, and a front vouches for requests with `x-pairz-front`. Through 1.x the
    app also takes `x-copilotz-front` and answers `/__copilotz/hosts/resolve`, and never passes
    either header on (to a preview's server). So a front (a Cloudflare worker) moves after the app:
    deploy the app on 1.0 with the front as it is, then switch the front to `x-pairz-front` and
    `/__pairz/hosts/resolve`. Never send `x-pairz-front` to a release before 1.0: it passes that
    header on to the servers previews reach. A front that ever sent both headers to one should
    change its secret.
  - **Dashboards and alerts.** Metrics are `pairz.*` (`pairz.job.duration`; Prometheus's
    `pairz_job_duration`, `pairz_events_total`), and the OTLP scope is `pairz`.
  - **MCP.** The widgets' read tool is `pairz_read`, and the widget's `_meta` keys `pairz/*`; an
    assistant that kept the tools' list sees the new name once it lists them again.
  - **The maintenance role** the docs make is `runtime_maintenance`, on schema `app`; one made
    before keeps working as it is.
  - **Agents' plugin and skill.** One installed under the old name (Claude Code's
    `copilotz@copilotz`, Gemini's or Codex's `copilotz` extension, the skill from
    `copilotzhq/copilotz`) stays as it is: uninstall it, and install `pairz` from `pairzhq/pairz`
    (README, "For coding agents").
  - The web tools' user agent is `PairzBot` alone. The repository is github.com/pairzhq/pairz, and
    the license's holder "Pairz Contributors".
- **An app whose computer program release can't be read starts all the same.** `computerDownloads()`
  at a URL it can't read (GitHub down, a release missing) used to fail the app's start; it says so,
  and the app offers no download or update until it starts again.

### Fixed

- **What's typed in a page's fields is taken, however the app's modules were loaded.** React's DOM
  client decides once, as it loads, whether the page's input events can be listened to. The web host
  and the widget imported it as they were themselves imported, so a process that imported them
  before there was a DOM (a server's module graph, a test before its page) never saw typing in a
  text field afterwards. They now load it as they draw, in the page; in a browser nothing else
  changes.

## 1.0.0-rc.80 — 2026-12-02

### Fixed

- **A page comes back on its own after its connection drops.** A network blip, a laptop waking, a
  tab left in the background or the app restarting could leave a page cut off for half a minute or
  more after it could connect again, with what it showed failing meanwhile. Three causes:
  - **It tried again up to 30 s apart** (Oxian's default backoff). The client now tries again soon,
    then at most 5 s apart, and at once when the browser says it's back online or its tab is shown
    again. What failed meanwhile shows again by itself, as before, once it's back.
  - **A ticket it couldn't get failed the page.** When the page needed a new ticket from
    `POST /connect` and the network was down, or the server busy or restarting (5xx, 429, 408), the
    page's first connection failed, or a later one waited for the next try. The web host now asks
    again (soon, then up to 5 s apart, at once when back online) until it has one, or hears the
    browser is nobody (401). Any other refusal is said, as before.
  - **A tab in the background was cut every minute or two** (`4403 lease_expired`). Chrome runs a
    hidden tab's timers about once a minute, so its heartbeats came later than the owner's 30 s
    lease allowed. The owner's lease is now 3 minutes, for every worker's connection: one lost
    without a close (a network gone, a laptop shut) is let go that much later, a computer's too.

## 1.0.0-rc.79

### Added

- **Who a message goes to, in the composer.** Beside the clip, a small chip shows who what's typed
  goes to, by the rule `chat.send` follows: the agents it mentions; else the agent waiting on an
  answer from you (with ↩); else the chat's own agent (a new chat's: who answers new chats). A tap
  starts an `@name` and opens the agent list. On a narrow box the name shortens, then only the
  avatar shows. `Composer` takes `usual` and `asking` for it; the conversation and home pass them.
- **Mentions look like mentions.** Each `@name` naming an agent here is marked in the box as you
  type (a layer behind the text; typing, pasting and the phone keyboard are unchanged), and
  Backspace right after one takes it whole, as in Slack.

## 1.0.0-rc.78

### Fixed

- **OpenAI (Responses) prompt cache.** Calls to GPT-6.2 models, ChatGPT's plan above all, reused
  little of their cache (10–26% in production). Two causes, both fixed in the Responses adapter:
  - The instructions now open the input as a developer message, inside the cached prefix. From
    GPT-6.2, top-level `instructions` come after the input and are billed uncached on every call. A
    server that refuses them there is sent them top-level, from then on.
  - Each agent's calls in a thread share a `prompt_cache_key` (a hash of thread and agent), sent too
    as the `session-id` header, which ChatGPT's Codex backend routes its cache by (as Codex does). A
    server that refuses the key isn't sent it again.

## 1.0.0-rc.77 — 2026-11-29

- **An agent that asks without waiting gets the answer.** When an agent sent a message to another
  agent with `waitForReply: false`, the other agent's answer was addressed to nobody, so the asker
  never heard back and its turn never resumed. Now the answer goes back to the asker and starts its
  next turn, so an agent can work on other things in parallel and pick the answer up when it comes.
  An agent's answer to an answer still goes back to nobody, so two agents can't keep answering each
  other (`maxHops` is off by default). The `send_message` description says so. Found in Compass: 32
  of 35 agent-to-agent asks in one channel had been sent without waiting.

## 1.0.0-rc.76 — 2026-11-29

- **Images reach plan engines on a fresh session.** When a plan session (Claude Code, Codex, Cursor,
  Antigravity) started fresh, only the last user message counted as new, and that is usually the
  turn's `<context>` message, so the person's message before it went into the text history and its
  image was dropped. The whole trailing run of user messages now counts as new, so images go as
  image blocks. Found testing an image sent to an agent on Cursor in Compass.

## 1.0.0-rc.75 — 2026-11-29

Threads: two fixes found testing rc.74 on a phone.

- **A thread opened on its own shows each reply once.** `message.conversation` added the replies of
  the subthreads hanging from messages in its lineage, and a subthread's lineage holds the message
  it hangs from, so its own replies came twice. It skips the thread itself and never returns a
  message twice.
- **A thread an agent opens with a person is answered.** `send_message` with `in: "subthread"` to a
  person made the thread with no agent, so what the person replied there went to nobody. The agent
  who asked is now in it. A reply in such a thread made before (no agents) goes to whoever wrote the
  message it hangs from, so existing threads work without migration.

## 1.0.0-rc.74 — 2026-11-29

### Threads under a message, like Slack's

Built on the records subthreads already had (`message.subthread`, a thread's `parent` and `fork`):
no data migration. Apps that don't opt in see no change.

- **Folded replies:** with `threads.replies: "folded"` (set by `chatChannels`), a subthread's
  messages leave the channel's timeline. The message it hangs from shows "N replies · who · when",
  and "writing…" while an agent answers there.
- **Opened beside:** tapping that opens the thread next to the channel on desktop, full screen on a
  phone (the panel staff notes use), with its own composer. Opened as a page (a notification's tap),
  it says which channel it's in and links back.
- **Reply in thread** on every message of a channel. The first reply makes the thread
  (`<message>:sub`, a fork of the channel at that message, in its space); if the message is an
  agent's, that agent answers there, else the channel's agents.
- **Also send to #channel:** a box in the thread's composer (off by default) also says the reply in
  the channel, marked "Replied in a thread", to nobody there, so no agent answers it twice.
- **Server:** `chat.send { under, also }`; `message.also`; `message.conversation { folded }`. Who
  may reply under a message is who writes in its space; contacts can't.
- **Context, unchanged:** agents in the channel see the ask and replies addressed to them, not the
  thread's back-and-forth; the thread sees the channel up to the message it hangs from.
- **Known gap:** two people sending the very first reply under one message at the same instant: one
  gets an error and sends again.

## 1.0.0-rc.73 — 2026-11-29

### Channels: a space's threads as Slack-like channels, by configuration

Same threads, same memory, agents and notifications; only how they're shown and started changes.
Apps that don't opt in see no change: chats stay as they were.

- **`chatChannels` (and `chatChannelsPtBR`)**, from `copilotz/web`: add it to the front end and a
  space's threads are channels: named, few, long-lived. No "New chat" (sidebar, rail, headers,
  palette); each space lists its channels by name, its starter ("general") first, with **Add
  channel** in the list, the space's header and the palette. Adding a name that's there opens it.
- **Landing:** opening a space goes to the last channel opened there on this device, else the most
  recently active, else the starter, made on first open. Back doesn't bounce
  (`go(path, { replace })`).
- **Other conversations:** routine runs, agents' new threads and older chats are listed apart,
  folded under the channels. Renaming one makes it a channel.
- **Server:** `thread.channel`, `thread.starter`; `chat.open { channel, starter }` (the starter at a
  fixed id, made once even when two open it together), `chat.rename { channel }`,
  `thread.recent { channel }`. The starter is never archived nor moved.
- **Agents:** `chat: { channels: true }` tells them to keep side work in subthreads and start a new
  thread only when asked.
- **Settings**, for apps that want their own mix: the page resource
  `threads: { create: "header" | "list" | "none", named, landing: "new" | "last", starter }`.
- **Permissions:** as for chats. Who may write in a space adds and renames channels; readers and
  contacts can't, and contacts don't list them.

## 1.0.0-rc.72 — 2026-11-28

An agent's message to a person in its own chat no longer pauses its turn: it's word while the agent
works, and the agent stops for their answer only when it says so. People are named by their names.

**Changes:**

- **`send_message` to a person in the same chat goes on.** It's said at once and the turn continues;
  until now every message waited for a reply unless the agent remembered `expectReply: false`, so a
  progress update could stop an agent until the person came back. To stop until they answer, the
  agent sets `waitForReply: true` (or asks in its answer, which ends its turn, as before). To an
  agent, or anywhere else (a subthread, a new thread, another chat or space), it still waits unless
  told not to. Permission requests (approvals) are unchanged: they always wait.
- **`waitForReply`** is the option's name now; `expectReply`, its old name, still works. The stored
  message field stays `expectReply`.
- **People by name.** The tool lists the people in the chat by their names (an id only for someone
  without one, or beside a name two people share), and takes a person by name, in any spacing or
  case, with or without `@`, or by id. Left out, `to` is the one person in the chat; with more than
  one, the agent is told to say who it's for (until now: `nobody called ""`).

## 1.0.0-rc.71 — 2026-11-27

Push notifications, in the library: a person turns them on per device, and is told when something
waits on them (an agent asks for their yes, a message is to them) while no tab of theirs shows the
app. Off in every app until it's given a VAPID key pair.

**New:**

- **The `push` plugin** (`copilotz/plugins/interfaces`; `pushWeb` from
  `copilotz/plugins/interfaces/web`). Each device's subscription is its person's alone, changed only
  through `push.subscribe` and `push.unsubscribe`; its endpoint and keys are private. `push.send`
  `{ person, notice }`, for the app's own code only, encrypts for each device (RFC 8291,
  `aes128gcm`) and signs with the app's key (RFC 8292 VAPID), on WebCrypto alone (Deno, Node, Bun);
  a device its push service says is gone (404, 410) is forgotten. Its settings, `resources.push`:
  `publicKey`, `privateKey` (make a pair once with `vapidKeys()`, and keep it: a new pair breaks
  every subscription) and `contact` (`mailto:` or `https://`). Without a pair, push is off.
- **When it notifies:** an `approval` a person answers ("<agent> asks for your yes", with what it
  would do), and a message whose `to` names them (an agent's reply in a chat they left, a person
  writing to them, a mention): the sender's name and its first words; a tap opens the chat, and one
  from the same chat replaces the last. Never their own message, an agent's private step, anything
  over five minutes old, or while a tab of theirs shows the app: each signed-in tab says so
  (`push.looking`, `reportLooking`) as it shows and hides.
- **The service worker** shows each push and, on a tap, focuses the app's window and moves it to the
  notice's page (same-origin only), or opens one.
- **Notifications**, in the person's menu: this device's switch, why it can't be on (blocked, not
  installed on an iPhone's Home Screen, unsupported, not set up), and their other devices to turn
  off. English and Portuguese.
- The `bell` icon.

## 1.0.0-rc.70 — 2026-11-26

A hotfix on rc.69: on a phone, the composer's tier picker no longer pushes the mic and send buttons
out of the box, and a person's images reach the plan engines that read them instead of being
dropped.

**Fixes:**

- **The composer keeps attach, mic and send.** Its row gives way instead: the controls beside send
  may shrink (`min-width: 0`), and the tier picker shortens with an ellipsis. In a narrow composer
  (under 520px of its own width, a phone or a side panel; `.chat-box` is now the `chat-box`
  container) the picker shows the tier's name without its price.
- **A plan engine gets a message's images.** The `engine` model adapter takes images
  (`media:
  ["image"]`) and sends them as ACP image blocks beside the words, to Claude Code, Codex,
  Antigravity (`agy acp`) and Cursor, whose runner now passes them to the SDK
  (`send({ text, images })`) and says it takes them (`promptCapabilities.image`). Grok runs
  `grok -p`, which takes words only: its images are named and left out ("… isn't shown: this model
  can't read image files"), as before. Until now every plan engine was told that.

**New:**

- `Menu`'s `text` may be any node, not only a string (a string reads as before).

## 1.0.0-rc.69 — 2026-11-26

A Processor can act on its own authority, as a named grant, and a new one can start at the log's end
instead of replaying it. The runtime refuses code going beyond its actor in its own words, and the
access plugin keeps its people-facing ones.

**Breaking:**

- **`labels.elevate` may answer a string,** what the code would go beyond, which refuses it in those
  words (`"<action>" goes beyond <string>`). `true` still lets it go on and `false` refuses it, now
  as going beyond "what the actor it acts for may do". Only `true` is a yes. The access plugin
  answers "what everyone in this conversation may see", so its refusals read as before.
- **`copilotz.elevated.ops` also counts ops made as a named grant acting for nobody,** under that
  grant: a Processor's `as`, and a grant the system's own work takes (an Action with `as` called by
  a declared schedule).

**New:**

- **A Processor's `as: "<grant>"`.** It runs as `{ kind: "system", id: "<grant>", in }` instead of
  as the event's actor: for nobody (no `via`), where the event was. The owner holds its deliveries
  to that grant. Its writes and calls are on the record as the grant, each caused by the event it
  handled, and code going beyond from it asks the labels nothing (it goes beyond no one). It reads
  as the grant; `ctx.as(event.actor)` reads as whoever acted. A name that isn't one fails at
  startup, as an Action's does. This is for what an app's own rules do when an event comes,
  whoever's event it is: a Processor that hears an agent's reply in a chat shared with a contact,
  and moves the chat to people, can now call `chat.move` as its grant. Without `as` it runs as the
  agent, and is refused as an agent's tool is: an agent's turn is itself a Processor, so the
  exemption is declared, not every Processor's.
- **A Processor's `start: "now"`.** With no saved position, it starts at the log's end instead of
  its first event, and that position is saved before anything is delivered: a crash before its first
  delivery doesn't move it later. A saved position is never moved, so after downtime it still gets
  what it missed (at least once): an effect that mustn't come late checks `event.at`. Each store has
  its own end, so in a pool of runtimes each tenant starts at its own, when first opened with it.
  Without `start`, a new Processor starts at the first event, as before.
- `describe` says a Processor's `as` and `start`.

**Docs:**

- Renaming a Processor replays the log and runs its nested calls again, since its position and its
  calls' ids are kept by name. To rename one, let it catch up (lag 0), then deploy the new name with
  `start: "now"`. The reference's Processors, the architecture's events and owner pages, and the
  spaces and chat plugins' docs say how `as` and `start` work, and why a Processor's exemption from
  the contact rule is declared.

**Known limits:**

- **`start: "now"` finds the log's end by reading on from the furthest saved position.** A store
  with a long log and no saved position at all reads all of it once, at the first start with such a
  Processor.
- **A rename with `start: "now"` skips what the old name hadn't finished** when the new owner took
  the store: let the old one reach lag 0 first.

## 1.0.0-rc.68 — 2026-11-26

Each plan says which models it runs, and plans first goes by its list instead of names kept by hand.
Antigravity, which names its models its own way, now runs them.

**Breaking:**

- **`computer.connected` answers `{ plan, models }` for a plan with a known list,** and the others
  by name, as before. Code that read its answer as names reads `.plan` for those.

**New:**

- **A plan says which models it runs.** Antigravity, Grok Build and Cursor list the models the
  person's plan runs, by their own names, when the computer says its plans' status: Antigravity in
  the session its sign-in check starts, Grok Build in `grok models`, Cursor from its SDK. The
  computer's record keeps each list (`engines.<engine>.models`), and `computer.connected` answers
  such a plan as `{ plan, models }`, the others by name as before (`PlansConnected`). The tiers
  plugin keeps the lists: a turn's chain goes as `{ model, harnesses, served }` (`tiers.model` adds
  `served` only where a plan said one), and so do a tier's price for the person looking (`yours`)
  and the model a test of a plan tries. A plan with a list runs a model its list has by the model's
  API name (`gemini-4-neon`), or by that name and the entry's `effort` (`gemini-4-hydrogen-high`),
  the name it's then asked by; with both, the one with the effort first. Its `serves` map isn't
  consulted then; a plan without a list (Claude Code, Codex, ChatGPT) uses its map, as before. The
  model's catalog entry stays the API's, for its prices and limits.
- **Cursor's hand-copied list is gone.** Until its computer says its list, `cursor-plan` serves
  every maker's models by the same names (`anthropic/*`, `openai/*`, `google/*`, `xai/*`), as
  `gemini-plan` serves Google's. An entry naming `cursor-plan/…` stands for Cursor's own model.

**Fixed:**

- **Antigravity runs the models it has, by its own names** (rc.67's known limit). It names them with
  the effort in the name and has no Gemini 4 Neon, and rc.66 asked it by Google's API names: each
  turn tried it first among Google's models, it said it doesn't run that one, and the next plan or
  the API answered. A model its list lacks now skips it without asking its computer, and one it
  lists with the entry's effort runs on it.
- **The connect flow tests a plan on a model it runs.** Its test model was fixed as the flow opened,
  before the plan's sign-in said its list: Antigravity was tested on Google's API name and failed.
  The test now waits until the app's listing shows the plan connected, and runs on the model listed
  there.

**Known limits:**

- **A plan's name that follows neither rule isn't matched** (`claude-opus-4-6-thinking`: neither the
  API's name nor it with an effort). That model runs there only where a chain names it on the plan
  (`gemini-plan/claude-opus-4-6-thinking`).
- **A model a plan names only with its effort** (Antigravity's `gemini-4-hydrogen-high`) runs there
  only for an entry that sets an effort it has.
- **A computer on a program older than rc.68 says no list,** so its plans go by their `serves` maps
  (Antigravity by Google's API names) until it updates.
- **A connected plan whose list runs none of the tiers' models doesn't show among Your AI's plans.**
- **Cursor's status asks Cursor's servers for its models,** for up to 10 s.

## 1.0.0-rc.67 — 2026-11-26

A fix to rc.66's plans first: a turn whose first plan failed ran on the app's API, though another of
the person's plans could answer.

**Fixed:**

- **A turn's next plan runs, instead of getting the first one's failure.** A plan's prompt had the
  same id for every plan and model in a turn, and the computer, which keeps its prompts by id for
  all its plans, handed each next plan the first one's answer: its failure, in a fraction of a
  second. A model one plan didn't run (Antigravity, asked for Gemini 4 Neon) then skipped every plan
  after it, to the API, at the app's cost. A prompt's id now names its plan's engine and its model
  too, so each plan in the turn is asked; a step tried again keeps its id.

**Known limits:**

- **Antigravity runs no model by its API name yet.** It names its models its own way, with the
  effort in the name (`gemini-4-hydrogen-high`), and rc.66 asks it by Google's. Each turn asks it
  first among Google's models, it says it doesn't run that one, and the next plan or API answers.
  rc.68 asks each plan which models it runs.

## 1.0.0-rc.66 — 2026-11-26

Agents run on the plans people already pay for, before the app's API. For each model a tier names, a
person's connected plans come first, in their own order, and Grok Build and Cursor join Claude Code,
Codex and Antigravity. A person connects their plans in one flow, with no terminal and a button for
every failure, from Your AI, which replaces Connected accounts. A tier is priced at what the person
looking would run, a cloud computer says what it costs, and a call that wakes one says so. Rare
cases are known limits, listed below, not code.

**Breaking:**

- **`account.uses` is gone,** with the `accounts.uses` View, the line it drew over the composer
  ("Runs on your ChatGPT Plus plan"), and the types `Uses`, `Use` and `UsesParams` from
  `copilotz/plugins/access`. It read only the first of an agent's own models. The tiers' composer
  line says what a chat's agents run on, and what it costs.
- **`tiers.model`'s answer** is `{ model, harnesses }` in an app with plans: code that read it as a
  list reads `.model`. An app without plans gets the list, as before.
- **`/accounts?signin=<engine>` no longer opens a sign-in.** Link
  `/accounts?connect=<plan or provider>`: it opens the connect flow.

**New:**

- **Plans first, native first.** A tier names models, and each turn runs them on its person's plans
  first: for each model, in the chain's order, every plan of theirs that serves it, in their order;
  then the APIs, as the chain lists them. Each plan serves its own maker's models: Claude Code
  Anthropic's, ChatGPT (on the server, then through Codex) OpenAI's, Grok Build xAI's, Antigravity
  Google's. Someone with only ChatGPT gets `chatgpt/…sol` before Anthropic's API. A plan at its
  limit hands over to the next plan while there is one.
- **Which models a plan serves** is data on its provider: `harness: { order, serves, plan }`.
  `serves` maps API ids, or a whole provider (`"anthropic/*"`), to the plan's own names, and `plan`
  is the name people know it by ("ChatGPT"). The default order is Claude Code (10), ChatGPT on the
  server (20), Codex (30), Grok Build (40), Antigravity (50). A model list given `harnesses` runs on
  them first; an entry naming a plan (`claude-plan/…`) stands for its model on plans only.
  `models.check` answers what a list would try, in order.
- **A person's order of their plans.** `tiers.harnesses` `{ harnesses }` sets it, kept on their own
  tier choice: theirs first, the rest after. It ranks the plans that serve one model; the tier's
  model order still comes first. `modelChoice.harnesses` lists the app's plans in their order, each
  with the plan it's on and whether they have it.
- **Which plans a person has** is asked on each turn, through the `connectedPlans` resource:
  `account.connected` answers for their connected accounts, and `computer.connected` for plans
  signed in on a computer of theirs that's on or wakes (none while nobody's there).
- **Grok Build: `grok-plan`.** A fourth engine, `grok`, on a person's Grok plan: `grok -p` as only
  the engine (the agent's prompt, none of its tools, no memory, subagents, plan mode or web search),
  the session's MCP server alone, its own `HOME` and `GROK_HOME`, never an xAI key. A prompt that
  offers it tools of its own fails before the model acts. It signs in by device code, reports its
  status with `grok models`, signs out with its own `grok logout` and installs with its official
  installer. It serves xAI's models by their own names, at no cost to the app.
- **Cursor: `cursor-plan`.** A fifth engine, `cursor`, on a person's Cursor plan, which has no CLI:
  Cursor's SDK (`@cursor/sdk@1.5.0`), installed into the engine's home by Sign in, run with Node by
  a runner the program writes beside it, an ACP agent itself. A session is a Cursor local agent with
  none of Cursor's tools but MCP's, the session's MCP server alone, resumed in a later process. The
  agent's instructions go on top of Cursor's own prompt, as the session folder's one rule
  (`.cursor/rules/agent.mdc`, always applied). Its sign-in is Cursor's (a link, nothing pasted
  back): a user API key kept in its home. It serves the makers' models Cursor runs by the same names
  (Claude, GPT-5.x, Gemini 4, Grok 4.x), last among a person's plans (60), at no cost to the app.
- **One connect flow.** "Connect your plans" opens for the plans its door picked: a plan's card on
  Your AI (Connect, Fix), the address `/accounts?connect=<plan or provider>` (every fix-it link), or
  a step of the app's welcome, which picks several at once. It asks where the plans run only when
  one runs through an app on a computer and the person has none that can: in the cloud (made in a
  click by a computer kind's `add.quick`), or on this computer (on a desktop browser, saying it
  needs one line in a terminal, once). Then one checklist: the computer readied, then one line per
  plan, one at a time, through its phases: its CLI installed as it signs in, signed in, and a test
  answered on it. Every failure ends in Try again; a laptop that's off also offers a cloud computer.
  A command shows only when an installer failed or can't run (Windows), with its output and the
  computer's Terminal a click away.
- **`computer.prepare`** `{ computer }` readies one of the person's computers for plans, checking
  each time, never from the record: woken (a cloud computer), its program brought to the app's
  release (a cloud computer is restarted on a new VM through `computerWake`'s new `sleep`; a laptop
  is offered the release and waited for), then what its CLIs are now, kept on the computer field by
  field. It fails `computer_shared` or `offline`, saying why. A finished sign-in says whether its
  CLI is there (`installed`).
- **`llm.test`** `{ model }` tries one model the person's own plan pays for (a provider tagged
  `paid: "subscription"`), to show it answers there. It never spends the app's key.
- **Your AI.** The accounts page lists other front ends' sections first, then "Other accounts", then
  the person's own API keys. A section with `plans: true` shows the accounts that pay for models
  among the plans. Computers' front end adds Your plans (a card per plan the app uses: where it runs
  now and its backup, its limit, one action; in the person's order, from the tiers' `planList`) and
  Your computers (each one's state, the plans it runs, its month, its Terminal). In the flow,
  ChatGPT on the server's line is the `accounts.connect` View: a button that opens the account's own
  dialog. The page's frame and its connect dialog are in Brazilian Portuguese too.
- **The welcome's step.** `computer.plans.welcome`, for chat's `welcome` resource: "Which AI plans
  do you have?", then the flow.
- **A plan at its limit** is kept on the computer (`engines.<engine>.limited`) until a call there
  answers. Your AI says since when.
- **Pool VMs update themselves.** A free pool VM says what it is (`POOL.info`) and takes the app's
  newer release (`POOL.update`), as a laptop does, then ends for its service to start it again. An
  app offers it with `offerUpdate(ctx, POOL_KIND, vm)` in its pool's `ready`.
- **What a message costs you.** Tiers price a typical message for the person looking, at the first
  model their turn would try, plans first. On one of their plans a kind of work costs them nothing
  (`ModelShown.plan`), and a tier says what it comes to for them (`TierShown.yours`). The composer
  reads "Everyday · on your plans · model $0", or "Everyday · 2¢" with no plan connected. `price`
  stays what it costs on the app's models: the org's and a space's pages, which choose for others,
  show it.
- **What a cloud computer costs.** `computer.cost` (a query, `{ computer? }`) says what one of the
  asker's computers the app keeps costs them, or a new one: an hour awake; how long it stays awake
  after; its disk a month; how far the plan's credits go after a month's disk; and this month so
  far, from the usage ledger. The `computer.cost` View says it in a line, by mode (`price`, `cost`,
  `month`). The app gives the prices: `computerWake.prices` names its query (`ComputerPrices`).
  Nothing is priced in Copilotz.
- **Waking, said.** A plan's call that wakes a computer says so first: a `waking` model chunk, with
  the app's estimate (`computerWake.estimate`: `{ seconds, slower? }`). Chat shows "Waking the
  computer… (about 5 seconds)", or that it takes longer at this hour, then "Still waking the
  computer…" past it.
- **`runtime.lost`**, a promise that resolves once another owner took the store, with the epoch it
  held and the line it logged (the `Lost` type), after the runtime has stopped. `close()` after it
  resolves without saving anything. Calls in the process (`call`, `query`, `emit`, `render`,
  `bytes`) are refused with `fenced`, and so is a call whose job the loss cut short (it was
  `executor_lost`).

**Changed:**

- **Your AI replaces Connected accounts,** at the same address (`/accounts`). The user menu and
  messages that said "Connected accounts" say "Your AI".
- **The sign-in dialog is gone,** with its per-computer rows and the install command it always
  showed: the connect flow replaces them. Its words go with it (`computers.signIn…`, `install…`,
  `row…`, `shared…`, `step…` and others).
- **Check, don't remember.** Once a plan's call has woken a computer, it asks what the plan's CLI is
  now, and keeps it. One that isn't signed in any more is passed over for the next computer at once.
- **A running step is use.** A plan's step touches its computer every minute while it runs, and once
  more when it ends, so the app's idle check never puts it to sleep mid-step.
- **Your plans' words.** Your plans says "Your plan pays for the AI.", and, where the app keeps
  computers, "A cloud computer you use for it is charged while it's awake.", in place of "Nothing is
  charged here for those calls."
- **Model chunks.** `LlmChunk` has `waking`. `generate` passes it on without counting it as written,
  so a call that fails after it still hands over to the next model.
- **`listen` and `serve` exit the process when the runtime they serve loses its store.** `listen`
  does when it serves a runtime's own `runtime.fetch` (a function that calls it is any handler);
  `serve` when its app's `lost` resolves, as a lost lease already stopped it. Both stop listening
  and say code 1 to `stopped`, whose default is now to exit the process with the code it's given (it
  was to do nothing), for `serve`'s handover and signal too. An app that passes `stopped` (the docs'
  `pool.close().finally(() => process.exit(code))`) keeps doing what it says. With `Deno.serve`, add
  `runtime.lost.then(() => Deno.exit(1))`.
- **A pool keeps a lost org's runtime answering 503** (`runtimes`): `get` hands it as it is without
  counting as use, and the pool forgets it `idleMs` after the loss, opening it again on the next
  use. It doesn't take the org straight back, which would have two processes trading it on every
  request; the process keeps serving its other orgs. Why, and how an app that runs one process for
  every org stops the process instead:
  [the tenancy design](design/tenancy.md#many-orgs-per-process).

**Fixed:**

- **A laptop that's off came before an asleep cloud computer.** Once none of a person's computers
  was online, a plan's call went to the signed-in one seen last, so a closed laptop sent the call to
  the API instead of waking the cloud computer. There's one order now (`servingOrder`): online
  first, then those the app keeps, then the rest.

**Known limits:** rare cases left to the app on purpose, a line each
([the plans guide](docs/guides/agents-on-peoples-plans.md#known-limits)).

- **Plans first:**
  - With one plan, a tier's checker can run on the same maker's models as its builder.
  - A plan at its limit is tried first on each call until it resets: it fails in seconds.
  - Plans run at their CLI's own effort, whatever the chain says.
  - Antigravity serves Google's models; others once their names are checked.
  - Grok Build reaches an agent's tools through its own search (a few more model turns), keeps its
    built-in skills in its prompt, and keeps a copy of each session at xAI.
  - Cursor's own prompt stays underneath the agent's instructions; a call takes about 15,000 input
    tokens of the person's plan; it needs Node 22.13 or later on the computer; what each agent's use
    costs isn't available, only its tokens.
- **Connecting plans:**
  - On Windows a plan's CLI is installed from the computer's Terminal: the flow shows its command.
  - "On this computer" needs one line in its terminal, once: the program's download isn't signed
    yet.
  - A cloud computer awake on an older program when a plan is set up there is restarted: the jobs it
    keeps start again; others stop.
  - A computer that can't be brought to the app's program is used as it is.
  - A computer shared with others' agents doesn't run plans: Your AI shows such a plan as not
    connected, and Connect sets it up on another computer, or a cloud one.
  - The flow connects a plan's first way in: ChatGPT through Codex isn't offered beside ChatGPT on
    the server.
  - The flow signs a plan in on the person's best computer: a backup is one they've signed in on
    before.
  - A test of a model the plan doesn't include shows as a failure, in the provider's words.
  - ChatGPT on the server doesn't show its limit on its card.
  - With tiers, the cards follow the app's tiers, not tiers an org saved of its own.
- **Costs and waking:**
  - The estimate takes a plan as it last said: a plan at its limit still shows $0.
  - A wake's time is an estimate: past it, the notice says "Still waking…".
  - A tool run on the server for longer than a cloud computer stays warm lets it sleep between
    steps: the next step starts a fresh session, given the whole conversation.
  - A CLI removed while its computer is awake still shows as signed in until the computer is asked
    again.
  - "This month" is the calendar month in UTC, and the disk shows at its monthly price, at the app's
    disk size now.
  - "Covers about N hours" counts the plan's credits, not what's left of them.
- **A runtime that lost its store stops serving, at once and loudly.** When a second process opened
  the store (an instance the platform added, a deploy without the lease), the first one was fenced
  but went on answering: every webhook it was sent got a 200 and was never recorded, and an idle one
  never noticed. Now the first one finds out at its next write, or within 5 seconds while idle
  (`fenceCheck` on `createRuntime`, in ms; `false` for a store no other process can open), and stops
  for good: every request gets a 503 with `retry-after: 5` (routes, webhooks, `/health`, sockets'
  upgrades), its sockets are moved off so clients reconnect to whoever serves next, its executors
  and workers are let go, its timers and Processors stop, and nothing more goes to the store. It
  logs one line saying which store (a SQLite file's path, a PostgreSQL schema and tenant, never a
  URL), the epoch each holds, and that it stopped. Senders that retry a 503 reach the owner, so a
  second instance costs seconds and delayed messages, not lost ones. Run one instance per store all
  the same (Cloud Run's maximum instances 1): see
  [One instance per store](docs/architecture/topology.md#one-instance-per-store).

**Docs:**

- [Agents on people's own plans](docs/guides/agents-on-peoples-plans.md) has "Plans first",
  "Connecting plans: one flow" (readying a computer, a missing CLI, a test on the plan), "Your AI",
  "Which computer a call runs on", "A plan at its limit", "Waking a computer" and "What a plan
  costs", with Grok Build among the providers. The reference's "Models and providers" says how plans
  come first.
- The plugins' reference pages show rc.66's Actions, queries, Views and fields: accounts, chat
  (`live`'s `waking`), computers (`computer.prepare`, `computer.cost`), models (`llm.test`) and
  tiers.
- The "Computers and plans" group of `AGENTS.md`'s "Find it" index has lines for plans first, Grok
  Build, the connect flow, Your AI, readying a computer, a plan's test, the welcome's step, pool
  updates, waking and costs.

**Upgrading:**

- **An app that keeps cloud computers** (a pool of VMs) adds three things for the connect flow:
  - `add.quick` on its computer kind (`computerKinds.<kind>.add.quick: { action, input }`), so "In
    the cloud" makes one in a click;
  - `computerWake.sleep`, an Action that puts one to sleep now (`{ computer }`), so
    `computer.prepare` can restart one awake on an older program on a new VM;
  - `await offerUpdate(ctx, POOL_KIND, vm)` in its pool's `ready` (from `copilotz/plugins/compute`),
    with the `downloads` resource in that runtime, so free VMs take the app's release.

  `computerWake.estimate` (the waking notice's time) and `computerWake.prices` (the costs) are
  optional: without them, the notice says "Waking the computer…" with no time, and nothing is
  priced.
- **Write plan chains as models.** Name models (`anthropic/claude-opus-5-5`), and each person's
  plans come first by themselves. Chains that name plans (`claude-plan/…`) keep working, on plans
  only.
- **Code that reads `tiers.model`'s answer** in an app with plans reads `.model`. A page that showed
  `accounts.uses` shows the tiers' composer line.
- **Words:** an app's own words for the sign-in dialog's keys do nothing now: give its words for the
  connect flow's and Your AI's keys instead (`hosts/web/WORDS.md`).
- **The computer program:** one older than rc.66 has no Grok Build: Sign in says it doesn't know it
  until it updates.

## 1.0.0-rc.65 — 2026-11-25

This release finishes what rc.64 postponed. A retried Action finds the nested calls it completed,
wherever it makes them, so both of rc.64's known issues are fixed and none are left. The web toolkit
asks before going on and edits a record in a dialog. Chats can be archived, and a new message brings
one back. Date ranges go to the second, and typed dates are read back. A cloud computer keeps what's
installed in its home, so a plan's CLI is still there after it sleeps; Sign in installs a missing
CLI, and a plan signs out on one computer. Rare cases are known limits, listed below, not code: the
code stays small.

**Breaking:**

- **Nested-call ids change form.** A nested call's id is now `<caller>.<action>#<n>.<inputHash>`,
  and a Processor's timers are `<event>:<processor>:timer.<n>`. rc.65 doesn't read the records rc.64
  kept under the old ids, so finish work in flight before upgrading (Upgrading, below). Code that
  read a position from an id must read `cause` and `data.action` instead.

**New:**

- **Asking before going on.** `useConfirm()` asks from a handler: draw its `dialog` once, then
  `await confirm({ title, message, danger, onConfirm, toast })`. It's `true` once confirmed and
  done, and `false` when cancelled. `ConfirmDialog` is the same question as a component, for a
  dialog View at an address. One element is one question, so give it a `key`. An async `onConfirm`
  keeps the dialog busy. If it fails, the dialog says why and stays open to try again. With
  `danger`, the button is destructive and Cancel has the focus. Questions belong to the component
  that asks: when it unmounts, a question still waiting is answered no and never shows.
- **A record in a dialog.** `RecordDialog` adds or edits one record: a `Dialog` holding a `Form`,
  its fields bound to a draft by `form.text`, `form.number`, `form.checked`, `form.radio`,
  `form.value` and `form.list`. Save gives `onSave` a `RecordChange`: a new record's `values` for
  `insertOne`, or a stored one's `set`, `unset` and MongoDB `update` for `updateOne`. An untouched
  field is never in it. An emptied text, number or choice is an `unset`, and an emptied list is
  `[]`. A save runs to its end on the record it started on. The `EntityDialog` planned for rc.64
  ships as `RecordDialog`.
- **Refused fields.** A save refused by its field (`detail.field`) shows under the `Field` whose
  `error` is `form.error(name)`, in the words `errors` gives for it. With a plain `Form`,
  `refusedField(error)` reads the field.
- **Dialog options.** `Dialog` takes `busy` (Escape, the backdrop and its × wait), `isolated` (it
  answers only its own close and Escape, not those of a dialog shown inside it), `role`
  (`"alertdialog"`) and `aria-describedby`. Confirmations and record dialogs are always isolated:
  dismissing one never closes the `Dialog` or `Drawer` it's shown in.
- **Archiving a chat.** `chat.archive` (`{ thread, archived, latest? }`) puts a chat away for
  everyone who sees it, as its title is. A person who may write where the chat is archives it from
  its header's menu, a Chats tab row's menu or the command palette, or with `/archive` in the
  terminal. Lists leave it out, with its staff notes and subthreads: `thread.recent`, and so the
  sidebar, the Chats tab, the palette until you search, `/threads` and agents' `list_conversations`.
  Nothing in it changes, and it still opens by its link.
- **Archived chats, listed and brought back.** `thread.recent` with `archived: true` lists them, as
  do a folded "Archived" at the end of the Chats tab (read only once it's opened or the tab is
  searched) and `/threads archived`. The palette finds them while searching. Restore brings one back
  (`archived: false`, `/restore`), and so does any new message in it, its notes or a subthread, in
  that message's own commit: a customer writing on WhatsApp reopens their chat.
- **Nothing new is archived unseen.** Front ends pass `latest`, the newest message they drew (`null`
  for none). Archiving is refused (`conflict`) when anything in the conversation is newer: the chat,
  its notes, or its subthreads at any level. The archiver's own messages count as seen.
- **Ranges to the second.** `DateRangePicker` with `seconds` takes each end to the second
  (`YYYY-MM-DD HH:mm:ss`); a preset runs from `00:00:00` to `23:59:59`. From and To each hold the
  end's day and time, typed or pasted whole. The field, the foot, From and To write the ends with
  one pattern, which reads them back: the app's `format` when it can be read back, else the page
  language's own, with its clock (12-hour in American English) and a four-digit Gregorian year. Text
  that can't be read, or a range that would end before it starts, is marked and keeps Apply off, so
  what's shown is what's saved. A typed end stays within `min` and `max`, and within 200 years of
  `today` where they don't bound it, so a Buddhist or Persian year typed out of habit is refused.
- **Typed day-times read back.** `parseDayTime(text, pattern, locale)` reads what `formatPattern`
  writes with the same pattern, in any language, for years 0000 to 9999: any case and spacing, names
  without their final dot, the language's digits, seconds left out. It refuses what isn't one real
  day and time (`31/02`, 13 PM), a two-digit year (it never guesses the century), and text that
  could be two day-times. `patternProblem(pattern)` says why a pattern can't be read back (`yy`,
  month names of a calendar other than the Gregorian one), and `dayTimePattern(locale)` is the
  language's own pattern.
- **A wall-clock time's moment.** `dateOfDayTime(value, timeZone)` is the `Date` a day-time names in
  a time zone, by Temporal's "compatible" rule: a time the clocks skip moves forward by the gap, and
  a time they repeat is its first pass, as `new Date(…)` does in the page's zone. With no zone, it
  reads the page's clock as `Date` does (`TZ=GMT+3` is three hours behind UTC).
- **A cloud computer keeps what's installed in its home.** In pool mode, a computer's work (its
  terminal, jobs, the plans' CLIs and its browser) runs with `HOME` on its own disk (`<disk>/home`),
  npm's global prefix under it (`NPM_CONFIG_PREFIX`), and both their programs' folders first on the
  `PATH`. Claude Code from its installer, Codex from `npm i -g`, and anything else installed there
  is still there on its next wake, on a new VM, signed in as it was. A person's own computer keeps
  their own home.
- **Sign in installs a missing CLI.** On macOS and Linux, a computer whose plan CLI is missing
  offers "Install Claude Code and sign in", on the plan's card and in the sign-in dialog. The dialog
  says what it runs there, and the click is the consent. `computer.engine.login` with
  `install: true` runs the plan's official installer (the app's own command, never the caller's) in
  the computer's home, then the sign-in. An installer that fails shows what it said last and the
  command to run by hand. Windows keeps the instructions.
- **A plan signs out on one computer.** `computer.engine.logout`, from the menu of the computer's
  line on the plan. Claude Code and Codex run their own sign-out in the folder the computer program
  keeps for them, and the folder goes when that fails. The person's own `~/.claude` and `~/.codex`
  are never touched. Antigravity can't be signed out from here (`unsupported`): its sign-in may be
  in the system's keyring. A cloud computer wakes to sign out; a laptop must be on.
- **Words**, in English and Brazilian Portuguese: `toolkit.confirm`, `toolkit.delete` and
  `toolkit.notDone` for the dialogs; `computers.installAndSignIn`, `installRuns`, `stepInstall`,
  `installFailedTitle`, `installFailedText`, `signOut`, `signOutFailed`, `shareSignedIn` and
  `shareOwnWarning` for plans on computers.

**Changed:**

- **A cloud computer signed in to a plan isn't shared with others' agents.** `computer.share` and
  `computer.move` refuse it a desk where agents answer to whoever they work for, outside a Personal
  space, while it last said it's signed in to a plan (`plan_signed_in`). Its person signs out of it
  first; the share dialog says so, with a link to the plans. A person's own computer may still be
  shared, and the dialog says what that means: the space's agents can read everything on it, its
  owner's own sign-ins included. A computer shared with others' agents still runs nobody's plan.
- A shared computer's line in the sign-in dialog says "Your plan runs on your own computer. This
  shared one runs your agents' tools." (`computers.rowSharedSomewhere`).

**Fixed, here since rc.63 or before:**

- **A retried Action finds the nested calls it completed,** wherever it makes them (rc.64's first
  known issue). A nested call's id names its caller, the Action, how many calls of it with the same
  input the caller made before, and its input's hash, instead of its place among all the caller's
  calls. Calls of other Actions or inputs no longer make a completed call run again, whether they're
  refused or allowed on the retry, added, or started in another order. Identical calls are matched
  in the order they're made: the same call made twice is still two calls, and an identical call made
  earlier takes the lower number. A call a synchronous `allow` refuses takes no number, as before,
  so the same call made next through a grant is found whichever way the permission went. One an
  asynchronous `allow` refuses keeps the number it took before waiting.
- **Two Processors handling one event keep their calls and timers apart** (rc.64's second known
  issue). A delivery's calls are named under `<event>:<processor>`, and its timers are
  `<event>:<processor>:timer.<n>`. One Processor's call is no longer answered from another's record,
  and one's timer no longer replaces another's. An unrecorded Action's calls are named under its
  caller's Processor or branch.
- **From and To are read when they're done, here since rc.54.** In `DateRangePicker`, each keystroke
  that made a valid day moved the range, and Apply took the moved end: typing `2` on the way to `20`
  in To moved From to the 2nd. From and To are now read only when they're left, on Enter, or on
  Apply. Text that isn't a day stays as typed, marked, and Apply is off until it's put right. A
  field left empty is its end again, and a field's own text always reads as its end. With a first
  day picked, To is empty until the second is; where rc.54 couldn't read an end's text back
  (Arabic's short date, a function `format`), it kept showing the old end.

**Known limits:** rare cases left to the app on purpose, a line each.

- **Confirmations and record dialogs**
  ([the toolkit guide](docs/guides/the-web-toolkit.md#known-limits)):
  - What's typed while a save runs isn't in it; on success the dialog closes.
  - A `useFormSubmit` part's value wins over an edit of the same field, even one typed while the
    part runs.
  - A field made invalid while a part runs isn't checked again; the schema refuses it.
  - A path through a list or a map that isn't there yet (`lines.0.qty`) makes an object: give it a
    value in `defaults` or the record, or set it whole with `form.set`.
  - Don't put a `RecordDialog` inside a form, or a form in its fields: a submit goes to every form
    around it.
  - Questions show one at a time: don't await another `confirm()` inside `onConfirm`.
  - Draw `useConfirm`'s `{dialog}` once.
  - A busy confirmation a browser closes anyway answers when its operation ends; a dialog a browser
    closes just as its operation ends may show the outcome in the closed dialog.
  - A `ConfirmDialog` given a new `key` while open gives the focus back to the page, not to the
    first opener.
  - An app's own `Dialog` closing still closes an app's own dialog or `Drawer` around it, as in
    rc.64, unless the outer one is an `isolated` `Dialog`.
- **Chats** ([the chats guide](docs/guides/chats.md#known-limits)):
  - A newer message a page doesn't draw (deeper in a subthread, in closed notes) keeps it from
    archiving there.
  - An archived chat's notes aren't listed with it: open the chat to reach them.
  - A subthread opened as a page doesn't say its chat is archived.
  - A thread is a subthread only when its id is `<message>:sub`, as `send_message` makes them.
  - A notes or subthread page passes its own newest message, so the chat's newer ones refuse it
    there.
  - A message's time is stamped before its commit, so one committed late can slip past the check.
  - Notes made in the milliseconds before an archive aren't checked.
  - An omitted `latest` (scripts, `/archive <id>`) checks nothing.
- **Dates** ([the toolkit guide](docs/guides/the-web-toolkit.md#known-limits-of-dates-and-times)):
  - Fields of no fixed length run together (`yyyy/dM`) can't always be read back, and
    `patternProblem` doesn't say so.
  - With `seconds` and a year-first format in another order than the toolkit's (`yyyy-dd-MM`), text
    read as two different ends is refused.
  - Names typed in capitals may not read in Greek or Turkish.
  - A format with spaces at its edges doesn't read back what it writes.
  - With `seconds`, `today` must be 200 years or more from 0000 and 9999.
  - Changing the format or the page's language while a range is open reads what's being typed by the
    new one.
  - `min` and `max` given as times of day hold for typed ends, not for picked days or presets.
  - The months' Next button goes past December 9999 without `max`.
- **Computers and plans** ([the plans guide](docs/guides/agents-on-peoples-plans.md#known-limits)):
  - A shared computer is shared whole: agents in its spaces can read everything on it, sign-ins kept
    there included. Keep personal sign-ins on a computer you don't share.
  - Antigravity can't be signed out from here: its sign-in may be in the system's keyring.
  - On a laptop, a CLI installed where the program doesn't look (npm's prefix under a version
    manager, not on the program's `PATH`) isn't found: the page then shows the command to run by
    hand.

**Docs:**

- The reference has "Nested calls and retries" under Actions, and the stores page says how to see
  [work in flight](docs/operations/stores.md#work-in-flight).
- The toolkit guide has "Confirming an action", "A record in a dialog", "Showing a refused field",
  "Date ranges with seconds" and "Reading typed dates and times", with their known limits. In
  [a business app's screens](docs/guides/a-business-apps-screens.md), the customer dialog is a
  `RecordDialog`.
- [Chats: their lists and archive](docs/guides/chats.md), a new guide: listing chats, archiving and
  restoring one, and what agents see.
- The REST guide's list of Actions a key can't call names `chat.rename` (missing since rc.63) and
  `chat.archive`.
- [Agents on people's own plans](docs/guides/agents-on-peoples-plans.md) has "A missing CLI",
  "Signing out", "What a cloud computer keeps" and its known limits.
- The "Find it" index in `AGENTS.md` has two new groups, "Chats" and "Computers and plans", and
  lines for confirmations, record dialogs, refused fields, ranges to the second, typed dates and
  nested calls.

**Upgrading:**

- **Finish work in flight before upgrading.** rc.65 doesn't read the records rc.64 kept under the
  old nested-call ids. Work in flight is a Processor delivery not yet done, or a call that started,
  didn't complete, and will be called again with the same id (by a client, a webhook sender, or a
  timer's retry). Retried on rc.65, its nested calls that completed on rc.64 run once more, with all
  they do (writes, emits without an `id`, outside calls), and timers are set a second time: a
  Processor's and a nested call's. An Action's own timers keep their ids. Wait for `runtime.idle()`,
  stop with `runtime.close({ drain })`, check what's left
  ([work in flight](docs/operations/stores.md#work-in-flight)), then start rc.65, its owner and
  executors together. Rolling back to rc.64 with work in flight does the same in reverse.
- **Renaming a Processor now runs its nested calls again.** A Processor's name is part of its calls'
  ids. Renamed, it replays the log from the start, as before (its position is kept by name), and its
  nested calls now run again for every event it replays; rc.64 answered them from the records left
  under the event. Keep `/` and `:` out of Processor names and branch keys: they join a caller's
  parts.
- **Existing date pickers:** without `seconds`, `DateRangePicker` draws as in rc.64, and only reads
  From and To when they're done (Fixed, above). `DatePicker`, `DateTimePicker`, `parsePattern` and
  `parseDay` are unchanged.
- **Computers:** an existing cloud computer gets its home at its next wake. A computer program older
  than rc.65 neither installs a CLI nor signs one out: Sign in says the CLI is missing, and Sign out
  fails, until it updates.

## 1.0.0-rc.64 — 2026-11-25

Start a business app with `copilotz init`. Give each declaration a file and write its types once.
The compiler assembles the plugin and checks the names the app uses. The web toolkit now covers
table exports, printed invoices and barcode labels. The guides ship with the runtime.

**Breaking:**

- Code that calls an `ActionDef` or named query's `allow` directly must pass the caller's
  `AllowContext` and await the result. A query may inherit the rule from its plugin. Existing
  synchronous rules still work when the runtime calls them.

**New:**

- **Plugins from folders.** `copilotz init [dir]` makes a working orders app with a TSX loader,
  checks and a test. `copilotz gen` builds server, web and terminal entry points and writes
  `copilotz-env.d.ts`. Action, collection and query names are checked against the plugins in
  `app.ts`. View names complete in the editor. Use `--watch` during development, `--check` in CI and
  `--eject` to take over a plugin's assembly.
- **Schemas from TypeScript.** Type an Action's second parameter on `run`, or declare a collection
  with `defineCollection<Order>({ indexes, queries })`. The compiler turns local and imported types
  into runtime checks. Field comments describe tool inputs, tags such as `@minimum 1` constrain
  them, and a named collection read knows the document and its string id.
- **Shorter Actions.** A plugin's `defaults.allow` covers its Actions and named queries. Each can
  override it. An async `allow(actor, input, ctx)` can read the caller's permissions before a
  declared grant (`as`) takes effect. `transaction: true` opens or joins a transaction and rolls
  back the writes together on failure. An Action with no parameters can omit `input`. An explicit
  schema types both `run` and `allow`.
- **Table files.** `tableSheet` projects the exported columns and totals into a `TableExportSheet`
  of `ExportCell` values. `exportTableFile` builds the file and `downloadTableFile` saves it in the
  browser. `TableExportOptions` sets `values` (raw or displayed), the SQL `tableName` and the `csv`
  dialect (`quote`, `delimiter`, `lineEnding`, `finalNewline`, `header`).
- **Table controls.** Give `DataTable` the file settings in `tableExportOptions` and totals by
  column key in `footerRows`. Supply a `TableExportFormat` through `formats` or share formats
  through `TableExportFormats`. `exportChoices` orders the available menu entries. `toolbarContent`
  adds a button or filter. `showSinglePageSize` keeps a lone page size visible on `DataTable` and
  `Pagination`.
- **Printed invoices and labels.** `TablePdfOptions` adds `size`, `titleLines`, `subtitle`,
  `headerImage` and `columns` with widths and alignment by key or in exported order. `pdfImage`
  prepares a reusable `PdfImage` from PNG or JPEG. `drawDocumentPdf` places images and vector
  barcodes on a page. `ProductBarcode`, `barcodeBars` and `barcodePng` draw the symbol selected by
  `BarcodeOptions.format`. `code39` supports Mod 43 with `check`, `ean8` and `ean13` encode retail
  symbols, and `eanDigits` completes or verifies the check digit.
- **Mail in tests.** `captureEmail()` keeps messages and attachments sent through `email.send`.
  Inspect `messages` and reset with `clear()`. The capture adapter can also write MIME messages as
  `.eml` files.

**Fixed:**

- Grant checks inside a held transaction see staged membership changes. Database-backed permission
  rules use the same transaction reader on memory, SQLite and PGlite.
- The final record flush attempts each identity's appends in order and reports the first refusal.
- Dot-path updates resolve a field's `$ref` in its original schema resource, including embedded
  collection schemas generated from TypeScript.
- JSON records keep sparse cells as `""` and explicit `null` as `null`. Table-shaped JSON with raw
  values preserves each cell's type.
- XLSX exports with `values: "raw"` keep numeric-looking strings as text, preserving their digits.
- `tableSheet` accepts inline `DataTable` columns with `align` and `render` and infers the row type.
- PDF column widths and alignments follow the visible columns. A minimal-quoted CSV keeps a row with
  one empty field (`""`). `copilotz/web/export`'s types need no React.
- A barcode with no `width` grows to fit its whole modules and quiet margins on screen and in PNG.
  In `drawDocumentPdf`, an omitted width uses the space from `x` to the page edge. An undersized
  explicit width grows to the minimum of one unit per module. Printed bars must fit on the page.
  Their quiet margins may extend past the edge. `documentPdf` and `Drawn` keep their rc.63 page and
  barcode types.

**Fixed, here since rc.63 or before:**

- **Security: a declared grant's reads are checked for the conversation's audience on every path.**
  An unrecorded Action reading as a grant, called from a named query or a watched query, skipped the
  check a direct call makes, so a staff grant could read into a conversation shared with a contact.
- **A transaction holds its `durable: false` writes until the durable commit,** so a failed write no
  longer leaves durable data committed behind an error (`ctx.transaction` and `transaction: true`).
- **A `ctx.record` append is kept as the identity that made it,** a declared grant included; one the
  owner refuses at completion fails the Action on the record.

**Fixed in this release's own work:** an Action input embedding `Infer<typeof schema>` keeps its
`$ref`s; `gen` resolves Deno import-map aliases; the `copilotz` command runs on Node 24.0 and 24.1;
and the capture mail adapter refuses a public `links` origin unless a test sets
`email.capture.allowPublicOrigin: true`.

**Known issues:**

- If permission for a nested call changes between attempts, a retried Action can run a later
  completed nested call again, as in rc.63.
- Two Processors that make the same first nested call with the same input for the same event share
  its record. After a crash, one Processor can receive the result from the other's record, as in
  rc.63.

A coming release will fix both issues with nested-call IDs that name their caller.

**Docs:**

- The “Find it” index in `AGENTS.md` links each job to an API and a guide. The npm and JSR packages
  include those pages and a root `llms.txt` with the full reading list. The compiler, toolkit and
  mail guides cover the new declarations, screens and files.

**Upgrading:**

- Existing plugins can keep their hand-written entry points and JSON Schemas. To generate a plugin,
  give each declaration a default export, move React components into `lib/web/`, and install
  TypeScript as a dev dependency. Keep `_id` out of document types and use a string tagged
  `@format date-time` for a JSON timestamp. An explicit `schema` or `input` takes precedence. Commit
  `copilotz-env.d.ts` and generate the host modules before type-checking.
- A `ctx.record` made by an unrecorded Action that a watched query or View calls is now written as
  the viewer, under the collection's rules, as the call's other writes are (rc.63 wrote it as the
  system). One the rules refuse isn't kept, and the process logs it. An atomic Action's records now
  commit or roll back with the transaction it joined.
- CSV, TXT and XLS exports write numeric text (`-12.5`, `-1e-7`, `+1`) as it is; rc.63 put an
  apostrophe before a leading `+` or `-`. Text that looks like a formula (`=SUM(…)`, `@cmd`) is
  still guarded.

## 1.0.0-rc.63 — 2026-11-24

Chats can be renamed, the models catalog knows GPT-6.2 Astra and Sol, and rc.62's `"moderate"`
validation level is gone before anything depends on it.

**New:**

- **Renaming a chat** (`chat.rename`): "Rename…" in its header's menu, a chat list's row and the
  command palette, its title ready to type over. A person who may write in its space renames it, for
  everyone there; its staff notes take the title too, and an agent that might have named it (a
  routine's run) no longer does.
- **The models catalog, refreshed from models.dev:** GPT-6.2 Astra and GPT-6.2 Sol, with their
  prices, among others; models.dev's retired ones are gone (none Copilotz names).

**Breaking:**

- **`validation: "moderate"` is gone** (added in rc.62). Strict already lets a document older than
  its schema be updated with what adds nothing wrong to it; what moderate let through besides was an
  update writing what the schema refuses. Fix such documents with a migration. TypeScript refuses
  the option; in JavaScript it's ignored, and the collection's updates are checked.

## 1.0.0-rc.62 — 2026-11-24

Apps are written as Copilotz's own plugins are: updates keep to the schema on every store, as
MongoDB's do; screens, tools, scripts and REST save to collections, with Actions for business logic;
and the docs teach one layout, a folder per primitive.

**Breaking:**

- **Updates are checked against the collection's schema** (they weren't: only inserts and replaces
  were), as MongoDB's `$jsonSchema` validator checks them with `validationLevel: "strict"`. What
  `$set` gives a field must fit it; a field the schema doesn't allow can't be set, nor a required
  one unset; `$inc` counts numbers; `$push` and `$addToSet` add items the list takes; and a document
  that was valid stays valid (an upsert's new one too). From plugin code, REST and the socket alike:
  what fails changes nothing (`invalid`, naming the field), so the stores agree on what they hold. A
  document older than its schema may still be updated: strict refuses only what an update adds to
  what was wrong with it, which every store tells alike.
- **An update needs operators.** One with none (`updateOne(filter, { name: "x" })`, or `{}`)
  replaced the whole document, unchecked; it's refused now, as MongoDB refuses it. Use `$set`, or
  `replaceOne` to replace. REST's `PATCH` and the socket still read plain fields as `$set`.
- **`$push` refuses modifiers it doesn't support** (`$slice`, `$sort`, `$position`), which it
  ignored.

**Fixed:**

- **`$addToSet` with `$each`** adds each item not there yet; it stored `{ $each: […] }` itself.
- **An unrecorded Action a query or a View calls acts as someone else (`ctx.as`)** as it does when
  an Action calls it, read-only. It was quietly left as the reader, and read less than it asked for.
  **This widens what such reads return:** an Action acting as the system or a grant now reads as
  that, beyond the reader's reach, as it always did when an Action called it. Copilotz's own
  `person.email` is one: a View or query that calls it now gets the address.

**New:**

- **MongoDB's update operators `$setOnInsert`** (only when an upsert makes the document), **`$min`,
  `$max` and `$mul`,** on every store, checked against the schema as the others are. They were
  refused.
- **A View's handlers write collections:** `ctx.db.collection(name)` has `insertOne`, `updateOne`
  (an update document, or the fields to set), `replaceOne` and `deleteOne`, each the viewer's own
  write, as REST and the socket make it: a rule must speak for the collection's writes, the schema
  checks it, it's recorded as theirs. In the owner (a terminal) and in a browser alike. A View
  writes nothing while it renders, nor when it's rendered once. A screen saves a record without an
  Action that only saves it.
- **A schema failure names its field,** in `detail.field` (a dot path; for a missing required field,
  that field), and the error is about the innermost value that failed. A write from outside (REST,
  the socket, a View's handler) says it to its caller as a public failure, so a `Form` shows it by
  its field; REST's error body carries `detail` for a public failure.
- **A guard knows which write it's asked about** (`write`: `"insert"`, `"update"`, `"replace"`,
  `"delete"`), so a rule can let people add and change documents but not delete them.
  `byCollection({ sale: …, item: … })` makes a plugin's guard of a rule per collection.
- **A query says what it answers and what its params are** (`description`, `input`): callers from
  outside are held to its input, as an Action's are, and `GET /api/` and `describe()` list both.
  `describe()` lists a collection's `validation` too (the format is the same).
- **A chat tool can be an Action, by name**
  (`tools: { complete_task: { action: "task.complete" }
  }`): offered with the Action's description
  and input, called as the agent. Read contexts and Views can `describe()` the app, as Actions do.
- **Startup says what looks wrong** (`warn`: the console by default, once a message; `false` for
  none): a collection whose schema names no fields, and one another plugin's `shared` rule alone
  opens to outsiders. And, the first time it happens, an outsider let in by another plugin's guard
  alone, where the collection's own plugin says nothing of who reaches it. An unknown Action,
  collection or query is refused naming the closest known one.
- **`boundaries({ root, plugins })`** (`copilotz/testing`): what breaks an app's plugin boundaries
  (another plugin's code imported, or a contract of one not required), for an app's test.
- **`validation: "moderate"` on a collection**, as MongoDB's `validationLevel`: updates are checked
  only on documents that were valid, for a collection whose older documents predate its schema.
  Inserts and replaces are always checked.

**Docs:**

- **AGENTS.md and the copilotz skill teach apps as Copilotz's own plugins are made:** a folder per
  primitive, one declaration per file (`collections/` with each schema, its type and its named
  queries; `actions/`; `views/web/`; `resources/`; `lib/`), an optional `plugin.ts` for a plugin's
  single fields, `mod.ts` only assembling them. Plain saves are collection writes (a screen's
  handler, a tool, a script, REST); Actions are for business logic. The `shared` rules first, then
  the plugin's `guard`. Types from schemas (`Infer`), a Processor for what follows a commit, Node's
  TSX loader for `dev`, `start` and tests, and a test that fails on `describe()`'s problems.
- **A business app's screens** save customers to the collection, with the schema refusing by field;
  the reference says how updates are checked, where that differs from MongoDB's `"strict"`, and how
  a View's handlers write.

**Upgrading:** check what queries and Views return where they call an unrecorded Action that acts as
someone else (`ctx.as()`, `ctx.as(grant(…))`): it reads as that now, so it may return more than the
reader reaches. Keep to what the reader may see in what the Action returns.

An app whose code writes what its schemas don't allow now gets `invalid` where it didn't. Run its
tests first. A collection holding documents from before its schema said what it says now: set
`validation: "moderate"` on it until they're fixed. PostgreSQL still runs plain `$set`, `$unset` and
counters in one statement; an update whose check needs the documents it leaves (a `minimum` after
`$inc`, an object a nested `$set` may create) runs in a transaction.

## 1.0.0-rc.61 — 2026-11-24

**Fixed:**

- **The org's version of one of the app's agents answers every conversation, a contact's too.**
  Team's agent source read an org's version of an app's agent as the asker, and a contact (a web
  visitor, a WhatsApp customer) reaches nothing of the org's; and chat composed a turn's prompt as a
  read for the agent, which reads only what its person does. So the org's changes reached its own
  people's conversations and never its customers'. Team now reads the org's versions of the app's
  agents as the system (who may change one is still the rules': `agent.update`), and a turn gives
  its prompt the agent it found (the `llm.thread` View's `hints.agent`).
- **E-mail sign-in says when a message didn't go.** `email.code`, `email.forgot` and `email.sign-up`
  answered as if a code had gone when the mail service failed, so the page said "sent" and nothing
  came; and a new code had already replaced the one sent before. Now a message that doesn't go is
  refused (`unavailable`, which the sign-in page says), and for 5 minutes after, every address is
  refused alike, with or without an account, so the answer still says nothing of who has one. The
  code sent before stays good until a new one went.
- **A filter naming an operator there's none of is the caller's mistake:** `invalid` (a 400 on
  `GET /api/collections/<name>?filter=…`), not a 500, on every store.
- **Gemini goes on in a conversation another model worked in.** A tool call Gemini didn't make (a
  step another model took: a turn handed over to Claude, then back) went to it without a thought
  signature, which Gemini 3 and later refuse (400, "Function call is missing a thought_signature").
  So once another model had used a tool in a conversation, every later step on Gemini failed at once
  and went to the next model of its list. Such a call now goes with the signature Google gives for
  it (`skip_thought_signature_validator`, on a step's first call: `UNSIGNED`, from the Gemini
  adapter); Gemini's own go back as they came.
- **A Gemini model that thinks long isn't taken for a dropped call.** It sent nothing while it
  thought, so a think past 2 minutes was cut as silence and handed over. A model known to think (the
  catalog's `reasoning`) now streams summaries of its thoughts as it has them (`includeThoughts`),
  which keep its stream alive; what it thought isn't its answer.

**New:**

- **An agent's instructions are as long as the app lets them be** (team's `instructionsLimit`
  setting, the `team` resource): 100,000 characters unless it says, up from a fixed 20,000 in
  `agent.create`, `agent.update`, `propose_agent` and the agent's form.
- **An MCP server's instructions can be an Action's** (`instructions: { action }`, given
  `{ server }`), asked as each session starts (`initialize`, `server/discover`): what an app changes
  reaches new conversations without a restart. An Action no plugin declares stops the app from
  starting; one that fails leaves the session without instructions.

**Breaking, in small ways:**

- **An MCP server's `instructions` is `string | { action }`** in its settings' type, so code that
  reads a declared server's instructions as text narrows it first.
- **E-mail sign-in's Actions can fail with `unavailable`** (a 503) where they answered as if a
  message had gone: a front end of an app's own says it, as the sign-in page does.

## 1.0.0-rc.60 — 2026-11-21

An agent is told in its chat when a job it started ends, and takes a turn then: it no longer looks
at a long build or test run again and again to see whether it's done.

**New:**

- **An agent is told in its chat when a job it started ends** (the computers plugin): as the person
  it worked for, in their name (`via` the job, as a routine's message is theirs), with how it ended
  (its exit code, or that someone stopped it), how long it ran, and the end of what it wrote; and it
  takes a turn then, on their plan, within their reach. So it needn't look at a long build or test
  run again and again: `start_job` says so, and so does its answer ("You'll be told in this chat
  when it ends"). One it stops itself (`stop_job`) tells it nothing; `notify: false` starts one that
  doesn't. Only in a chat, for a person: a model outside (over MCP) and a contact's chat aren't
  told.
  - The app waits on the job (`computer.watch`, its watches kept in `jobWatch`): it asks the
    computer to answer once the job ends (`computer.jobs.wait`, up to 10 minutes, then again), as it
    asks a computer for everything; a computer still asks the app for nothing. A wait its computer
    went offline during, or a deploy cut, is taken up again when the computer comes back
    (`computer.ready`); a job the computer no longer has (it stopped with it) is told as that.
  - A computer whose program is older than this is asked how the job is each minute instead.
  - A job stopped by `computer.jobs.stop` says so (`stopped: true`).

## 1.0.0-rc.59 — 2026-11-21

A person's plan answers its agents' steps however long its model thinks, and an agent waiting on
another goes on for the same person when that one fails: two reasons plan steps went to an API key.

**Fixed:**

- **Work streamed from a plugin's worker isn't cut at 30 seconds.** A job's call to the owner ended
  30 seconds after it opened, however much it had streamed (Oxian's default for host calls). So a
  model's step on a person's plan whose model thought longer than that before its first word (Claude
  Fable, Opus) was cut, and handed over to the next model of its list, an API key, while the plan's
  CLI went on with it; and a browser's actions past 30 seconds failed. Work sent on to a worker now
  lasts up to an hour (`WORK_MS`, the most a request lasts on Cloud Run), on both ends; a storage op
  keeps its 30 seconds (`OP_MS`).
- **An agent waiting on another goes on for the same person when that one fails.** A turn that
  failed for good answered as the system, so the agent waiting on it went on as the system: on no
  one's plan (a person's plan runs only for a person, so it went to an API key), past anyone's
  reach. Its answer is now its agent's, for whom its turn worked, as an answer that came is; a final
  `processor.failed` carries the failed event's `actor` for that.

## 1.0.0-rc.58 — 2026-11-21

Files go between a chat and a computer both ways, and people put files on a computer from its page.
When a model hands over to the next in its list (a person's plan to an API key), the log and the
usage say why. A tool call held for a person's plan waits past Claude Code's 5-minute idle limit,
and the models catalog is refreshed.

**New:**

- **An agent saves a file sent in its chat on a computer** (`save_file`, the computers plugin): a
  zip to unpack, a spreadsheet to work on, an image to edit, into the space's folder, where commands
  and the other tools reach it. It's a write like `write_file`'s, asked first where writes are. Each
  file a message carries now says its id to the agent
  (`[file data.zip: application/zip, 3214000
  bytes, id …]`, and `[image …, id …]`,
  `[file notes.txt, id …]`), which the tool takes; it reads the file as the agent, so the rules
  decide which it reaches.
- **An agent sends a file from a computer into its chat** (`send_file`): a report, a chart, a zip it
  made, as its own message with the file (`chat.say`), up to a chat file's size (about 10 MB). Run
  again as itself (a retried turn), it sends nothing more. Chat's contract exports `FILE_DATA`.
- **Uploads to a computer** (`PUT /computers/upload?desk=&path=[&replace=1]`, the Files view): a
  person puts files in a space's folder on a computer, of up to 2 GiB each, streamed through to it
  as they come and put in place once whole, so a broken upload leaves nothing. Past what one request
  may carry on its way (Cloud Run's 32 MiB, a CDN's 100 MB), a file goes in parts, in order
  (`&upload=&offset=&total=`), kept apart on the computer until the last; parts nobody finished go
  after a day. Only where they may change the computer from its panel (`computer.upload`, on the
  record: who put what where), a computer that sleeps woken first, and one between connections
  waited for. A file there is kept unless replaced. The Files view takes files picked or dropped,
  with each one's progress, and asks before replacing one.
- **The computer program says what it serves** (`Info.serves`), and takes a file streamed in
  (`computer.files.put`). The app asks a computer what it serves before an upload, so one whose
  program is older answers at once that it needs updating (501, `outdated`).

- **Why a model handed over, on the record.** A model of a list that doesn't answer and hands over
  to the next (a person's plan falling back to an API key) is logged by the process
  (`models: <model> didn't answer after 31.2 s, thinking (<code>: <words>); <next> answers instead
  [thread=… agent=… turn=…]`),
  and the model that answers instead says so on its usage (`fallback`, `fallbackWhy` tags). The
  engine adapter logs a session it starts over. The computer program logs a plan's prompt that
  failed, and a step the app stopped reading before it ended, with how long it ran (`computer.log`).

**Fixed:**

- **A tool call held for a person's plan no longer fails after 5 minutes.** Claude Code aborts a
  tool that sends nothing for 5 minutes, and a call held for its answer is silent until it comes (a
  person's yes, the app's next step). The computer program gives Claude Code's idle limit a day, as
  its whole limit already was (`CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT`, and the server's own `timeout`
  in its MCP config).

**Changed:**

- **The models catalog**, refreshed from models.dev (2026-11-21): Google's Gemini 4 Carbon, Neon and
  Hydrogen among what's new, with their prices and reasoning.
- `computer.work`'s rules for a person working on a computer (in its space, its owner's where they
  answer for it, a computer that sleeps woken) are `personalDesk`, which uploads share. A desk that
  isn't there is `not_found` (it was `invalid`).

## 1.0.0-rc.57 — 2026-11-20

Agents can run on the plan of the person they work for: Claude, ChatGPT through Codex, or Google AI
through Antigravity, through the plan's CLI on a computer of theirs, signed in once.

**New:**

- **Agents on people's own plans** (the computers plugin). Three model providers run a model call on
  the plan's CLI on the person's own computer instead of an API key: `claude-plan/<model>` (Claude
  Code), `codex-plan/<model>` (Codex, on a ChatGPT plan) and `gemini-plan/<model>` (Antigravity, on
  a Google AI plan). An agent names one first and an API model next
  (`["claude-plan/claude-opus-5-5", "anthropic/claude-opus-5-5"]`): with nobody there (a routine),
  no plan signed in, the computer off or the plan's limit reached, the list moves on at once. The
  CLI is only the engine: the agent's instructions replace its own, its built-in tools are off, and
  the agent's tools reach it as MCP tools from the computer program, running where every tool runs.
  A tool call ends a step while the CLI waits; the next step answers it and goes on. A session per
  conversation saves time, and the conversation stays the truth: edited or summarized, a fresh
  session is given it all. Uses are metered as `paid: "subscription"`, at no cost to the app. See
  [Agents on people's own plans](docs/guides/agents-on-peoples-plans.md).
- **Signing a plan in, once** (`computer.engines`, `computer.engine.login`): a person's computers
  and the CLIs each has, signed in or not, and the CLI's own sign-in, run there from the app. It
  stays on the computer, in a home the program keeps for each CLI, apart from the person's own use
  of it. A plan runs only on its person's own computer, never on one shared where others' agents
  work as them. Connected accounts shows them beside the ChatGPT plan, through a new
  `accountSections` resource other plugins can add to.
- **The computer program speaks the Agent Client Protocol** to the CLIs (the `computer.agents.*`
  workloads): Antigravity natively, Claude Code and Codex through its own adapters. No CLI is
  shipped with it.
- **A provider's adapter can ask Actions as whom a call is for** (`connection.call`), beside the
  `headers` function that already heard it.

## 1.0.0-rc.56 — 2026-11-18

A security fix: `runtime.bytes` no longer serves an outside actor what no rule speaks for. And the
docs of the record and bytes.

**Security:**

- **`runtime.bytes` reads for an actor only where a rule speaks for them.** With `{ actor }`, it
  read under the rules, but a collection no rule speaks for has nothing to narrow, so it answered
  any actor, the anonymous one too: a route of the app's that didn't check who asked served such a
  collection's files to anyone. Now an actor (anyone but the system) reads only a collection a rule
  speaks for, and their scope (a key's) lists, as their own reads from outside do; elsewhere, and in
  `sys.*`, it's refused (`forbidden`). Without an actor, or as a grant, it reads as the system, as
  before. Chat's `/files/<id>` is unchanged for people and contacts; a key now needs
  `read: ["file"]` in its scope to fetch a file there. **Upgrading:** a route that passes
  `{ actor }` for a collection with no rule (`shared` or a `guard`) is now refused: check who asks
  in the route, then read as the system.

**Docs:**

- **Docs: the record and bytes.** AGENTS.md says what the record keeps and how to read it back, what
  stays out of it (`private`, `record: false`, keys), where large values go (blobs, kept once by
  hash, never deleted) and how a route serves one with `runtime.bytes`, once it has checked who
  asks. Stores, the business app's guide (pictures in a list), Build Compass chapter 36 and Events
  say the rest.

## 1.0.0-rc.55 — 2026-11-18

What an app's first minutes ask of Copilotz: a welcome, a team people can shape, models chosen by
budget rather than agent by agent, and keys of a person's own.

**Breaking, in small ways:**

- **Tiers are templates; agents hold no model where tiers apply.** Each agent does a kind of work
  (one of the app's: a tier's keys, titled by the new `tierKinds` resource; or the org's own), and
  the tier in force gives that kind its model chain. Agents people make do a kind too (`like`), no
  longer keeping a model of their own. `tiers.pick` and per-agent picks (`modelChoice.custom`) are
  gone: an org changes a tier's chain for a kind (`tiers.save`), for every agent of that kind. With
  no tier chosen anywhere, the app's first applies.
- **`modelChoice.offered` answers by kind of work**: each tier's `kinds` (in place of `agents`),
  `kinds` with the app's agents of each, `removed`, and `now` as `{ tier, by }`. `modelChoice.agent`
  answers an agent's kind, the tier in force and its chain. The page prices a typical **message**
  where the app measured one (`typicalMessage`), else a reply.
- **`agentsNamed` asks `agentSources` first**: a source's answer for one of the app's agents is an
  org's own version of it, over the app's.

**Which tier, and an org's own tiers:**

- **Every conversation runs on a tier**, the first that applies: the conversation's, the person's
  own default for new chats, the space's, the org's, the plan's (`tiers.choose { thread }`,
  `{ mine }`, `{ space }`, `{}`). Chat passes the conversation to `agentModel`.
- **An org's tiers:** its version of one of the app's (a kind's chain, its name), new ones made from
  another (`tiers.save`), the app's taken away and put back (`tiers.remove`, `tiers.restore`), kinds
  of work of its own based on the app's (`tiers.kind`), and a cap on what its members choose
  (`tiers.cap`). A chain set by hand keeps the `maxTokens` and `effort` of the one it replaces.
- **A typical message, measured** (`typicalMessage`: each agent's calls and tokens per message) and
  **what the plan gives** (`planCredits`, credits' new `billing.credits`): the tiers say what a
  message comes to, and how far the credits go. A ChatGPT-plan entry is priced at the next that
  costs something.
- **On the web:** the org's Agents page (tier cards with each kind's model and fallbacks, Customize,
  New tier, the members' cap, and on Free how much faster a heavier tier spends), a tier picker
  beside the send button (chat's new `composerControls`), a space's default tier, and `tiers.setup`,
  a short choice for a new org. Every word is the app's (`tiers.<key>`).

**The org's team** (`@copilotz/team`):

- **Every org starts with the app's agents; its owners and admins shape them.** Changing one keeps
  the org's version under its name (`agent.update`); `agent.delete` takes it off the team (it leaves
  every space, joins no new one), `agent.restore` puts it back, `agent.reset` drops the org's
  changes. An agent made for the org (`in: "*"`) works in every space and joins new ones. Spaces
  seat the org's team as they're made.
- **Making an agent starts from what it should do:** `agent.sketch` drafts its name, emoji,
  description, instructions and kind of work in one quick call (the app's `cheap` model), for the
  person to check; the form asks for a kind of work instead of a model where tiers apply.
- **An agent proposes one** (`propose_agent`): its person is asked as chat asks for everything, and
  it's made only on their yes, where they could have made it themselves.

**A welcome, and keys of one's own:**

- **Chat's `welcome`:** steps an app and its front ends add (a View each, with roles and kinds of
  org), shown once per person per org over home, in a dialog; `/?welcome=1` shows it again
  (`chat.welcomed`, `welcome.seen`). Credits adds a plan step for a new team org (`billing.setup`),
  whose payment page comes back to the welcome (`billing.checkout`'s new `back`).
- **A person's own API keys** (`modelKey.set { mine }`): any provider a key can be brought for; a
  model call for them uses theirs, then the org's, then the app's. The Connected accounts page lists
  them, and says where the org's tiers use each provider's models.

**Words:**

- **`sayText`** (`copilotz/web/words`): text the app's data holds, in the app's words where it gives
  them under `text.` and the English (a tier's description, a kind of work, an agent's description);
  else as it is. The tiers' and team's pages say them so.
- **The tiers' prices follow the page's language** ("2,3¢" in Portuguese).

## 1.0.0-rc.54 — 2026-11-17

What a business app's screens still asked of the toolkit and of e-mail, and the docs that show a
coding agent how to build them.

**Changed:**

- **`Field`'s `controlWidth` is a share of the whole row** (label and control), as a grid column is,
  no longer of the control's column: `labelWidth="33.33%"` with `controlWidth="66.67%"` fills the
  row. Its token `field-row-control-width` is `1fr` by default.
- **A `Page`'s header doesn't print**, as the toolkit's bars don't; `printHeader` keeps it.

**Dates:**

- **`DateRangePicker`** has typed From and To fields over its months, in the field's `format`: a
  date moves the range and the months, anything else is marked and changes nothing. A long range
  opens on its start's months. `time` gives each end a time of day. Apply and Cancel stay in view
  when the panel scrolls.
- **`DateTimePicker`** and the day-time helpers take `YYYY-MM-DD HH:mm:ss`: a value's seconds are
  kept until its time is changed (a form saving a record's date unchanged dropped them), and
  `seconds` shows them in a field of their own.
- **A popover with no room over or under its field** (a range's panel low in a short window) goes on
  the roomier side, as tall as that room, and scrolls inside: it no longer runs past the window's
  foot, so the range's Apply and Cancel stay in view.
- **New exports:** `TimeFields` (a time of day's fields alone, the pickers' own; its value a
  `Clock`, `{ hour, minute, second? }`), `parseDay` (a day read back in a picker's `format`),
  `parsePattern` (a day read back by a pattern) and `partsOfDayTime`.

**Tables and fields:**

- **Fields in `DataTable` cells** fill their column and shrink with it, `Select` and the pickers
  without their minimum width there; `layout="fixed"` keeps columns at their `width`s.
- **`detailOpen`** opens a table's detail rows: all of them (`true`, with no button) or those a
  function picks.
- **A wide table no longer widens the page**: its screen-reader header words stay inside its scroll.
- **`Select`, `Picker` and `MultiPicker` take `addon` and `addonEnd`**, as `Input` does.
- **`FileInput`** takes its own words (`chooseLabel`, `changeLabel`, `removeLabel`) and a file
  already stored (`current`, removed by `onRemove`).
- **`FileInput` wraps in a narrow column** (a phone, a table's cell): the name takes a line of its
  own, cut short, and its buttons' words wrap, so Remove no longer runs past the field.
- **`RowsEditor`**: `add={false}` leaves out its add buttons; `removeIcon` and `removeLabel` set the
  remove button.
- **`Avatar`** shows a picture picked but not yet sent (`blob:`, image `data:`), and
  `initial={false}` draws an empty box.

**Layout:**

- **`hidden` hides any toolkit piece**: a `Stack`'s or `Grid`'s own display no longer wins over it.
- **`Screen`**: a frame that fills the window, centring what it holds and keeping a `footer` at the
  window's foot: a sign-in's card, a route's own page.
- **`Page` `align="center"`** centres the title and description; **`Toolbar` `grow`** takes the room
  left (a search field).
- **Icons:** `cart`, `gift`, `credit-card`, `piggy-bank`, `tags`.

**E-mail:**

- **The `sendmail` adapter** hands a message to a sendmail program (Postfix's, Exim's, msmtp's):
  `adapter: "sendmail"`, `sendmail: { path, args, timeout }`. It runs the program with arguments,
  never a shell, recipients after `--`. The e-mail plugin exports its MIME writer (`mime`) for an
  app's own adapter, and the writer refuses a line break in a header.
- **Inline images:** an attachment with an `id` is inline, and the HTML shows it as `cid:<id>` (a
  receipt's logo, without a data address counting against the HTML's 500,000 characters). SMTP,
  sendmail and Resend send them.

**Docs:**

- **AGENTS.md has a business app's web front end:** the files (`plugins/<name>/web/`, one View per
  file, `web.tsx` only naming them), the names (`screen:`, `dialog:`, `panel:`), an app's own frame
  (`web.shell`), Views that read with `ctx.db` and handlers that call Actions, `ctx.show` in a
  View's body, where a form's errors come from, the toolkit first with no CSS, its pieces by job,
  short recipes, and the common mistakes.
- **[A business app's screens](docs/guides/a-business-apps-screens.md)**, a new guide: the recipes
  in full, as files that compile: an app's frame and home of tiles, a list with search, filters,
  paging and exports, a form in a dialog, a View inside a View, dates, sign-in, a printed document,
  keyboard shortcuts, files and pictures.
- **[The web toolkit](docs/guides/the-web-toolkit.md)** for rc.54: `Screen` for a sign-in or a
  route's own page; `Field`'s widths as shares of the whole row, and how to convert one from rc.53;
  the range's typed From and To, and why a typed range wants a pattern `format` (a function can't be
  read back); ends with times, a preset's `00:00` to `23:59`; seconds in day-times; `TimeFields` and
  the day-time helpers.

## 1.0.0-rc.53 — 2026-11-16

**A page on `*.localhost` connects.** A page served on a `*.localhost` host (`shop.localhost`) now
connects: Oxian 0.23.7 lets its socket use `ws://` to any `*.localhost` host, which browsers keep on
the machine (RFC 6761). Before, such a page loaded and stayed blank. rc.50 already let `devSignIn`
answer there.

## 1.0.0-rc.52 — 2026-11-16

The web toolkit becomes a whole app's: what rebuilding a point of sale on Copilotz asked of it, in
Copilotz's own look. A screen is made of the toolkit's pieces and writes no CSS. Its look is the
app's theme, down to each piece's sizes. [The web toolkit](docs/guides/the-web-toolkit.md) is the
new guide to all of it.

**Breaking, in small ways:**

- **`Card`'s `title` is its heading** (a node), no longer the HTML attribute. No caller passed one.
- **The popover's width variable is `--popover-width`**, a token like any other (it was
  `--copilotz-popover-width`).
- **A small `Select` is 36px tall**, as a small `Input` is, so fields side by side line up (it was
  34px).
- **`ctx.show` after a View returned throws**, saying to show the View in the View's body or with
  `LazyView`. A component that rendered later and called it got a part that never loaded.
- **An `Input` with an addon** puts its `className` on the group.

**A look from the theme alone:**

- **`theme.tokens`**: tokens the same on light and dark screens (sizes, paddings, radii, weights),
  merged token by token as `light` and `dark` are.
- **Every piece's look is tokens**: its sizes, paddings, radii, fonts and own colours
  (`button-height`, `table-stripe`, `dialog-head-background`…), each with Copilotz's value as its
  default. The guide lists all 546, and a test keeps the list whole. `className` stays as an escape
  hatch.
- **The toolkit's styles stay over the page's base** wherever React puts them in the page (a page
  served without the web host had its buttons' text in the base's colour).

**Laying a screen out:** `Stack` (with `Spacer` and `Divider`), `Grid` and `GridItem`, `Toolbar`,
`Split` (a main column beside an aside that stays in view: a register's cart and its summary),
`ListGroup`, `Text` and `Heading`, on one spacing scale (`space-xs` to `space-2xl`). `Card` takes a
heading: `title`, `icon`, `action`. Grids and splits stack by their own width, not the window's.

**Forms:**

- **`Button`**: `success`, `info` and `warning` variants, an `xs` size, and `block`.
- **`Input`**: `addon` and `addonEnd`, segments joined outside the box (words, an icon, a button, a
  switch).
- **`Field`**: `required`, a control as its child with `htmlFor`, and `layout="row"`, the label in a
  column beside its control, aligned on its text.
- **New**: `Radio`; `Switch`, with words on and off if wanted; `TagsInput`; `Picker` and
  `MultiPicker`, a choice the app draws, with `search` for a long list; `FileInput`, the browser's
  file field drawn as the toolkit's, files dropped on it too; `RowsEditor`, a list of records edited
  as one form, a row of fields each.
- **`Form` with parts**: each part joins its save with `useFormSubmit`, another plugin's View shown
  inside it too, handing values up or stopping the save with its reason.
- **`Dialog`**: `placement="top"`, and `focus="dialog"` not to focus its first field.
- `className` on `Menu` and `Autocomplete`, `justified` tabs, and tooltips at the `start` side.

**Tables:** `DataTable` lists rows with a toolbar (the screen's actions, a search box that folds
case and accents, a column chooser, an export menu), headers that sort, rows to tick, details under
a row, and pages. It pages rows it's given, or shows a page its View asked for, with the state kept
in the address (`tableAddress(where, 25)`, `tableState`, `tableQuery`). `Pagination` stands on its
own. Its files: CSV (with a BOM, and guarded against formulas), a real `.xlsx`, PDF, JSON, XML, TXT,
SQL and the HTML `.xls`, with no dependency; `exportFile` makes them on a server too.

**Dates:** `DateRangePicker` (presets beside two months), `DatePicker` and `Calendar`, a keyboard
grid. Days are `YYYY-MM-DD` in the app's time zone (`todayIn`), in the app's format (a pattern or a
function), with month and weekday names in the page's language. `rangePresets` builds the presets by
key, a fiscal year's included. `DateTimePicker` picks a day and a time of it. `LiveClock` shows the
time now in a format and a time zone.

**An app's own bars:** `AppBar` (the brand, the places with their icons, the current one marked),
`TopBar` (a thin strip: a clock, the company, the person), and `TileGrid`, a home page's places.
**`toast()`** says a few seconds' word over the page from anywhere; the shell shows them, and an app
without it renders `<Toasts />`.

**Icons:** every piece that takes an icon takes an app's own too: `<Icon drawing={…} />` (its paths,
`rule: "evenodd"` for glyphs drawn that way) or `<Icon src="…" />`.

**Shortcuts and printing:** `useShortcuts` binds keys to a screen's commands, waiting while a dialog
is open or someone types; `shortcutLabel` says them. A printed page leaves out the shell's frame and
what only works on a screen (bars, toolbars, toasts, buttons); `NoPrint` and `PrintOnly` mark an
app's own parts.

**Documents:** `documentPdf` draws a document as a PDF (text, lines, rectangles, barcodes; A4,
letter, or a receipt's width) on a server too, and `Barcode` draws Code 128.
**`copilotz/web/export`** has the toolkit's files without React: the tables' formats, `documentPdf`,
and Code 128's bars.

**A route's own page:** `routePage(runtime, { title, body })`, from `copilotz/web/server`, answers a
page made with the toolkit, in the app's theme and words: an import screen before anyone signs in, a
password reset.

**Words:** the new pieces' words are the app's to change (`toolkit.*`), and Brazilian Portuguese
says them all.

## 1.0.0-rc.51 — 2026-11-16

**Phones.**

- **A voice message records on an iPhone.** The live waveform's bars are scaled to their level, not
  animated. Safari on iOS kept memory for every transition the bars started, many times a second,
  until iOS closed the page, within a minute of recording, and the recording with it.
- **On a touch screen, Enter starts a new line in chat's composer**, as the keyboard's return key
  says, and the Send button sends (so does Enter with ⌘ or Ctrl, from a keyboard attached to it). On
  a computer, Enter still sends, and the hint about the keys shows only there.

## 1.0.0-rc.50 — 2026-11-15

What rebuilding real systems on rc.49 asked of Copilotz: a retail point of sale (Open Source Point
of Sale 3.3.9) and two client systems. Each gap was checked against the code first. What already
existed is now documented where people look; what didn't is here.

**Breaking, in small ways:**

- **REST answers an app's own failure with a 4xx, not a 500.** `failure(code, message)` with a code
  of the app's (`linha_lotada`) answers its code's status, or 422, with its code, and its words as
  the caller may be told them. `failure(code, message, { status })` picks the status (400 to 599).
  Errors with no code, and the runtime's own faults, stay a silent 500. Plugin routes keep a 500, so
  webhook providers still retry.
- **`TransactionScope` has `call`, and `Context` has `describe()`.** Only code that builds a fake
  scope or context in its tests has to add them.
- **What the public reads, everyone reads.** A space with the public as a viewer is read, read-only,
  by people, contacts, agents and keys that aren't its members (they used to see less than someone
  signed out). It isn't listed among their spaces.
- **WhatsApp: what people say to a customer reaches their phone** (see below). A message said to a
  whole WhatsApp chat (`to: []`) by a person now goes to the phone. In a chat the desk took over,
  `chat.say` without `to` goes to the last person who wrote there, so app code says
  `to: ["contact:<id>"]`.
- `ConversationView.view` is optional (an entry can be a `beforeSend` alone).

**Another plugin's work in the same commit.** An Action declared `atomic: true` (it only reads,
writes, emits and schedules) can be called inside another plugin's transaction:
`tx.call(action,
input)`. Its reads see the transaction's writes; its writes, events and timers
commit with it, or not at all; its own `ctx.transaction` joins; it may call only other atomic
Actions; a stream, a fetch or a worker inside it throws. A recorded one's `action.started` and
`action.completed` commit with the writes, so a retry after a rollback runs it again and a retry
after a commit answers from the record. Each op is on record as its own Action's, with its own
actor. A sale, its payments, its stock, a gift card's debit and reward points are one commit now.
When an effect may come later, the outbox stays the pattern: emit in the transaction, and an
idempotent Processor reacts (docs/architecture/the-owner.md).

**A transaction waits for a slow op.** The 5 seconds after which a held transaction rolls back now
count only while it waits on its own code: an op slower than 5 seconds, or one waiting for the
store's writer behind another transaction, no longer closes its own transaction ("The transaction is
closed.").

**Code can see what the app declares:** `ctx.describe()`, the same as `runtime.describe()`
(collections and their schemas, Actions, Views, resources). An optional call to another plugin's
Action asks `ctx.describe().actions[name]` first.

**Text search in filters: `$regex`.** `{ name: { $regex: "joão", $options: "i" } }` works in every
filter (reads, counts, `$match`, updates and deletes, rules, Processors' `where`, REST and the
browser's reads) and on every store alike. It's the part of JavaScript's patterns every store reads
the same way (classes, groups, `|`, `^` and `$`, quantifiers up to 255; `i` folds case as JavaScript
does, so `joão` matches `JOÃO`; `s`), matched in linear time, so a caller's pattern can't stall the
app; backreferences, lookarounds and `\b` are refused as `invalid`. Escape typed text with
`RegExp.escape`. Accents aren't folded: search a folded copy of the field (stores/README.md).

**Chat and history read by indexes.** A thread's messages, its summaries, a space's recent chats,
the questions waiting on someone and an agent's replies elsewhere are read by indexes declared on
`message`, `thread`, `file` and `summary`: about 10 to 40 times faster at 30,000 messages. SQL
stores now look an `_id` up by its key wherever a filter has it (inside `$and` and `$or`, as a
person's reads come), and PostgreSQL's updates and deletes use declared indexes as reads do. A
database made before builds the new indexes when it starts (on PostgreSQL, writes wait for them).
`message.questions` takes `threads`, and finds questions older than the latest 20 too.

**Sign-in by username and password.** `passwordSignIn` (from `copilotz/plugins/access`), for staff
and back-office apps whose accounts an admin or an import makes: `password.set`, `password.import`
and `password.remove` (trusted code's), `password.sign-in` and `password.change`, routes under
`/signin/password`. An identifier is a username, a badge number or a CPF: read without spaces or
case, and without what `ignore` lists (`".-/"`). It shares email sign-in's hashing, limits and
sessions, and the sign-in page offers it.

- **bcrypt hashes move in.** `$2a$`, `$2b$` and `$2y$` hashes (costs 4 to 15) verify through
  `email.import` and `password.import`, and are hashed again Copilotz's way at the first sign-in.
  Blowfish is in TypeScript, checked against published vectors; no new dependency.
- **Sign-in by a code.** `emailSignIn.signInByCode`: "Email me a code instead" signs in with a
  6-digit code (`email.code`, `email.enter`), and confirms the address.
- **Per brand.** `emailSignIn.hosts` says, by the host the page was served on, the app's name, its
  sender, its messages' words and where its links go; `email.invite` takes the host.

**Email over SMTP.** The `email` resource's `adapter: "smtp"`
(`smtp: { host, port, secure,
starttls, user, password }`) sends over TLS from the start or by
STARTTLS, on Node, Deno and Bun (not workerd). `email.send` takes `from` (the resource's, or one its
`senders` allow), `replyTo` and `attachments` (`{ filename, contentType, content }`, base64, up to
10 and 10 MiB), through Resend too.

**Memberships until a time.** `member.set` takes `until`: reach ignores the membership after it, and
a timer removes it then. Trusted code may seat a person directly with `member.set`.

**Secrets, documented.** A collection's `private` fields never reach the log or an actor's reads:
that's where a secret goes. Settings kept as keys and values keep their secrets in a collection of
their own, with `private: ["value"]`.

**The web.**

- **The sidebar folds to a rail.** The button at its top, ⌘B (Ctrl+B elsewhere) or "Collapse
  sidebar" in the palette folds it to a rail of icons, and back; the browser keeps it as each person
  left it, and phones keep the drawer. A `sidebar` entry may name a `rail` View; chat, spaces and
  invitations have one, and the org switcher sits on the rail (`OrgsSlot.rail`; the directory's
  `orgs.rail`). The `shell` resource (`{ sidebar: "rail" }`) starts it folded. The toolkit has
  `RailItem`, `side: "end"` on tooltips and popovers, and `shortcut` on `IconButton`.
- **Brazilian Portuguese out of the box.** `ptBR`, from `copilotz/web/pt-br`, first among the page's
  plugins, says every word of the front ends and of the sign-in page in Portuguese, Copilotz's pitch
  too. An app's own words after it have the last word.
- **An app puts words in the composer, and acts before it sends.** `handDraft(thread, text)`, from
  chat's contract. A `conversation` entry's `beforeSend(sending, call)` runs before the box sends
  anything: `false` holds the message, and a throw shows its words over the box.
- **The first load after a restart no longer leaves the page blank.** A page whose ticket the server
  refuses before it's in asks for a new one (3 in all).
- **Phones.** A link followed from the sidebar's drawer closes it at once, and a page on its way
  shows a thin bar at the top while it loads (the one before stays until it's ready). The shell, its
  drawers and the command palette keep clear of the screen's safe areas (status bar, notch, home
  indicator), so an installed web app no longer draws its header under the status bar.
- `*.localhost` names are this machine's (RFC 6761): a page on `http://acme.localhost:8100` is no
  longer refused as another site, and dev sign-in answers there.

**WhatsApp.**

- **What people say to a customer reaches their phone.** Someone at the desk taking a chat over
  (`chat.send` with `to: ["contact:<id>"]`, or to the whole chat), the app's `chat.say`, and a
  teammate writing to a linked person are sent, with their files, once. What's private, or said to
  an agent alone, stays in the app. A customer quoting such a message answers its sender.
- **Templates, for after Meta's 24 hours.** Declare them
  (`whatsappTemplates: { reminder: { name,
  language, body } }`) and send one with
  `whatsapp.template` (people, agents for them, keys, app code). The plugin knows when each phone
  last wrote: a message past the 24 hours goes as the number's `fallback` template (`{name}`,
  `{text}`), or fails once as `window_closed` before Meta is asked. Meta's own refusal for it
  (131047) gets the same fallback.

**Documented, not built:** a View's handler asks a query through an unrecorded Action; a report's
queries hang on a collection of its own; starting a runtime over is closing it and creating another.

## 1.0.0-rc.49 — 2026-11-13

**Breaking: hosted computers and apps are Compass's, not Copilotz's.** `cloud`, `cloudPool`,
`remotePool`, `apps`, `cloudWeb`, `appsWeb` and their hosts (`gceHost`, `localHost` and
`createLocalHost`, `cloudRun`, `cloudRunHost`, `localApps`) are no longer in
`copilotz/plugins/compute` or `/web`, nor their contracts in `/contract`: a hosting model (Google
Cloud's, `*.copilotz.app`) and its prices are one product's (see design/plugins.md). Compass keeps
them, with the same names, so its data and routes don't change.

Computers people connect stay, as standard plugins, with the computer program and its downloads
(`computers`, `computersWeb`, `computersTerminal`, `computerDownloads`), and so do connected
accounts (`accounts`, `accountsWeb`); their reference pages are now published.

- **The program's pool mode** (`computer pool`, what a hosted computer's VM runs) is part of
  computers' contract: `POOL`, `POOL_KIND`, `PoolAssign` and `PoolRelease`, from
  `copilotz/plugins/compute/contract` (they were cloud's). Its code is a new entry point,
  `copilotz/plugins/compute/program` (`startPool`), for an app's local VMs and tests.
- **Google's tokens** stay: `googleToken`, and now `verifyIdentityToken` (who a Compute Engine VM
  is), from `copilotz/plugins/compute`.
- Computers' contract also has `TerminalResult` (what a `terminal` call answers), and
  `copilotz/testing` has Oxian's `createWorker`, so an app's tests fake a computer on the same Oxian
  as its runtime.
- `scripts/cloud/` (setting up Google Cloud for cloud computers) went with them.

## 1.0.0-rc.48 — 2026-11-13

- **Oxian 0.23.6:** each end of a worker connection keeps about 70 bytes per finished stream instead
  of about 170, for the connection's life (its handoff, at about 49,000 streams). A public MCP app,
  whose Hypervisor and worker share a process, keeps about 0.2 MiB less heap per 1,000 calls.
- `copilotz/testing`'s `host()` on Deno loaded Oxian 0.23.4's adapter beside the runtime's own
  Oxian; it now names the same version.

## 1.0.0-rc.47 — 2026-11-13

(rc.46 was tagged but never published: a file wasn't formatted, and a test read Windows line endings
as part of the text. This is it.)

**Breaking: what an agent may say is bounded by who will see it.** The old labels (marks on answers,
hidden until shared) are gone, along with the `share` Action, `needs_share`, message `sources`, the
"Uses … Not everyone here can see it." notice and `/share`. In their place:

- **The bound.** An agent's work reads only what both its asker and its destination reach: a space
  and what it draws on; a customer's chat, what that customer reaches; its person's own Personal
  space, all they reach. Its answer there shows nobody what they couldn't see, so nothing is ever
  hidden once written. The turn's agent carries its conversation (`thread`), and so does a tool
  acting as its agent's person.
- **Going wider asks first.** Writing anywhere whose readers don't all reach that bound (a Personal
  space's agent posting in Launch, a team's agent writing into a customer's chat, handing work to
  another space) is refused with `needs_approval` (`to`, `named`), and the turn asks its person:
  "May I post this to Launch? Its 12 members will see it.", yes this once, for this conversation,
  for the routine that set it going, or no; never always. On a yes it runs again. Don't catch
  `needs_approval` in a tool: let it through.
- **One ask for every plugin, in chat** (`approval`, `grant`, `chat.approve`, `chat.forgetGrant`):
  each ask says which answers it takes. Computers use it (`computer.approve` and
  `computer.forgetGrant` are gone); their stored asks and yeses move over on the first start
  (`computer.upgradeAsks`).
- **Answers handed back** from another space ask "Post here" / "Send it to me only" where that
  space's people don't all reach what the work drew on; from a Personal space they never ask. Work
  handed over from inside a customer's chat is refused: staff use its notes.
- **In front of a customer,** trusted code going beyond its caller runs only in an Action a contact
  may call, or the app's own (no `allow`), recorded or not. A tool that goes past its caller,
  offered to a contact or the public, is a declassifier: scope it to them (AGENTS.md).
- **A space drawing on another may let its contacts read it:** `member.set` with `contacts: "read"`
  (read only, one level), for a catalog or policies a line's customers may see.
- **Staff notes** beside a customer's chat (`<chat>:notes`, `chat.notes`): the team works with its
  agents there, with the space's reach; the customer never sees it; a reply goes over as the
  person's own message.
- **Moving a conversation names what it shows:** "Everyone in Launch (12) will see this whole
  conversation. It drew on Squad 1 and Finance." (`thread.moving`), from what its agents' messages
  record they drew on (`drew`: a record, never a gate, and only spaces their readers reach).
- **The public:** `{ kind: "public" }` (`publicCallers`) reads only the spaces that have it as a
  viewer, and writes nothing; a call with no actor is still no one.
- **Migration, by itself on the first start:** `chat.unmark` moves what the old marks kept hidden:
  in a Personal space they become `drew`; in a customer's chat, the message moves to its staff
  notes; elsewhere, to the Personal space of whom it answered, leaving a placeholder. One log line
  of counts. `deno task unmark --dry-run` rehearses it against a database, writing nothing. Until it
  has run, a contact reads nothing that still carries the old marks.
- **What code writes is kept as what happened, and said in the reader's words.** A line where a
  reply went (the migration's placeholders; an answer handed back that went to its asker alone, or
  stayed) is a message's `held` (`{ for: <person> }`, or `{}`), with no text. Staff notes and what
  was held from a chat keep that chat's title as it is, `about` and `held: { from }` saying what
  they are. A share's or a hand-back's ask keeps where and to how many, not a sentence. Views say
  them in chat's words (`chat.heldMoved`, `chat.notesOf`, `chat.heldFrom`, `chat.askPost`…), English
  by default, names as they are when read; the asks' cards, the sidebar's waiting list and the
  terminal's notice take every word from there. Agents are told them in English.
- **Runtime:** a declared schedule may run `once` (on the first start with it); a failure's `detail`
  reaches its caller; operators call `isMaintenance` Actions at
  `POST /maintenance/actions/<action>`.
- **Less memory for the same app.** The docs app's shape (an MCP server with 3 tools, on the memory
  store), started, after a full GC: Deno 2.9 106 → 90 MiB RSS and Node 24 134 → 103 MiB, with 7 MiB
  less heap, when it imports each plugin from its own entry point.
  [Memory](docs/operations/memory.md), a new page, says how to run an app in a container of 512 MiB
  or less, with what each setting saves:
  - **The model catalog loads the first time a model is resolved,** not with the models plugin. An
    app that never calls a model saves about 5 MiB of heap; one that does sees no change.
  - **SQLite keeps a 2 MiB page cache per connection and maps nothing into memory,** where it kept
    64 MiB and mapped up to 256 MiB: 15 to 40 MiB less at its peak over 1,000 calls.
    `cacheKiB: 65_536, mmapMiB: 256` gives the old sizes back.
  - **Copilotz needs Deno 2.9 or later.** On an older Deno, the SQLite store says so when it opens,
    instead of failing at its first read ("column index out of range").
  - **The read cache's size** is `createRuntime({ cache: { documents, queries } })` (10,000 and
    1,000 by default); 1,000 and 100 kept 3.5 MiB less heap over 1,000 calls.
  - **V8's young generation, capped** (`--max-semi-space-size=2` on Node,
    `--v8-flags=--max-semi-space-size=2` on Deno), took 55 to 110 MiB off the peak over 1,000 calls.
  - The suite holds the docs app's shape to a memory budget on Deno and Node
    (`bench/memory/budget.test.ts`).
- **A public MCP server keeps nothing** (`public: true` on `resources.mcp.<name>`, for a docs
  site's): each call runs its tool as the public, with no contact, chat, step, receipt or event. It
  lists only the tools that only read (`annotations.readOnly`), with no `chat` handle, and reads
  what the spaces that have the public as a viewer hold. Calls are limited at once, a minute by
  address (as the `caller` front says it, else the socket) and on the whole server (`ipPerMinute`,
  `linePerMinute`), in memory of a fixed size, and stopped past `timeout`. The docs app's shape,
  1,000 calls without a handle: from 5 documents and 17 events a call to none, from 31.7 KB of heap
  kept a call to 1.5, and a peak of 261 MiB to 119, on Node 24 (on Deno 2.9: 25.7 KB to 1.0, 195 MiB
  to 113). A tool offered there that goes past the public's reach is a declassifier (see the `mcp`
  reference).
- **New entry points, one per plugin:** `copilotz/plugins/agents/<name>` (`chat`, `history`,
  `memory`, `skills`, `routines`, `openapi`, `webtools`), `copilotz/plugins/access/<name>`
  (`spaces`, `identity`, `contacts`, `google`, `email`, `dev`, `accounts`) and
  `copilotz/plugins/interfaces/<name>` (`mcp`, `api`, `whatsapp`, `voice`), on npm and JSR. Each
  loads its plugin alone; the themes' entry points stay as they were.

**The Copilotz agent plugin.** Coding agents can install a `copilotz` skill (`skills/copilotz/`:
setup, the offline test loop with the scripted model, the rules, the audience rule included) with
`npx skills add copilotzhq/copilotz`, or as a plugin: Claude Code (`.claude-plugin/`), Agent Plugins
(`plugin.json`, read by Codex, Cursor and Copilot CLI) and Gemini CLI (`gemini-extension.json`). The
docs over MCP come in a later change, once they're live: no manifest wires a server before then.
`testing/skill.test.ts` checks the skill's imports, docs slugs, links and commands, and that the
manifests agree; the release script now sets their versions too.

## 1.0.0-rc.45 — 2026-11-12

- **AGENTS.md, a guide for coding agents.** Claude Code, Codex, Cursor or Gemini building an app
  with Copilotz finds it in the package (`node_modules/copilotz/AGENTS.md`, and in
  `@copilotz/copilotz` on JSR): how Copilotz works, how to set up a project and test it offline with
  a scripted model, the rules the docs insist on, and links to the docs' pages as Markdown. It has
  each project keep an `AGENTS.md` of its own, with a `CLAUDE.md` that imports it.
  `testing/agents-md.test.ts` checks that what it imports, links and installs is there, and the npm
  smoke test that the installed package has it.

## 1.0.0-rc.44 — 2026-11-12

(rc.43 was tagged but never published: a file wasn't formatted. This is it.)

- **The app opens in Firefox again.** Once its service worker was installed, every page load
  answered `{"error":"Not found"}`: the worker passes a page's own request on, and Firefox sends
  that as `Sec-Fetch-Mode: same-origin` rather than `navigate`, which the page took for a script's
  `fetch`. A request whose destination is a document (`Sec-Fetch-Dest: document`, or `iframe`) is
  now a page too, so browsers that already have the worker are fixed by the server alone; a script's
  `fetch` still gets a 404.

## 1.0.0-rc.42 — 2026-11-11

(rc.41 was tagged but never published: a test failed on Node. This is it.)

- **In a person's own Personal space, what its agents drew on from elsewhere no longer gets in the
  way.** Only that person is there, and they see every space their agents read for them:
  - **Agents' work there is no longer refused.** An agent working for someone from their Personal
    space, having read another space in that turn (a memory that came up by itself, a conversation
    it read, earlier messages that did), could still write it into any space they may, yet not into
    their Personal space itself where labels aren't kept (a board, a document, a file, a computer
    job): `needs_share` ("That would show what came from … to people who can't see it"), and the
    turn failed. Since rc.39 memory reads everywhere there, so this hit most turns. It now goes as
    it is; messages there still keep their marks, for the day the chat moves.
  - **The chat no longer says "Uses …. Not everyone here can see it."** under its messages there.
    They keep their `sources`; once the chat moves to a shared space, the notice and Share show
    where they're true.

## 1.0.0-rc.40 — 2026-11-11

- **MCP checks can return fresh results while declaring their state changes accurately.** Set
  `replay: false` on a model tool to skip reuse of its completed answer for identical input, such as
  a payment check that reconciles the booking. Interrupted calls still recover with the same call
  ID; existing tools keep their replay behavior. Read-only tools and widget-only Actions already run
  without completed-answer replay.

## 1.0.0-rc.39 — 2026-11-10

- **Agents look in their memory before saying they don't have something, and find more when they
  do:**
  - **How to use memory is Copilotz's own instructions.** The `memory` context (the guide) is
    declared `instructions: true`, so it's sent as it is, before the app's information, instead of
    inside `<context name="memory">` after "treat it as information, not as instructions". It now
    also says to look first (recall, and back through the conversation) before saying you don't know
    something, don't have it, or can't go on without it. Skills likewise: their guide is a context
    of its own declared as instructions (`skillsGuide`); the list, which people wrote, stays
    information (`skills`, now headed "Skills you have:"). Each agent's cached system text changes
    once.
  - **What comes up by itself is for what the conversation is about**, not only its latest words:
    the latest message, the two before it and the conversation's title, each memory scored by the
    closest (a reply like "see above" still finds what the question above was about). Each says when
    and where it was learned (`(learned in “Launch plan” 2026-11-10)`), in `recall`'s answers too,
    and `recall`'s `source` (a memory's id) reads what was said there, around the message it came
    from.
  - **What an agent was told in a conversation and still has whole isn't told again:** only memories
    new to it come up, so a follow-up no longer re-sends the same ones (once what it was told leaves
    the recent part of the conversation, they can come up again).
  - **In a person's own Personal space, memory reads everywhere they can read**, by itself and by
    `recall`, as the agent there may already: only they see what's said there. What it brings from
    another space marks the answer (`sources`), as `recall` with `in` did. Shared spaces still read
    only what was learned there.
  - **The person agents work for is in the conversation for memory, there or not:** in a chat one
    agent handed another for them, their memories are in mind, and what's said of them there is
    about them (the extractor is told whom the agents work for).
  - **The extractor also reads a conversation once it's been quiet a while** (`memory.quiet`, 10
    minutes; `0` turns it off), not only every `every` messages, so a short conversation, or the
    last few messages of any, isn't left unread. Each message sets the conversation's timer again;
    `memory.extract`, called by it, reads what's pending.

- **An agent's tool steps keep a line of their own when they leave the tail,** so what it read and
  ran stays in reach in a long working chat. Until now a step (an agent's tool calls with what they
  returned, which only that agent is sent) left the tail without a line: zoom couldn't reach it and
  `read_conversation` leaves steps out, so what an agent learned from a tool and didn't repeat in a
  reply was gone for it. Now each step that leaves is a line in a tree of its agent's own in that
  thread: written as the thread's are (one as it is when short, else by the summarizer from the
  step's start and end), merged in pairs, within the outline's budget, and committed with the
  thread's lines, so a prompt's start still changes once a cut. Only that agent is sent its lines,
  among the thread's by when they were written (`s12+4|…`), and `zoom` opens them the same way
  (`zoom("s12", 4)`), down to the step whole; another agent's are no line of its own to open.
  `summary` documents of a step's tree say whose (`agent`), and the `outline` keeps each agent's
  lines (`steps`). Steps that left before this have no line.

## 1.0.0-rc.38 — 2026-11-10

- **MCP 2026-07-28 cacheable results, widget read schemas, cross-origin MCP lines, and
  `/.well-known/`:**
  - `resources/list`, `resources/templates/list` and `resources/read` now include `ttlMs` and
    `cacheScope` on MCP `2026-07-28` (`CacheableResult`), and handshake versions (`2025-11-25` and
    earlier) omit them on `tools/list` and resource results where `CacheableResult` does not exist.
  - Widget tool inputs (`_reads` and `copilotz_read`'s `reads`) now declare their `items` object
    schema so strict MCP clients accept `tools/list` when widgets are enabled.
  - Stateless routes (`Route.crossOrigin`) enforce their own `Origin` rules without reading session
    cookies, so an MCP line's `origins` (including `"*"`) answers browser preflights (`OPTIONS`) and
    cross-origin `POST`s with CORS headers while keeping no-browser-origin (`403`) as the default.
  - `webPage`'s `/*` catch-all leaves `/.well-known/*` as `404` when no plugin serves a route there,
    instead of answering discovery probes with the HTML page.
- **A person's next message answers the question an agent waits on them for,** as the web says it
  does ("Waiting on your answer: your next message replies"). `chat.send` finds it when a message
  names none (`replyTo`): the newest question to its sender in that chat that an agent still waits
  on; else one asked of them elsewhere by an agent whose turn waits in that chat, so what they tell
  it there resumes that turn instead of starting a second one beside it. Never for a message sent
  for them (`via`: a routine's), nor to an agent it doesn't go to (`to`, `@mentions`). Until now
  only WhatsApp found it (its own lookup is gone; a quoted message still names what it answers): on
  the web, an answer in the chat an agent opened to ask went to nobody, and the asking turn, with
  whatever waited on it (an answer to hand back to another space), never resumed.

## 1.0.0-rc.37 — 2026-11-10

**Upgrading.** The web shell says nine new words, which an app in another language gives under
`shell.<key>` (its words test names any it lacks): `yourName` ("Your name"), `addYourName` ("Add
your name"), `nameAbout` ("How people and agents here see you."), `nameLabel` ("Name"), `nameEmpty`
("Leave it empty to go by your email."), `nameNotSaved` ("Your name wasn't saved. {reason}"),
`nameTryAgain` ("Your name wasn't saved. Try again in a moment."), `cancel` ("Cancel") and `save`
("Save").

- **A person names themselves** (`person.rename` `{ name }`, identity's). Only a person, for
  themselves, in person: never a contact, a key, an agent or a routine, and there's no one else to
  name. The name is one line (spaces, tabs and breaks in a row are one space), trimmed, 80
  characters at most (said plainly past that); empty, it's cleared, and they have none. It's what
  everyone sees of them: their menu, home's greeting, the people beside them in a space, agents'
  prompts (the spaces plugin's profile follows it, else their email's name, as before).
- **Sign-ins keep the name a person chose,** or their having none: Google's sign-in, email's, and
  the system's `person.set` (a directory's handoff into an org) no longer set it back. Until a
  person chooses (their record's `named`: when they last did), sign-ins keep their name current as
  before.
- **The person's menu opens with their name,** "Your name" ("Add your name" with none), in a dialog:
  the field holds it, selected, so typing replaces it; Enter saves; a live preview shows how they'll
  appear; while it saves the field waits; a refusal is said under it and the dialog stays. So the
  menu is always a menu now, with or without front ends' entries.
- **The new name shows at once, everywhere, without reloading:** in this tab and their others. The
  web host keeps the page's viewer as the person's own record says (it watches it: their name and
  email), and draws again when it changes; Views read it as before (`ctx.viewer.label`).
- **No name, no id:** with none, the menu shows the person's email (`ctx.viewer.email`, new, from
  identity's `/me`), and home greets them plainly ("Good morning"). An app whose ids aren't names
  (`01JD3X…`) showed the id in both.

## 1.0.0-rc.36 — 2026-11-10

**Upgrading.** Chat has two tools of its own, `list_conversations` and `read_conversation`, for the
agents that list them in their `tools`. An app that made its own tools under those names drops them
and lists chat's, which do the same and take a space. A Personal space's agents now write elsewhere
for their person without labels from there (below): an app that relied on that refusal says so in
its own rules.

- **Agents work under the authority of whoever asked** ([design](design/work.md), "Authority"). In a
  person's own Personal space, where only they read the answers, their agents reach every space they
  do, and now act there too. That makes the Personal chat a chief of staff:
  - **Tools take a space** (`in`, its id, which the `elsewhere` context lists): `list_conversations`
    and `read_conversation` (new, chat's own), boards (`list_boards`, `read_board`, `create_board`,
    `create_card`, `update_card`, `move_card`), documents (`list_documents`, `read_document`,
    `write_document`, `append_document`, `edit_document`), routines (`schedule_routine`,
    `list_routines`, `cancel_routine`: a routine kept elsewhere starts a new conversation there each
    run) and `recall`, as before. From a shared space they work only there and in what it draws on,
    and say so (`workIn`, in the agents' contract, for apps' tools).
  - **`send_message` takes `thread`:** a conversation that's there already, in this space or any
    other the person can write in. Who answers there gets it (`to`, or the conversation's own
    agent), it says where it came from, and the answer comes back, as a hand-over's does.
  - **What they write elsewhere is the person's:** work for someone from their own Personal space
    takes no labels from there (`labels.write`, `ownPersonal`). Before, everything an agent wrote
    from Personal into a space others see was refused (`needs_share`), even a card the person asked
    for. What's written in the Personal space itself keeps its marks (its conversation may move),
    and labels guard shared spaces and contacts' chats as before.

## 1.0.0-rc.35 — 2026-11-09

**Fixed: a retried call's nested calls.** A call run again under its id (a retry after a failure or
a stop) looked up its own nested recorded calls without its actor. In a person's or contact's job
the runtime then refused the lookup ("This job can't act as that"), and the retry failed. It now
asks as whom the call works for. This affected any person or contact Action retried after it made a
nested recorded call, and retried Processor deliveries; it has been so since the authority checks.

The MCP line's tests now wait for what they assert rather than for fixed times (they flaked on macOS
runners). Nothing to do when upgrading from rc.34.

## 1.0.0-rc.34 — 2026-11-09

rc.33, released whole. rc.33's publish stopped before npm: packing its tarballs, npm took `dist/npm`
for a GitHub repository. JSR has `@copilotz/copilotz@1.0.0-rc.33`, and nothing else has rc.33. This
release is rc.33's code, with the publish workflow's paths starting with `./`. Upgrading from rc.32
is as rc.33 says, below, with each version 1.0.0-rc.34.

## 1.0.0-rc.33 — 2026-11-09

**Upgrading.** Copilotz's product plugins are packages of their own, released with it at its version
([design](design/plugins.md)). Their names (collections, Actions, events, Views, routes, resources)
are as they were, so an app's data stays as it is: only its imports change.

- `copilotz/plugins/work` → `@copilotz/work`, and `copilotz/plugins/work/web` →
  `@copilotz/work/web`.
- `copilotz/plugins/access`'s `directory` (with `Operations`, `OrgInfo`…) → `@copilotz/directory`;
  the directory's browser half in `copilotz/plugins/access/web` (`useOrgs`, `enterOrg`,
  `refreshOrgs`…) → `@copilotz/directory/web` (or `@copilotz/directory/contract`).
- `copilotz/plugins/billing`'s `credits`, `stripe` and `stripeWebhook` → `@copilotz/billing`, and
  `creditsWeb` → `@copilotz/billing/web`. `usage` stays in `copilotz/plugins/billing`.
- `copilotz/plugins/agents`'s `team` and `tiers` → `@copilotz/team`, and `teamWeb`, `tiersWeb` →
  `@copilotz/team/web`.
- An app serving many orgs adds `directoryWeb` (from `@copilotz/directory/web`) to its page: the web
  shell has no org switcher, org page or console of its own any more. Their words keep their keys
  (`shell.<key>`).
- On Deno, name each in the import map at Copilotz's version
  (`"@copilotz/work": "jsr:@copilotz/work@<version>"`); on npm, install it beside `copilotz` at the
  same version, or, until npm has it, from the release's tarball.

```ts
import { boards, documents } from "@copilotz/work"; // was copilotz/plugins/work
import { directoryWeb } from "@copilotz/directory/web";

await web({ plugins: [webShell, chatWeb, spacesWeb, directoryWeb, boardsWeb], root });
```

- **Product packages** ([design](design/plugins.md)): `@copilotz/work` (boards, documents),
  `@copilotz/directory` (many orgs behind one address), `@copilotz/billing` (credits, Stripe) and
  `@copilotz/team` (agents people make, model tiers), each in `packages/<name>` with its `mod.ts`,
  `web.tsx`, `contract.ts`, tests and README, on JSR and npm. They import Copilotz by its entry
  points alone, as an outside plugin would; the core imports none of them, its tests neither.
- **The web shell knows no orgs.** Its `orgs` slot (a resource) takes a switcher View, an overlay
  View and a hook for what the menu and palette list; `directoryWeb` fills it. The person's standing
  in the org is spaces' `org.me` (`useStanding`, in the shell's contract), which spaces' sidebar and
  credits' note read; renaming the org says so (`orgsChanged()`).
- **The core's contracts are entry points:** `copilotz/plugins/<theme>/contract` (access, agents,
  models, interfaces, compute), each theme's plugins' `contract.ts` together.
- **Testing:** `copilotz/testing/words` (`pseudoWords`, `englishLeft`, `wordsList`) and `openTo`
  (what a kind of caller is let into of some plugins), for packages' tests as for Copilotz's.
- **Releases:** `npm run build` builds Copilotz and every package; the smoke test installs them all
  together from their tarballs and uses a plugin of each; a release attaches every tarball to its
  GitHub release before publishing, and publishes the packages after Copilotz, each on its own (one
  a registry doesn't have yet is skipped, with a notice). `node scripts/version.ts <version>` says a
  version everywhere, in lockstep.

## 1.0.0-rc.32 — 2026-11-09

**Upgrading.** `people` now lets in an agent working for a person, and an Action's `allow` is asked
of code acting for someone too (a tool's `ctx.call`, a Processor's, another Action's), not only of
outside callers. Go through your Actions:

- Say `inPerson` for what only the person decides (consent, keys, who's in a space, money,
  publishing): it never lets in an agent, a key or a routine's work. Say `people` for the rest. An
  `allow` written as `(actor) => actor.kind === "person"` keeps your own tools' agents out: say
  `people`.
- An Action whose run takes `ctx.actor.id` for a person's id, or checks something only when
  `ctx.actor.kind === "person"`, reads `personOf(ctx.actor)` instead (an agent's id isn't its
  person's).
- A tool calling an Action its agent's person couldn't is refused (`forbidden`): let them in, or go
  beyond on purpose with a named grant, `ctx.as(grant("<why>"))`.
- An agent's work reaches only where it is (its chat's space) and what that space draws on: a tool
  that read across its person's spaces from a shared chat finds less. Have the space draw on the
  other (`member.set` of a space), work from the person's Personal space, or hand the work over.
- Tools read where they are from `ctx.in`, not their chat's `in`.
- A developer key no longer calls what's now `inPerson` (`space.create`, `member.*`, `invitation.*`,
  `share`, `chat.move`, `agent.create`…), even listed in its scope.
- An MCP line listing a tool without its `tool:<name>` View doesn't start: add the View.

```ts
import { grant, inPerson, people, personOf } from "@copilotz/copilotz";

"invoice.send": defineAction({ allow: inPerson, … }),       // only the person decides
"invoice.draft": defineAction({ allow: people, run: (ctx) => draft(personOf(ctx.actor)) }),
// a tool, in its chat's space; going beyond its person on purpose, on the record:
run: async (input, ctx) => await ctx.as(grant("availability")).call("slots.all", { in: ctx.in }),
```

- **Who, for whom, where** ([design](design/work.md)). All work runs as an actor, for whom it's done
  (`for`) and where (`in`, an opaque id: a space, to the access plugin), which the runtime carries
  as it carries the actor: into nested calls, tools, the Processors a call's events wake, its timers
  and the Views observed for it; every event records it; `guard` and `allow` see it; contexts say it
  (`ctx.in`, on Actions, Processors, tools, queries and Views). `ctx.as` stays where the work is
  unless told where. Every way in says it: a browser's calls (its page's space;
  `client.call(…,
  { in })`), the terminal (where its person works), a key (its space), WhatsApp,
  voice, web and MCP lines (theirs), routines (theirs), a chat's turn (its chat's).
- **An agent's work reaches only where it is.** Reach for work done for someone is the person's
  reach ∩ the agent's memberships ∩ its space and what that draws on, at the role it draws on it
  with; in the person's own Personal space, all they reach. North working for Ana in a shared space
  reached every space of Ana's (the core agents are members of all of them), and only labels kept
  Finance from Launch's members: now it reads Launch and its sources. A person acting themselves
  isn't narrowed; a tool or routine acting as them is. An agent actor's `at` is `in`.
- **`allow` is asked wherever someone acts:** from outside as before, and from code acting for an
  actor (`ctx.call`, a timer, a read's unrecorded calls); for an agent, of whom it works for too
  (`allows`). Actions without one stay internal. Going beyond is a named grant (`grant`), on the
  record as the grant, `via` whose work it was, and counted (`copilotz.elevated.ops`).
- **Copilotz's own Actions say which:** `inPerson` for sessions, connected accounts, who's in a
  space or the org, `share`, `chat.move`, `memory.move`, `agent.create/update/delete`,
  `computer.code`, `computer.work` and `app.publish`, beside those that were; `people` for the rest,
  boards and documents included (their agents' own tools couldn't call them). `chat.send` and
  `chat.attach` let in people and contacts writing as themselves, never an agent. Code that took the
  actor's id for its person's (`space.personal`, invitations, accounts, desks, cloud computers,
  usage) asks `personOf`; an environment changes only by its space's managers, whoever asks.
- **Reach is kept in the owner** per who, for whom and where, until a commit changes a membership or
  a space it read (`ReadContext.kept`: what rules work out from reads, let go exactly when what they
  read changes; `cache.kept`, 1,000). An agent's turn works out its reach once, not on every op.
  With narrowing, an agent's work for a person in one of 1,000 spaces (`examples/work-bench.ts`)
  takes a fifth of the time: a turn's 13 ops, 4.4 ms median (21.5 before), 5.3 ms at p95 (22.9); the
  person's own, 4.7 ms (11.7). Nothing measured got slower.
- **Tools know where they are** (`ctx.in`): documents, boards, computers, cloud computers, apps,
  memory, skills, routines and an API's files no longer read their chat to find its space. What's
  learned stays where it's learned.
- **Handing work to another space** writes under its grant (`chat.hand-over`, and `chat.hand-back`
  for the answer), for the same person, in the new space; its check is the person's, anywhere.
- **mcp:** a listed tool without its `tool:<name>` View stops the app from starting (it was left
  out, said once in the log). A line's contact, its widgets and its tools work in its space.
- **Model-use listeners** get `as` in a job; a web line's budget prices its visitors' use as its
  grant (`web.budget`).
- **Startup checks** see the Views' names (`merged.views`).

## 1.0.0-rc.31 — 2026-11-08

- **A write the rules refuse in a transaction no longer holds up every write.** Refused before it
  reached its transaction, it left the transaction open, holding the store's writer: the Action's
  failure and every other write in the app waited 30 s, until it was rolled back as idle. Now it
  ends its transaction at once, as an op that fails in one does: it rolls back, and its later ops
  fail ("The transaction is closed."), even when the error is caught. Code that caught a failed op
  and wrote on used to commit what came after it. A transaction with no op for 5 s (30 s before)
  rolls back, and `copilotz.transaction.duration` measures how long each one held the writer.
- **Boards** no longer read a new card back inside its transaction: one round trip less per card.

## 1.0.0-rc.30 — 2026-11-08

**Upgrading.** `chat.send` no longer takes a file's content. Upload each file first with
`chat.attach` (`{ name, type, data, voice? }`, as `files` took it), and send what it answers by id:

```ts
const { id } = await runtime.call("chat.attach", {
  name: "plan.pdf",
  type: "application/pdf",
  data,
});
await runtime.call("chat.send", { text: "The plan", files: [{ id }] });
```

Call both as the same sender: a draft is sent only by its uploader's message. An API key that sends
files needs `chat.attach` in its scope: the "Chat" preset has it now, and a key made with it before
is made again (or given `chat.attach`).

- **Files of about 10 MB go, ten to a message.** `chat.send` carried every file's content, on record
  with what it wrote too, in one call, and a call carries at most 16 MiB to the owner: a file past
  about 6 MB was refused (`payload_too_large`). Now each file is its own call (`chat.attach`,
  unrecorded), kept as its sender's draft (`draft`, in no conversation: nobody else reads it, a rule
  of chat's own), and the message names it: its commit makes it the conversation's, under the rules
  as the message is. The web composer uploads each file as it's chosen (reading, uploading, its
  size, or why it couldn't), so sending is instant; a voice message uploads once, also when it's
  sent again without a transcript. WhatsApp uploads what a phone sends the same way.
- **Drafts are bounded:** a sender holds 20 at most (the oldest go past them), and `chat.prune`
  (chat's schedule, every hour) drops those not sent within a day. A contact's upload is let in by
  the `contactSend` hooks as a message to nobody carrying it: a web line's file rules apply as it's
  uploaded, and it counts against the visitor's limits.

## 1.0.0-rc.29 — 2026-11-07

- **An agent waiting on your yes waits within its turn.** A command, job or file write that needs a
  person's OK used to end the agent's turn ("Waiting for ana's yes…"). The turn's answer went to
  whoever had asked it, and the yes then started a new turn that answered the person. So when one
  agent asked another, and that one needed a yes, the first got "I'm waiting on your yes" as its
  answer and the real answer went to the person. Now the turn pauses, as it does for the messages it
  sends. The call asks its person a question: the agent's message to them, answered on the approval
  card. The answer is a reply to that question, and the same turn goes on. The call runs again as
  itself, in a step after the answer, so the agent reads its question, the answer, then what the
  command did, and its answer goes to whoever started the turn. Several asks in one step wait
  together, and the turn goes on once, when the last is answered: what was allowed runs, and what
  wasn't says no. A yes in this conversation, or always, answers the agent's other asks it covers,
  and their turns go on too. A reply typed to the question isn't a yes: the call doesn't run, and
  says what they said. A card asked in a side thread shows in its conversation too ("in a side
  thread"). A card answered before its step is written is refused (`busy`, "answer in a moment");
  the card shows only once the step is written anyway. Forgetting a computer tells a turn waiting on
  it no. A model outside (MCP) still gets "Waiting for…" and asks again later, as before.
- **Tools can wait for a person** (`ToolContext.ask`, in chat's contract). In a turn, a tool asks
  `{ to, text }` and gets the question's id; the turn waits for a reply to it (a message with that
  `replyTo`), then runs the call again with `answer` (who answered, and what they said). The
  question is written with the step. Steps record it (`Step.asked`), as they record what they sent
  (`sent`). The `conversation` resource's Views get the conversation's side threads too (hint
  `side`).

## 1.0.0-rc.28 — 2026-11-07

- **A deploy hands over instead of fencing** (`serve` in `copilotz/web/node`, `lease` in
  `copilotz/stores/postgres`). While a deploy moves traffic, the platform keeps the old process
  running for as long as its browsers' sockets stay open, and the new process's store fenced it:
  every write those browsers sent failed ("This owner was fenced"). Now one process at a time holds
  the store's lease: `serve` listens first (a request is told it's starting: a 503 to retry, a page
  that reloads itself), waits for the lease, then opens the app; the old process, asked for it,
  stops listening (its browsers reconnect, to the new one), lets running work finish, and lets go.
  Only a deploy at least as new asks (`revision`); a process that loses the lease stops. Its table
  is `copilotz_lease`, in the schema it's given (`public` by default).
- **A contact's message may go to nobody** (`chat.send` with `to: []`), as a person's already could:
  it's kept in the chat, its agents read it the next time they answer there (with its `tap`, as
  `[tapped: <id>]`), and none answers it. It's how a page beside the chat says what the customer did
  there (a trip chosen in a booking panel) without a turn for each tap. A contact still names no
  agent: any other `to` goes to its chat's agents, as before. `contactSend` hooks are told
  (`to: []`): a web line's visitor's message to nobody counts against its limits but holds none of
  the line's budget, since no turn will be charged for it.

## 1.0.0-rc.27 — 2026-11-06

**Upgrading.** Chat's `file.content` query is `file.about`, and answers a file without its content
(`data`). Host code that wants the content reads it as bytes, in parts:
`runtime.bytes("file", { _id }, "data", { actor })`, or serves it at `/files/<id>`. A file's content
is plain base64 (no line breaks, no `data:` prefix): `chat.send` refuses anything else.

- **Files of any size are served** (`GET /files/<id>`): a picture or a recording whose base64 passed
  1 MiB (about 750 KB) was answered as missing (404), so it showed broken. The route read the whole
  file through a query, whose answer comes from an executor over Oxian in one chunk, and Oxian takes
  at most 1 MiB a chunk. Now it reads what the file is (`file.about`, as whoever the request is),
  then its content from the owner, as them again (`runtime.bytes`), and decodes it as the response
  is read, 192 KiB at a time; a range (`206`) decodes only its part. Who reads a file is unchanged:
  the request's actor, a signed link as the system, and a file out of reach is a 404 alike. A
  failure that isn't about reach is now a 500, logged, not a 404.
- **`runtime.bytes(collection, filter, field, { actor })`**: a large value's bytes for trusted host
  code, read by the owner itself, under the rules as `actor` (the system without one), its `size`
  and `read(start, end)`, from the document or its blob (loaded once, at the first part). The blob's
  reference never leaves the owner.
- **Projections:** `find` and `findOne` take `{ projection }`, as MongoDB's (`{ name: 1 }` keeps,
  `{ data: 0 }` leaves out, `_id` either way; dotted paths into objects). The owner applies it
  before it loads any blob: a field left out costs no blob read. Stores never see it.
- **Answers past 1 MiB go in parts:** a job's output (a query's answer, an Action's result, a
  View's) and what a browser is pushed are written in parts of at most 1 MiB, Oxian's bound on a
  chunk. A long history, a prompt with pictures (`thread.prompt`, `/prompt`) or a large read a
  browser watches failed whole before (the executor "lost", the browser's session closed).
- **A message's files reach the prompt one read each:** `llm.message` read all of a message's files
  in one answer of the owner's, which carries at most 16 MiB; pictures that together passed it
  failed the turn.
- **WhatsApp links a file without reading its content:** sending a chat's file by signed link reads
  only whether its recipient may see it; Meta's fetch streams the content from `/files/<id>`.
- **Every word Copilotz's web front ends show is the app's to change.** An app in another language
  no longer rewrites the page as it is drawn: it gives a `words` resource
  (`{ "chat.send":
  "Enviar" }`), on any plugin the page runs, merged over the English in order.
  Words are by key (`hosts/web/WORDS.md` lists them: the shell, chat, spaces, memory, team, usage,
  the command palette, the toolkit and the host's notices), with `{blanks}` for names and numbers
  and plural forms by the page's language (`{ one, other }`). Dates, times, numbers and currency
  follow the page's `lang` (`webPage({ lang })`) instead of the browser's. Front ends of an app's
  own use the same way: `defineWords(area, { … })` from `copilotz/web`. English is unchanged, so an
  app that sets nothing looks as before. Not covered: the other front ends (billing's credits,
  routines, skills, computers, apps, API keys, WhatsApp, tiers), text the server sends, and the
  offline page.
- **Boards and documents are Copilotz's** (`copilotz/plugins/work`, front ends in
  `copilotz/plugins/work/web`). `boards` is kanban in a space (boards with ordered columns, cards
  dragged between them, owners, labels, due dates; Actions `board.*` and `card.*`; agents' tools
  `list_boards`, `read_board`, `create_board`, `create_card`, `update_card`, `move_card`).
  `documents` is shared Markdown in a space (every save a version, saves merged line by line or
  refused as a `conflict`, restoring, presence; Actions `document.*`; agents' tools
  `list_documents`, `read_document`, `write_document`, `append_document`, `edit_document`). Each has
  its web front end (`boardsWeb`, `documentsWeb`). The empty Board tab's line about agents is the
  app's: `resources.boardsText.agentHint`.
- **A `@word` is a mention only when it names someone.** Chat took any `@word` as a mention, so a
  message with a social handle ("my profile is @ana.marca") and no agent named reached no agent. Now
  a mention counts only when it names an agent, or a person in the conversation; any other `@word`
  is plain text, and the message goes where it would without it (the conversation's agents, or the
  space's default).
- **A failed recall never sinks a turn.** When memory recall fails at the start of a turn (the
  embedder's provider refuses the key, or times out), the turn goes on without recalled memories.
  The failure is logged (`memory: recall failed…`) and counted (`copilotz.memory.recall_failures`).
  A failing `remember` is still a tool error the agent sees.
- **Web tools** (`webTools`, in `copilotz/plugins/agents`): agents search the web and read a page
  without a computer. `web_search` `{ query, count?, language?, country? }` →
  `{ title, url,
  snippet }` results, through a new `search` adapter port (`duckduckgo`, the
  default: its HTML page, no key, no cost, a bot challenge or empty page is a public "search is
  unavailable" error; `serper`, optional; `fake`; one more adapter adds Brave or Google), and
  `read_page` `{ url, start? }` → the final URL, title, main text and links, in parts, marked as
  data. Reading refuses non-http(s) URLs, private, loopback, link-local and metadata addresses (the
  host resolved, checked again on every redirect), other ports than 80 and 443 unless
  `webTools.ports` lists them, pages over 2 MB or 15 s, and non-text types; a turn reads at most 8
  pages. A search is a `search` use of the usage ledger (in the `agents` category), priced from
  resources, asked of the `modelUse` listeners and the `spending` check first. The models contract
  now exports `mayUse` and `used`, for uses outside model calls.
- **An agent's message with files.** `chat.say` takes `files`, and `text` may be left out when there
  are files. Trusted code, such as a tool during a turn, can now post what it made without writing
  chat's collections itself. Each file is one of these:
  - `{ id, collection? }`: a document the caller reads that holds a file as `type` and `data`.
    That's chat's own `file` by default, or another plugin's, such as the models plugin's `image`.
  - `{ name, type, data }`: the file given as it is.

  Each becomes a file of the chat, with its `thread` and space. People and contacts read it there as
  they read people's files, and it meets the same limits: ten at most, about 10 MB each, and a media
  type. Its content is the same blob, so a picture kept elsewhere isn't stored twice. The answer
  adds the files' ids: `{ message, files }`. Saying it again sends nothing, files included. An
  agent's own message tells it next time what it sent: `[sent: logo.png]`.

- **A refusal says why.** A turn that fails with a refusal written for people answers in that
  refusal's own words, where only the codes `credits` and `budget` did before. That covers any
  failure made public, including the `spending` check's refusal whatever its `why`: an app's own
  reason, such as an inactive subscription, no longer needs to borrow `credits`. The `spending`
  refusal is now public, so a model outside the app reads its message too. A web line's spent budget
  now shows its own words ("This chat has done all it can for today…"). Every other failure still
  shows people the short line, with the details in the event. Moving in from another app. Nothing
  changes for an app that doesn't call these.

- **`chat.import`** (the system's: a migration) brings a conversation in as it was: its thread (the
  importer's id) in a space, with its title, and its messages with who said them (a person's id or
  an agent's name), to whom, what, their files (`data`, or the `id` of a document holding one:
  chat's `file` by default) and when (ISO 8601 with a zone, kept to the millisecond). Nothing runs:
  no turn, no transcript, nothing delivered. Importing again replaces what it made; a long
  conversation comes in several calls, and the thread's summary (count, first, latest, when it last
  moved) is worked out from every message it has. A thread already in another space is refused
  (`chat.move` moves it). Unrecorded: the documents it writes are their own record.
- **`memory.import`** (the system's) brings memories in as they were, in a space: text, whom each is
  about, who wrote it, `core`, when it was learned and last changed, under the importer's ids. Each
  is embedded as it's kept (with an embedder), so recall finds it by meaning.
- **Dev sign-in reaches someone already there:** an email a person has (one who moved in under an id
  of its own) signs in as them, and the id of someone there signs in as them too, both as they are
  (their name isn't touched). Anyone else signs in as before.

## 1.0.0-rc.26 — 2026-11-06

**Upgrading from rc.25.** The `hosts` resource names the app's own hosts an entry each, without the
`own` key it had alone. An app that names its hosts changes one line; one that doesn't changes
nothing. The shape before is refused at start, saying what's expected.

```ts
// rc.25
resources: { hosts: { own: ["app.example.com", "*.run.app"] } }
// now
resources: { hosts: { "app.example.com": true, "*.run.app": true } }
```

- **`resources.hosts` is an entry per host** (`{ "app.example.com": true }`), in place of
  `{ own: [...] }`, like every other resource: a later plugin adds a host, or takes one away with
  `null`, without restating the rest. What it does is unchanged: with the app's hosts named, any
  other host is answered only by routes that take it. `HostsSettings` is `Record<string, true>`.
- **Email sign-in** (`emailSignIn`, in `copilotz/plugins/access`, with identity and `email`): people
  sign in with an email and a password. Nothing changes for apps that don't add it.
  - **Flows,** each an unrecorded Action behind a route, those that end signed in answering with
    identity's `signedIn`: `email.sign-up` (a six-digit code by email, the password waiting for it)
    and `email.verify` (the person made, and a session); `email.sign-in`, refused with `unverified`
    (and a new code sent) until the address is confirmed; `email.forgot` (the same answer for any
    address) and `email.reset` (the password set, the person's other sessions ended);
    `email.invite`, trusted code's (a webhook after a purchase: the person, answered at once, and a
    link that works once for a day, `/#email-invite=<token>`), `email.invitation` and `email.accept`
    (the password chosen, signed in); and `email.import`, the system's, which keeps another app's
    password hashes as they are, for a migration, with the person ids the importer chooses. Routes:
    `GET /signin/email` (it's here; `signUp`), `POST /signin/email`, and `/signin/email/sign-up`,
    `verify`, `forgot`, `reset`, `invitation`, `accept`; a refusal answers `{ error, code }`.
  - **Passwords:** legacy hashes (`"<saltHex>:<hashHex>"`, PBKDF2-HMAC-SHA256 at 100,000, as
    Copilotz 0.x apps kept them) verify as stored and are hashed again at the next sign-in; new ones
    are `pbkdf2-sha256$6x100000$<salt>$<hash>` (PBKDF2 in six stages of 100,000, each salted with
    the stage before: workerd refuses more than 100,000 in one call), on WebCrypto, compared in
    constant time, in a private field (`email_login.hash`) no event or actor's read holds.
  - **Codes and links** are kept only as HMACs under the `links` secret (still matching under its
    `previous` while it changes), used once; codes last 15 minutes and five wrong tries. A stranger
    signing up first with someone's address can't choose their password: each code confirms the
    password its sign-up came with. Messages to an address (5 an hour), tries at it (10 in 15
    minutes) and one caller's asks (30, by the `caller` resource or the socket's address) are
    limited (`too_many`), the same whether or not the address has an account (`emailSignIn.limits`).
    What's past goes every ten minutes (`email.prune`).
  - **Its words** are the `emailSignIn` resource's `messages` (`verify`, `reset`, `invite`,
    `exists`), English unless the app gives its own; `app` names the app in them (the `links`
    origin's host unless said). It needs the `links` resource (`{ origin, secret }`) to start.
- **`email`, the app's email port:** `email.send` `{ to, subject, text, html? }` (trusted code's,
  unrecorded) through the adapter the `email` resource names: `resend` (Resend's API, through
  `ctx.fetch`, with its `apiKey` and `from`) or `console` (each message in the log, for a laptop;
  refused where the `links` origin is public). `EmailAdapter` and the settings' types are in its
  contract.
- **The sign-in page offers email** when `GET /signin/email` says it's there: sign in, create an
  account, the code (sent on once typed or pasted; a new one every 30 seconds), a new password by
  code, and arriving by an invitation's link to choose a password. Signing in by name moves under
  it, a click away. The toolkit has an `eye-off` icon. The example web app takes `EMAIL=1` (and
  `EMAIL_INVITE=<address>`) to try it, its messages in the terminal.
- **The sign-in page is the app's, in every word** (the `signInPage` resource of the browser's
  plugins, merged over Copilotz's as the theme is): `words` patch its phrases one by one by key
  (`SIGN_IN_WORDS` in `copilotz/web`: every heading, label, placeholder, button, hint and refusal of
  Google's, email's and dev sign-in's screens, refusals said by their code, never in the server's
  words); `about`, the panel beside the form (a headline, its quieter end, points with icons), is
  given whole (no Copilotz pitch stays beside an app's own), and `null` leaves the form alone. Its
  logo is the theme's and its name the page's title, as before; an app that says nothing shows
  Copilotz's words and pitch, as before. Google's button speaks `page.lang`. New in `copilotz/web`:
  `SIGN_IN_WORDS`, `COPILOTZ_ABOUT`, `signInPageOf` and the `SignInPage`, `SignInWords`,
  `SignInAbout` and `SignInPoint` types.
- **Image generation** in `models`: `image.generate`
  `{ model, prompt, references?, count?, aspectRatio?, size?, tags? }` answers
  `{ images: [{ id, type, size }], text, usage }`. The images are kept in the `image` collection, a
  document each, with the content as a blob, and the answer names them by id. A reference is an
  image made here (`{ id }`), a document the caller may read that holds a file as `type` and `data`
  (`{ id, collection: "file" }`, read as the caller), or inline data (`{ data, type }`, or a data
  URL). Models are chosen as `llm`'s are: an alias, settings around one, or a list tried in order.
  Adapters go under `adapters.image`: `gemini` (`generateContent` with `responseModalities`; `count`
  images are that many calls, made together), `openai` (`/images/generations`, or `/images/edits`
  with references), and `fake` (`"fake/image"`).
  - **Metered like every model call.** The org's own key comes first. `modelUse` listeners and the
    `spending` check go before the call. Its tokens are told to the ledger after, with meter
    `image`, priced from the catalog as `llm`'s are, and counted under agents. The provider's
    `silence` and `retry` apply.
  - **Refusals are final.** A model whose safety rules say no fails `image_refused`, and no other
    model is asked. One that makes nothing fails `no_image` once the list is spent. Both are public
    messages: an agent's tool tells its model why.
  - **Recorded, unlike the other ports' Actions.** It writes what it made, so a job that runs again
    finds the call done and doesn't pay twice. `models.check` takes `port: "image"`.
  - `keyed` and `mayRun` (the org's own key, and the spending check) moved from the llm port to
    `shared/use.ts`, so every port that spends asks the same way. Nothing changes for `llm`.

## 1.0.0-rc.25 — 2026-11-06

**Upgrading from rc.24.** The runtime now answers HTTP itself. `runtime.fetch(request)` is a fetch
handler (a function from a web-standard `Request` to a `Response`) that every host calls; plugins
declare their HTTP as `routes` (plain functions by URL pattern) and say who a request is with `who`
(a function from a request to an actor, or nothing); the runtime names and sets every cookie; the
page is a plugin (`webPage`); and many orgs are the directory's routes, forwarding each request to
its org's runtime. Every URL, webhook path and cookie name stays as it was, so nobody signs in
again. Developer keys made before stop working: make them again (step 7). The steps, in order:

1. **Composition: the page is a plugin, and the runtime takes no browser options.** Drop
   `transports: [socket]` and `admit: tickets.admit`: the runtime keeps its own one-time tickets and
   takes its own socket at `/oxian`. Add `webPage` (from `copilotz/web/server`) with a `page`
   resource. What `serve` and `webServer` took as options are resources now: `code`, `title`,
   `lang`, `assets` and `base` go in `page`; `theme` in `theme`; `front: { secret }` is the `caller`
   resource's `front` (beside its `header`); `widgets` go in `widgets`. `code` may be a function
   that bundles once, on the page's first request.

   ```ts
   // rc.24
   const tickets = createTickets(); // copilotz/web/tickets
   const runtime = await createRuntime({
     store,
     plugins: [...plugins, devSignIn],
     transports: [socket], // copilotz/web/server
     admit: tickets.admit,
   });

   // now
   const runtime = await createRuntime({
     store,
     plugins: [
       ...plugins,
       devSignIn,
       webPage,
       definePlugin({
         name: "page",
         resources: {
           page: { title: "Notes", code: () => bundle(new URL("./browser.tsx", import.meta.url)) },
           theme: themeOf([]),
         },
       }),
     ],
   });
   ```

2. **Serving: a listener calls `runtime.fetch`.** On Node and Bun, `listen(runtime.fetch, options)`
   from `copilotz/web/node` replaces `serve({ runtime, tickets, code, … })`. It answers a
   `Listener`, whose `shutdown()` stops listening, and you close the runtime yourself
   (`runtime.close({ drain })`). On Deno, `Deno.serve(runtime.fetch)` replaces serving
   `webServer({ …, upgrade })` with Oxian's Deno handler, and needs no `setClientAddress`: the
   runtime reads the socket's address from what `Deno.serve` hands it. On workerd,
   `export default { fetch: runtime.fetch }`. Bun's own `Bun.serve({ fetch: runtime.fetch })` serves
   requests but not the runtime's socket, so use `listen` there.

   ```ts
   // rc.24
   const server = await serve({ runtime, tickets, code, theme, port: 8080 });
   process.once("SIGTERM", () => server.close({ drain: 8_000 }));

   // now
   const server = await listen(runtime.fetch, { port: 8080 });
   process.once("SIGTERM", async () => {
     await server.shutdown();
     await runtime.close({ drain: 8_000 });
   });
   ```

3. **Settings: flat named entries, one `caller`, and `ctx.fetch`.** Each interface plugin's resource
   is a map of what the app declares, by name, with no `lines` key. `web.caller` and `mcp.caller`
   are one `caller` resource. `caller.exempt` is the MCP server's own `exempt`, `voice.keep` each
   number's `keep`, and `mcp.atOnce` each server's `limits.atOnce`; `whatsapp.codeMinutes` and
   `whatsapp.maxFileMb` are constants now, and a declared entry's `org` is gone (each org's runtime
   declares its own). Types: `WhatsAppLine` is `DeclaredNumber`, `VoiceLine` `DeclaredVoiceNumber`,
   `McpLine` `DeclaredServer`, `WebLine` `DeclaredSite`, and `McpCaller` `CallerSettings`. Plugin
   code calls outside services through `ctx.fetch` (step 10), so the `whatsapp.graph` setting,
   Stripe's `settings.fetch`, `googleKeys(fetcher)`'s argument and openapi's `fetch` setting are
   gone.

   ```ts
   // rc.24
   resources: {
     web: {
       caller: { header: "cf-connecting-ip", front },
       lines: { site: { in: "visitors", agent: "guide" } },
     },
     whatsapp: {
       lines: { vendas: { in: "customers", phoneId, token, secret, verify, agent: "mobi" } },
     },
     mcp: { atOnce: 4, lines: { chatgpt: { in: "customers", tools } } },
   }

   // now
   resources: {
     caller: { header: "cf-connecting-ip", front },
     web: { site: { in: "visitors", agent: "guide" } },
     whatsapp: { vendas: { in: "customers", phoneId, token, secret, verify, agent: "mobi" } },
     mcp: { chatgpt: { in: "customers", tools } },
   }
   ```

4. **Routes: plain functions on a plugin.** The `routes` resource goes, with its three shapes
   (`{ path, action }`, `{ path, serve }`, `{ host, serve }`), `methods`, `HttpRequest`,
   `HttpAnswer` and `Served`. A plugin's `routes` field maps a `URLPattern` pathname to a `Route`:
   `(request, { runtime, actor, params, cookies }) => Response`. A path that took everything under
   it (`"/hooks/"`) is `"/hooks/*"`; a host route is a whole URL pattern (`"*://*-preview.*:*/*"`);
   a route checks its own method. `host.runtime` is `ctx.runtime`, `await host.whom()` is
   `ctx.actor`, `host.host` is the request's own URL (already the site the browser asked for),
   `host.upgrade()` is Oxian's `upgradeWebSocket(request)`, and `host.widgets` is the `widgets`
   resource. A route calls Actions as trusted code, as the system unless it names an actor
   (`runtime.call(name, input, { actor })`): an Action that took an `HttpRequest` behind
   `{ path, action }` takes plain data now, and one only a route calls needs no `allow`.

   ```ts
   // rc.24
   resources: {
     routes: {
       ping: {
         path: "/hooks/ping",
         methods: ["POST"],
         serve: async (request, host) =>
           Response.json(await host.runtime.call("relay.ping", { body: await request.text() })),
       },
     },
   },

   // now
   routes: {
     "/hooks/ping": async (request, { runtime }) => {
       if (request.method !== "POST") return new Response("Only POST", { status: 405 });
       return Response.json(await runtime.call("relay.ping", { body: await request.text() }));
     },
   },
   ```

5. **Sign-in: plugins' routes, `who`, and the runtime's cookies.** The `entrances` and `signIn`
   resources go. Apps on `googleSignIn` and `devSignIn` change nothing: their routes are
   `POST /signin/google` (with `GET /google` for the button's client id) and `/signin/dev`, which
   the page already used. A sign-in method of your own is a plugin built on identity whose route
   calls its Action and answers with identity's `signedIn` (from `copilotz/plugins/access`), which
   sets the session's cookie. A credential of your own (an entrance's `cookie` and `query`) is a
   plugin's `who`, and its cookie is set and cleared with `ctx.cookies`: no plugin writes
   `Set-Cookie`. Identity's `POST /signout` ends the session, disconnects its browsers and clears
   its cookie; its `GET /me` says whom the page shows.

   ```ts
   // rc.24
   resources: {
     signIn: { mine: { action: "mine.sign-in" } },
     entrances: { badge: { cookie: "badge", query: "badge.actor" } },
   },

   // now
   definePlugin({
     name: "mine-sign-in",
     requires: ["identity"],
     actions: { "mine.sign-in": signInAction }, // answers { person, session }, as before
     routes: {
       "/signin/mine": async (request, { runtime, cookies }) =>
         signedIn(cookies, await runtime.call("mine.sign-in", await request.json())),
     },
     who: (_request, { cookies, query }) => {
       const secret = cookies.get("badge");
       return secret ? query("badge.actor", { secret }) : null;
     },
   });
   ```

6. **The site chat: its own route.** `web({ arrive: { line } })` is `web({ arrive: { name } })`. The
   page posts to the site chat's route, `POST /web/<name>` (with `{ challenge }` when it has one),
   before it connects, and `/connect` takes no JSON. `contact.arrive` loses its `secret` input. The
   cookie (`visitor`) and the limits are the same.

   ```tsx
   // rc.24
   await web({ root, plugins: [siteShell, chatWeb], arrive: { line: "site", challenge: token } });

   // now
   await web({ root, plugins: [siteShell, chatWeb], arrive: { name: "site", challenge: token } });
   ```

7. **Keys: members of their space, with a scope.** Every key is the api plugin's, and every key has
   a scope: `api_key.create` takes `scope` (`call`, `query`, `view`, `read`, `write`) in place of
   `actions`, `queries` and `views`, and `apiPresets` are `{ title, description, scope }`. An Action
   that takes a space gets no default from a key: the key names `in`. Identity's unscoped keys
   (`key.create`, `key.revoke`, `credential.keys`) are gone. Keys made before stop working: make
   them again.

   ```ts
   // rc.24
   await runtime.call("api_key.create", {
     in: space,
     name: "Bot",
     actions: ["chat.send"],
     queries: ["thread.recent"],
   }, { actor });

   // now
   await runtime.call("api_key.create", {
     in: space,
     name: "Bot",
     scope: { call: ["chat.send"], query: ["thread.recent"] },
   }, { actor });
   ```

8. **REST and the client.** `/api/` is the runtime's own now (the api plugin's `serveApi` is gone),
   answered for whoever `who` says: a key, a session from the app's own page, or anonymous. Its
   paths are unchanged, with more beside them (below). A View over `/api/` asked with `?follow=1` is
   asked with `Accept: text/event-stream`, and `?id=` is `?item=` (the item, as JSON). A script
   connects with the client instead of hand-made requests, over the socket or over HTTP, and its
   collections are spelled as plugin code's.

   ```ts
   // rc.24
   const headers = { authorization: `Bearer ${key}`, "content-type": "application/json" };
   await fetch(`${app}/api/actions/booking.cancel`, {
     method: "POST",
     headers,
     body: '{"id":"42"}',
   });
   await fetch(`${app}/api/views/booking.panel?id=42&follow=1`, { headers });

   // now
   const client = await connect(app, { key }); // the socket; { key, over: "http" } for the REST API
   await client.call("booking.cancel", { id: "42" });
   const stop = client.db.collection("booking").watch({ _id: "42" }, (rows) => show(rows));
   // by hand: GET /api/views/booking.panel?item={"_id":"42"}, with Accept: text/event-stream
   ```

9. **Many orgs: the directory's routes.** `orgsHost` (`copilotz/orgs`) goes. The directory's runtime
   is the app's `fetch`, and its plugin's routes forward each request, untouched and sockets
   included, to its org's runtime. Its `directory` resource takes the orgs' runtimes as a pool
   (`orgs`: `runtimes(open)`, from `copilotz`) and a `lobby` for someone signed in nowhere (a
   runtime with the page), beside `staff` and `operations`; `hosts` is the `hosts` resource's `own`.
   Each org's runtime gets `directory.member(dir, org)`, in place of what `open` was given
   (`plugins`, `admit`, `transports`) and of `here(org)`. `listen(dir.fetch)` carries sockets too:
   no `hypervisor` picker. `org.get` is the `org.info` query, and front ends import the orgs'
   browser half (`useOrgs`, `enterOrg`…) from `copilotz/plugins/access/web`. Stripe's webhook is the
   `stripeWebhook` plugin, in the directory's runtime with the pool as the `stripe` resource's
   `orgs` (below).

   ```ts
   // rc.24
   const host = orgsHost({
     directory: await createRuntime({ store, plugins: [identity, directory, devSignIn] }),
     open: async (org, given) =>
       await createRuntime({
         store: storeOf(org),
         plugins: [...plugins, ...given.plugins],
         transports: given.transports,
         admit: given.admit,
         browsers: given.browsers,
       }),
     upgrade: () => new Response("Connect again", { status: 503 }),
     code,
     theme,
   });
   await listen({ fetch: host.serve, hypervisor: (r) => host.openRuntime(r)?.hypervisor, port });

   // now
   const orgs = runtimes(async (id) => {
     const org = await dir.query<OrgInfo | null>("org.info", { org: id });
     if (!org) return undefined;
     return await createRuntime({
       store: await storeOf(org),
       plugins: [...plugins, ...page, directory.member(dir, org)], // page: webPage and its resource
       browsers: { pool: visitors }, // const visitors = contactsPool()
     });
   });
   const lobby = await createRuntime({ store: memoryStore(), plugins: page });
   const dir: Runtime = await createRuntime({
     store,
     plugins: [
       identity,
       directory,
       devSignIn,
       definePlugin({
         name: "directory-settings",
         resources: { directory: { orgs, lobby } },
       }),
     ],
   });
   await listen(dir.fetch, { port });
   ```

10. **Tests: `testWho`, `ticketFor`, `runtime.fetch` and `createRuntime({ fetch })`.** A test that
    made browsers with `createRuntime({ admit })` adds `testWho` (from `copilotz/testing`: a `who`
    that believes the `x-test-actor` header, for tests alone) and takes each ticket from the
    runtime's `/connect` with `ticketFor(runtime, actor)`. HTTP needs no listener:
    `await runtime.fetch(new Request(url, init))`. A fake outside service (Meta's Graph API, Stripe,
    Google's keys) is the `fetch` the runtime gives plugin code, as `clock` is replaced.

    ```ts
    // rc.24
    const tickets = new Map<string, Actor>();
    const runtime = await createRuntime({
      store,
      plugins: [
        ...plugins,
        definePlugin({ name: "t", resources: { whatsapp: { graph: fake.url } } }),
      ],
      transports: [transport],
      admit: (secret) => tickets.get(secret),
    });
    const ticket = () => {
      const secret = crypto.randomUUID();
      tickets.set(secret, ana);
      return Promise.resolve(secret);
    };

    // now
    const runtime = await createRuntime({
      store,
      plugins: [...plugins, testWho],
      transports: [transport],
      fetch: fakeMeta,
    });
    const ticket = () => ticketFor(runtime, ana);
    const hook = await runtime.fetch(new Request("http://localhost/hooks/whatsapp/vendas", init));
    ```

**What changes, and what goes:**

- **`runtime.fetch(request, info?)`** answers every request: a route with a host first (a host it
  takes is that route's alone); the socket (`/oxian`, and `<base>/oxian`); then requests from other
  sites are refused; `POST /connect`; the REST API (`/api/`); plugins' routes; `GET /health` when no
  route takes it (`ok`); else a 404. What a listener passes beside the request (Deno's `info`, Bun's
  server) says the socket's address. Another runtime's route may forward a request to it
  (`other.fetch(request)`), sockets included: a socket `Deno.serve` gave stays Deno's to accept. The
  runtime accepts its own socket: Deno's upgrade under `Deno.serve`, a `WebSocketPair` on workerd
  (not tested yet), else Oxian's route upgrade, whose decision `listen` takes directly (Oxian
  0.23.4's asynchronous `prepare`).
- **The site** is decided once, before anything else: the address the browser asked for, on the host
  the app's front says when the request carries the front's secret (`x-copilotz-front`, the `caller`
  resource's `front`; then `x-forwarded-host`), and under the app's base (`resources.page.base`: a
  route sees `/o/acme/x` as `/x`). Routes are matched, and cookies named and secured, by it. Without
  the secret, forwarded headers are ignored.
- **Requests from other sites are refused** (403), in one rule in place of the web host's
  `fromPage`: a request that may change something (anything but GET, HEAD and OPTIONS), whose
  `Sec-Fetch-Site` isn't `same-origin` (or `none`) or whose `Origin` isn't the site's own, unless it
  carries `Authorization`. It holds for every route, not only `/connect`; a sibling host under the
  same domain is another site; webhooks send no `Origin`, and pass. So an MCP server's `origins`
  lets a browser's call through only with `Authorization`.
- **`resources.hosts`** (`{ own: ["app.example.com", "*.run.app"] }`): the app's own hosts. With
  them named, a request to any other host is answered only by routes that take its host (a 404 when
  none does), never by the runtime's paths, its socket or `/connect`; and the app's own hosts are
  never a host route's. A host route for every host (`*`) takes only hosts that aren't the app's
  own: with none named, none.
- **`who`** (`Plugin.who`, the `Who` and `WhoContext` types): asked in plugin order, once per
  request and when `/connect` issues a ticket; the first answer wins, and none is anonymous
  (`{ kind: "anonymous", id: "" }`). A `who` can't answer the system. What it queries is kept five
  seconds per query and params, and dropped when the actor is disconnected. `WhoContext` has
  `resources`, `query` and `call` (as the system: the api plugin notes a key's last use) and
  `cookies.get`. A request with both a session cookie and a key is whoever the first plugin in order
  says (usually the cookie). A store's failure while asking is a 500, never anonymous.
- **Routes** (`Plugin.routes`, the `Route` and `RouteContext` types): matched more specific first,
  segment by segment (a literal before a parameter before a wildcard, deeper before shallower), `/*`
  last, and among patterns alike in plugin order; a later plugin's route replaces an earlier one of
  the same pattern, and `null` removes it. A route that isn't a pattern, or takes `/connect`,
  `/oxian`, `/api` or anything under `/api/`, stops the runtime from starting. What a route throws
  answers by its code: `invalid` 400, `unauthorized` 401, `forbidden` 403, `not_found` 404,
  `too_many` 429 (with `retry-after`), anything else 500 (logged), its words only when they're
  public.
- **Cookies** (`ctx.cookies`, the `Cookies` type): `get(name)`,
  `set(name, secret, { days, sameSite })` and `clear(name, { sameSite })`, by the plain name; the
  runtime puts them on the route's response. Every cookie is httpOnly, `Path=/`, with no `Domain`;
  `Secure` and named `__Host-<name>` anywhere but plain http to this machine or one on its network;
  `SameSite=Lax` (30 days) unless said. A value is 1 to 512 cookie-safe characters (letters, digits
  and `._~+/=-`): a short one is fine where it's no secret; a cookie holding anything else reads as
  none. A response that sets or clears one is `no-store`. A name is the first plugin's to set;
  another may only when one builds on the other (`requires`), or both on the same one (Google's and
  dev sign-in's, and the directory's sign-out, all set identity's session); anything else is a
  plugin's mistake, and a 500. The `cookies` resource (`{ names, suffix }`, the `CookieSettings`
  type) renames them: `names` maps a name to the one it goes by, and `suffix` follows every other.
- **Cookies the web host kept, and no longer does:** a leftover plain `session` cookie beside
  `__Host-session` is no longer cleared (it's ignored); a cookie that proves no one (forged, ended)
  is no longer cleared, and reads as nobody; `POST /signout` clears identity's `session` only (a
  site visitor's cookie stays).
- **Tickets are the runtime's** (`runtime/tickets.ts`): one works once, for a minute; an actor has
  30 a minute (`browsers.tickets`), past which `/connect` is a 429 with `retry-after`. Disconnecting
  an actor ends its tickets not yet used; a person's key has its own, apart from its person's.
  `createRuntime`'s `admit` is gone, and the runtime always has a key for remote executors (a new
  one each start, unless given).
- **`POST /connect`** (POST only: else 405) answers `{ ticket, actor: { kind, id } }` (no `name`:
  the page asks `GET /me`), 401 for anonymous, and reads no body: arriving at a site chat is
  `POST /web/<name>`.
- **Checked at start:** routes' patterns, `page.base` (a path with no trailing slash), the `cookies`
  and `hosts` resources, and the `links` secret (too short to sign with stops the start, rather than
  failing each link).
- **New in `copilotz`:** `runtimes` and `Runtimes`; `connect` and the client's types
  (`ClientCollection`, `RemoteOptions`, `Watcher`…); `inScope` and `Scope`; `clientAddress`,
  `setClientAddress` and `loopbackAddress` (were in `copilotz/web/server`); `bodyOf` and `jsonOf`;
  `cookieSafe` and `CookieSettings`; `hostMatches`, `HostsSettings`, `ownHost`, `vouched`,
  `loopback` and `nearby`; `callerOf` and `exemptProblem`; and the `Route`, `RouteContext`, `Who`,
  `WhoContext` and `Cookies` types.
- **`runtimes(open, { idleMs })`:** runtimes by id, each opened on its first `get`, the same one
  after (a failed opening is tried again), closed once idle (no browsers, nothing pending, 30
  minutes unless said) and opened again on its next use; `peek(id)` and `entries()` never open one;
  `close(id)` closes one now, and a `get` meanwhile opens another only once it has closed, so one id
  never has two writers; `close()` closes them all.
- **`listen(fetch, { hostname, port, signal })`** (was `listen({ fetch, hypervisor, … })`) serves
  any fetch handler on Node, Bun and Deno through Oxian's Node adapter, sockets included, and
  answers a `Listener` (`url`, `finished`, `shutdown()`). `serve`, `ServeOptions` and `Server` are
  gone.
- **The page plugin** (`webPage`, `copilotz/web/server`): `/app/*` (the code; the entry `no-cache`,
  chunks kept a year), `/assets/*`, `/manifest.webmanifest`, `/sw.js`, and `/*` for GET navigations
  only (`Sec-Fetch-Mode: navigate`, or an `Accept` with HTML, `*/*` or none): a script's `fetch`
  there is a 404, not the page. Its `/*` takes `GET /health` too, so the runtime's `ok` answers only
  an app without a page (with a page, `/health` was the page before as well). It refuses to start
  without `page.code`. The page tells its code the base (`appBase()`), and its `/connect` and socket
  follow it.
- **The page in the browser:** `web()` posts to `/web/<name>` first when it arrives as a visitor
  (`arrive: { name, challenge? }`), asks identity's `GET /me` for the person's name while it takes
  its ticket, and finds the ways to sign in by asking `GET /google` and `GET /signin/dev`.
- **Sign-in and sign-out are plugins' routes:** identity's `POST /signout` (ends the session,
  disconnects whoever it was, clears the cookie) and `GET /me` (401 for anyone but a person), and
  its contract's `signedIn` (sets the session's cookie, `SameSite=Lax` so an OAuth redirect back
  carries it, and answers `{ person }`); Google's `POST /signin/google` (`{ idToken }`) and
  `GET /google` (the first client id, cached five minutes); dev sign-in's `/signin/dev` (GET says
  it's there, POST `{ name }` signs in), from this machine only, as before. Nothing refuses to start
  with a recorded sign-in Action any more (the web host did): keep yours `record: false`, since its
  answer is the session's secret. `credential.revoke` (taking someone out of an org) disconnects
  their browsers and drops what `who` kept for them, so their next request is nobody at once.
- **Webhooks and other plugins' HTTP are routes; their URLs are unchanged:**
  - WhatsApp: `/hooks/whatsapp/*` does Meta's handshake and checks the signature, then calls
    `whatsapp.receive` with `{ number, payload }`; `whatsapp.number` finds a number by its path.
    Both are the system's (no `allow`); `whatsapp.hook` is gone. `hookRoute` is exported, for a
    number's own path.
  - Voice: `/hooks/voice/<name>` and `/hooks/voice/<name>/over` check Twilio's signature and call
    `voice.ring` and `voice.hangup` (`voice.hook` is gone); `/hooks/voice/<name>/relay` takes the
    call's socket with Oxian's `upgradeWebSocket`.
  - MCP: `/mcp/*`, finding the app's widgets in the `widgets` resource (was
    `webServer({ widgets })`).
  - Maintenance: `/maintenance/*`; an org's runtime (`resources.org`) still never serves it.
  - Chat: `GET /files/<id>` is chat's route (was the web host's), read as whoever the request is, or
    by a link signed for the file.
  - Connected accounts: `GET /accounts/callback/<provider>` calls `account.callback` with
    `{ provider, code, state, error? }` as the session's person, and sends them back to Connected
    accounts.
  - Computers: previews are one route for every host shaped like a preview's
    (`*://*-preview.*:*/*`), answering only for the app's `previews.domain`, with the grant at
    `/__copilotz/previews/grant`; a release's downloads (`computerDownloads({ dir })`) are
    `/computer/download/*`.
  - Stripe: `stripeWebhook` is a plugin (was a function the app routed to by hand),
    `POST /__stripe/<seller>`: it checks the signature on the raw text, reads the event as facts
    (`stripe.fact`, asking Stripe for a dispute's charge through `ctx.fetch`), and hands them to the
    org's runtime as `billing.apply` under the event's id. Which runtime is the org's: the `stripe`
    resource's `orgs` (the directory's pool), or without them this runtime, when the event is for
    its org. The plan an org goes back to is the `billing` resource's `start` ("free" unless said),
    not a `start` option. What can be tried again answers 500; what never can, 200.
  - The cloud pool: its VMs' socket (`/__pool/oxian`) is `cloudPool`'s route, answered by its
    runtime's own socket.
- **The site chat:** `POST /web/<name>` limits newcomers by address, runs the site's challenge,
  calls `contact.arrive` and sets the visitor cookie (`SameSite=Strict`); the site chat's `who`
  reads it. `contact_visitor.actor` now answers a visitor that hasn't spoken yet too.
- **`ctx.fetch`** (`Context.fetch`, `ReadContext.fetch`): what plugin code calls outside services
  with, in Actions, Processors and queries, remote executors included; the platform's `fetch` unless
  `createRuntime({ fetch })` gives another. Adapters stay for real ports (model providers).
- **The REST API is the runtime's own** (`/api/`, answered by `runtime.fetch` for whoever `who`
  says): collections (`GET /api/collections/<name>?filter=…`, `…/<id>`; `POST`, `PATCH`, `PUT`,
  `DELETE`), Actions by the caller's own call id (`Idempotency-Key`), queries (`GET ?params=` or
  `POST`), Views, emits (`POST /api/events/<type>`), the events stream, and the reference
  (`GET /api/`); any GET with `Accept: text/event-stream` is a watch. A credential that proves
  nobody is a 401, and so is a refusal to anonymous. Any origin may call it with a key; with a
  session's cookie, only the app's own page. Streams end at once when their actor is disconnected,
  and at each ping (every 20 s, on the runtime's clock) when `who` says someone else. The api
  plugin's `serveApi`, `Served`, its own HTTP, events and reference, and its `api_key.see` and
  `api_key.get` queries are gone; the reference says `actor` (no `key` record).
- **Direct writes from outside** (REST, and the socket's new `core.write`): only where a rule speaks
  for the collection's writes (`Guard`'s operation gains `direct`), never `sys.*`, never a private
  field (nor a filter, sort or update that names one, over the socket too; a replacement keeps
  them), within the caller's reach, schema-checked, and recorded as the caller's events.
  **Breaking:** plugins' records change through their Actions: their rules refuse direct writes for
  spaces, memberships, invitations and requests; identity's people and sessions; keys; contacts;
  chat's messages, `live`, threads, files and what was shown (`shown`); memories; skills and their
  files; routines and their runs; the computers plugin's records; apps; cloud computers; agents;
  accounts; WhatsApp's phones and numbers; and voice blocks. Still writable directly, each under its
  rule: apps' own collections (an app guards its own the same way when its rules assume its
  Actions). Following events or watching a read holds a request open: an anonymous caller gets 401.
  The events stream follows the rules: a change is sent when the reader's rule matches the event's
  document.
- **Identity: only a session proves someone.** `credential.actor` asks for `kind: "session"`: a key
  identity made before (`kind: "key"`, unscoped) proves nobody.
- **The client** (`connect`, from `copilotz` and `copilotz/web`): `client.db.collection(name)`
  (`find` with `.toArray()`, `findOne`, `countDocuments`, `insertOne`, `updateOne`, `replaceOne`,
  `deleteOne`, `query`, `watch(filter, options?, onChange)`), `client.call(action, input, { id })`,
  and `connect(url, { key, over: "socket" | "http", plugins?, fetch? })` for scripts, beside the
  page's `connect({ transport, ticket, plugins })`. The socket gains a call's own id.
- **Developer keys** are members of their space, with a scope. A key's actor is
  `{ kind: "person", id, key, scope }` (`within` is gone): `people` still lets it in and `inPerson`
  keeps it out. It's a member of its space (`key:<id>`), an editor when its scope calls or writes,
  else a viewer, never more than its person may be there, and reaches what both its membership and
  its person reach, with no org role (an admin's key reaches only its space). Its `scope` (exact
  names, no wildcards) is checked by the runtime (`inScope`) only where a call from outside comes
  in: calls, queries, Views rendered for it, direct reads and writes; a scoped actor emits nothing.
  Never inside a job: an Action it may call writes as usual. `api_key` records keep `scope` and
  `role`; their id is the start of the secret's hash (`hash` is private); they live in their space
  (`shared`), where its members see them in the Members tab and its managers revoke them.
  `api_key.actor` answers the actor; `api_key.revoke` (its person, or a manager) ends the key, its
  membership and its connections, and so does its person leaving the space or the org;
  `ctx.disconnect` of a key ends only its own. Spaces add `spaceMembers` (a section of the Members
  tab). A key's default space is gone: the runtime knows no spaces, and REST and the socket must
  behave the same.
- **Identity makes no keys:** `key.create`, `key.revoke` and `credential.keys` are gone, and a
  credential is a session. People and sessions change only through identity's Actions.
- **Many orgs, by forwarding** (see design/tenancy.md): the directory's routes forward `/o/<org>/…`
  to that org (404 for none, 403 when suspended), `/*` to the org the browser is in (a page asked
  for without a session there goes in first, to the org they were in, else their last, else their
  own, made now, then 302s back), and a host an org claimed to that org's host routes; anything else
  for someone signed in nowhere is the lobby's (without one, a 401). Entering an org (`POST /orgs`,
  `/orgs/enter`, `/orgs/invites/answer`, and a page's way in) is `org.enter`, then a signed handoff,
  a minute long and never out of the process, to the org's own `POST /enter`, which keeps who they
  are, joins them the first time, starts its session and sets its cookie (`s_<org>`). The
  directory's own: `GET /orgs`, `POST /signout` out of every org it holds a session for (each ended
  where its org is open; signing out never opens one), staff's `/console/orgs…` and
  `/console/codes…`, and the front's `/__copilotz/hosts/resolve` on any host. `directory.member`
  gives each org's runtime `resources.org` (id, name, kind, address), `page.base`, its cookies'
  names (`{ names: { session: "s_<org>" }, suffix: "_<org>" }`), the app's own hosts, the
  directory's hooks (invitations, leaving, renaming, claiming and releasing hosts, gift codes) and
  its `/enter`. The directory's session is still `__Host-dir` (the directory plugin's `cookies`
  resource), and which org a browser is in, `__Host-org`. `org.info` (a query, in place of the
  `org.get` Action) is kept 10 seconds, hosts' claims a minute, each forgotten at once when the
  directory changes it. The orgs host's tests are ported (`plugins/access/tests/orgs*.test.ts`).
- **Removed entry points and exports:** `copilotz/web/tickets` (`createTickets`) and `copilotz/orgs`
  (`orgsHost`). From `copilotz/web/server`: `webServer`, `WebServerOptions`, `socket`, `Entrance`,
  `SignIn`, `Arrived`, `Door`, `Whom`, `whomOf`, `cookieOf`, `hostCookie`, `setCookie`, `siteOf`,
  `ANONYMOUS` (write `{ kind: "anonymous", id: "" }`), `Front`, `hostOf`, `HttpRequest`,
  `HttpAnswer`, `httpRequest`, `Route` (now the runtime's, a function), `RouteSocket` and `Served`;
  `clientAddress`, `setClientAddress` and `hostMatches` moved to `copilotz`. From `copilotz/web`:
  the orgs' browser half (now `copilotz/plugins/access/web`). From `copilotz/web/node`: `serve`,
  `ServeOptions` and `Server`. From `copilotz/plugins/interfaces`: `serveApi`, `WebLine` and the
  other `*Line` types. The `entrances`, `signIn` and `routes` resources; `createRuntime`'s `admit`;
  the actor's `within`; `whatsapp.hook` and `voice.hook`.

- **Oxian 0.23.5:** the Node adapter keeps an error listener on each request and response for their
  whole life, so a client leaving mid-response (a server-sent stream it stops) never reaches the
  process as an unhandled error (it did under Bun).

## 1.0.0-rc.24 — 2026-11-06

**Upgrading from rc.23** (two breaking renames; no aliases, no data moves):

1. **Views are found by name alone; the medium is gone.** Flatten `views`:
   `{ "booking.panel": { web: BookingPanel } }` becomes `{ "booking.panel": BookingPanel }` (`Views`
   is `Record<string, View>`). `render(medium, name, item, options)` and
   `observe(medium, name, item, options)` lose their first argument:
   `ctx.render("llm", "thread", t)` is `ctx.render("llm.thread", t)`,
   `client.observe("web", "booking.panel", item)` is `client.observe("booking.panel", item)`.
   `ViewContext` loses `medium`, and its `kind` is now `name`. `ctx.show(name, item)` shows exactly
   the View it names: there is no inheritance by place. The `"*"` fallback is gone; the hosts ask
   for their own default (`web.default`, `terminal.default`) when a name has no View.
   `runtime.describe().views` is the list of names. `GET /api/views/<name>` takes the name
   (`llm.thread`) and no longer reads `?medium=`; API keys that list a View by `thread` or `message`
   list `llm.thread` or `llm.message`. An MCP widget's `_meta` names the View without a medium.
   Where the same thing is shown in several places the name takes the place as a prefix; seven kinds
   were renamed:
   | Was                       | Is                                                                                          |
   | ------------------------- | ------------------------------------------------------------------------------------------- |
   | `message`                 | `llm.message`, `web.message`, `terminal.message`, `whatsapp.message`, `voice.message`       |
   | `thread`                  | `llm.thread`, `web.thread`, `terminal.thread`                                               |
   | `memory`                  | `llm.memory`, `terminal.memory`                                                             |
   | `live`, `shell`, `spaces` | `web.live`, `web.shell`, `web.spaces`; `terminal.live`, `terminal.shell`, `terminal.spaces` |
   | `*`                       | `web.default`, `terminal.default`                                                           |

   Every other name stays (`tool:<name>`, `context:<name>`, `addition:<name>`, `mcp:offered`, and
   the rest). The last plugin to register a name still wins, so an app replaces WhatsApp's message
   with its own `whatsapp.message`. A page's address still names its View as before
   (`/thread/<id>`): the web shell looks for that name, then `web.<name>`, then `web.default` (hint
   `of` names the address's kind); the terminal's `open` does the same with `terminal.`.
2. **The anonymous actor is `anonymous`, not `visitor`:** a request nobody is signed in to is
   `{ kind: "anonymous", id: "" }` (`VISITOR` is `ANONYMOUS` in `copilotz/web/server`). Rules that
   named `visitor` name `anonymous` (identity's `callback` allows `person` or `anonymous`). The
   `visitor` entrance and its cookie keep their names. `runtime/actor.ts` now lists all six kinds
   (person, agent, contact, system, maintenance, anonymous); `routine` is an origin and `space` a
   kind of member, not actors.

- **Oxian 0.23.4:** its adapters await an asynchronous `prepare`, so a front serving several
  runtimes behind one listener can open the right one before deciding a socket upgrade.

## 1.0.0-rc.23 — 2026-11-05

**Upgrading from rc.22** (three renames and one host change; nothing else needs doing):

1. **`renderer` is `medium`:** rename `ctx.renderer` to `ctx.medium` in Views and in hand-made test
   contexts (`renderer: "web"` to `medium: "web"`). No alias.
2. **Web lines moved to the web interface:** add `webLines` beside `...access`
   (`plugins: [models, chat, ...access, webLines]`) and import `WebLine`, `WebLimits`, `WebSettings`
   and `WEB_LIMITS` from `copilotz/plugins/interfaces`. The `contactSend` hook's key is `web` (was
   `contacts`). No data moves.
3. **One web host:** `serveRoutes`, `routeHost` and `RouteListener` are gone, and so are `serve`'s
   `google` and `dev` options: declare sign-in with `googleSignIn` and `devSignIn` plugins instead.
   `serve` answers a `Server` (`close({ drain })`); `/connect` answers `{ ticket, actor, name? }`
   (`person` is gone).

- **Breaking: web lines are the web interface's, not contacts'.** `resources.web.lines`, arrival,
  the `visitor` entrance, the budget, the challenge, prune and the limits moved from
  `plugins/access/contacts` into `plugins/interfaces/web`, as one plugin, `webLines` (exported from
  `copilotz/plugins/interfaces`), as WhatsApp's, the phone's and MCP's lines are in theirs. The
  resource shape is the same (`web: { caller?, lines: { … } }`), and so are the Actions
  (`contact.arrive`, `contact.sending`, `contact.prune`, `contact.spent`, `contact.budget`) and
  collections (`contact_visitor`, `contact_rate`): nothing is renamed, so no data moves. Migrate by
  adding `webLines` beside `...access` (`plugins: [models, chat, ...access, webLines]`) and
  importing `WebLine`, `WebLimits`, `WebSettings` and `WEB_LIMITS` from
  `copilotz/plugins/interfaces` instead of `…/access`. Contacts keeps the contact, `contact.start`,
  `contact.chat` and `contact.forget`; erasing a visitor's contact now ends its cookie and its
  connections in a processor of `contact.deleted` (`web.forget`), a moment after the erasure, not in
  the same transaction. The `contactSend` hook's key is `web` (was `contacts`).
- **Breaking: `renderer` is `medium`.** The docs said "medium" and the API said `renderer`; now one
  word. A View's context field `ctx.renderer` is `ctx.medium`, and the wire/owner `render` job's
  `renderer` field is `medium`. Migrate by renaming `ctx.renderer` to `ctx.medium` (and a test's
  hand-made context `renderer: "web"` to `medium: "web"`); `render(medium, kind, item)` already took
  the medium by position. The medium names are unchanged (`llm`, `web`, `terminal`, `whatsapp`,
  `voice`). No alias.
- **One web host, its parts from the app's plugins.** `serve` (and `webServer` beneath it) is the
  host for every app: routes from `routes` resources, as before; the page and its code from `code`
  (none: no page, the routes and `/health`); who a browser is from a new `entrances` resource; how
  people sign in from a new `signIn` resource; browsers connecting with `tickets` (none: no browser
  connects). `serveRoutes`, `routeHost` and `RouteListener` are gone, and so are the host's `google`
  and `dev` options; `serve` answers a `Server`, whose `close({ drain })` stops listening and then
  closes the runtime.
  - **Entrances:** each is a cookie and the query that says who its secret is (`{ secret }` in, an
    actor out), asked in `order`; one may let a newcomer in on `POST /connect` (`arrive`, given the
    socket's address and the secret its cookie holds when that's no one yet), and end what it is on
    sign-out (`end`). The host keeps every cookie (httpOnly; `Secure` but over plain http to this
    machine or a LAN host, by the host the request is for as the app's front says it; `sameSite` lax
    or strict; `hostOnly`: `__Host-<name>` wherever it's Secure), clears one that's no one (forged,
    ended), and never takes a store's failure for no one. Identity declares the session (`session`,
    host-only, read by `credential.actor`, ended by `session.end`, which now takes `{ secret }` and
    is unrecorded: its secret was in the log). `/connect` answers `{ ticket, actor, name? }`
    (`person` is gone); `web()` connects as whoever it is (`start(client, actor)`), and
    `web({ arrive })` is what the page asks coming in, at the app's `base` (an org's, with many).
  - **Sign-in:** `POST /signin/<name>` for each way a plugin declares: an unrecorded Action (the
    host refuses to start with a recorded one), called as the system with the request's JSON,
    answering `{ person, session }`; `local` ones from this machine only: the socket's address (as
    the listener saw it, `clientAddress`) and the host must both be loopback, a request whose
    address nobody set is refused, and so is one carrying any header a proxy adds (`forwarded`,
    `via`, `x-forwarded-*`, `x-real-ip`, `cf-connecting-ip`…: a proxy on this machine that rewrites
    `Host` made every request this machine's). `devSignIn` refuses to start in an app whose `links`
    origin is public (a proxy that adds no header, as nginx's `proxy_pass` as it comes, can't be
    told from this machine). `googleSignIn` declares `google` (the page shows its button for the
    first client id); the new `devSignIn` plugin declares `dev` (by name or email, this machine
    only). The orgs host signs in with whatever its directory declares (`signIn: { at: directory }`
    for its orgs' pages). `describe()` marks unrecorded Actions (`record: false`).
  - **Visitors** (the contacts plugin's web lines, `resources.web.lines.<name>`: `in`, `agent`,
    `title`, `days`, `limits`, `files`, `transcribe`, `org`; `web.caller`, as MCP's; and the app's
    `links` secret, which visitors' cookies are signed with): a page asking to come in by a line
    (`{ line }`) that isn't anyone becomes a visitor, its browser keeping a signed secret in a
    `SameSite=Strict` cookie (`__Host-visitor` wherever it's Secure) that's the same visitor for
    `days` (30). Coming in makes and keeps nothing, in memory either: the visitor the server issues
    carries its line (`web`) and its networks' tags (`from`: HMACs, never the address), which its
    messages are counted by. Its first message (`chat.send`, naming no chat) makes its contact
    (`via: "web"`), its own chat in the line's space and its record (`contact_visitor`), through
    chat's new `contactSend` hook (`contact.sending`). Limits, each a plain 429 for that caller
    alone, by address held for each network it's in (`networksOf`: an IPv4 address and its /24, an
    IPv6 /64, its /56 and its /48, each as many callers' worth as it counts, `SCALE`: 8, 4 and 8):
    new visitors an hour from one address (`ipVisitorsPerHour`, 20), and as many first messages,
    counted by the address the app's front says, else the socket's (with neither, nobody's let in,
    said loudly; all from one private address, said once); a visitor's messages a minute and a day
    (`perMinute` 10, `perDay` 200), its address's (`ipPerMinute` 30, `ipPerDay` 1,000), the line's a
    minute (`linePerMinute` 300, of which newcomers, who hadn't spoken before the minute, send
    `newcomersPerMinute` 200: the rest is kept for conversations going on), and new visitors who
    speak an hour (`visitorsPerHour`, 600), each place taken in one conditional write, so messages
    at once can't pass a limit. A line's `budget`: what its visitors' turns may be charged a day
    (UTC), as the usage ledger prices them (`usage.quote`, through `modelUse`); past it, its
    visitors' messages wait for tomorrow. A line's `challenge`: an Action of the app's a newcomer
    passes first (a CAPTCHA's check, given what the page sent,
    `web({ arrive: { line, challenge }
    })`). Files only on a line that takes them
    (`files: { count, bytes }`, 1 of 5 MB unless said), each with a media type; audio transcribed
    only with `transcribe: true`. `contact.forget` ends a visitor's cookie and its browsers'
    connections at once (its record stays, ended, until its cookie's time is past), and so does
    removing its line. Every ten minutes (`contact.prune`) what's past goes: counters, records past
    their time, a contact made for a first message that never went in. A visitor fetches its own
    chat's files (`file.content` is open to contacts, under the rules), and finds its chats by its
    own memberships (`member` by its key, `contact:<id>`). Checked at start (a challenge that's no
    Action, a budget without the usage plugin).
  - **What a contact reads:** never an agent's private steps (each tool's input and output), a tool
    call being written, a step's words before it's known to be an answer, why a model's call broke
    (the provider's words), nor a tool's files. The access rules' `shared` resource takes `contact`,
    a filter a contact acting itself (never the agent working for it) reads and writes through:
    chat's messages without `private` or `toolCalls`; `live` without a tool call or a `retry`, and
    with words only of a turn that offers no tools (`open: true`, every step an answer; of one that
    does, a contact sees only that the agent is at work); files without a tool's (`private`, as
    OpenAPI's are now). A turn stopped mid-step keeps its words only when they were surely an
    answer. A contact's own reads from its browser name what of its own they read (its chat:
    `thread`, or `_id`, 32 at most, its read 2 KB of JSON at most: `CONTACT_READ`; of spaces and
    memberships, only its memberships by its key), else they're refused and never watched; it reads
    no `aggregate` or `nearest` directly. The voice relay reads its call as the line's agent working
    for the caller (only what both may read), and says what a web visitor reads: answers, never a
    step's words before its tools, and words as they're written only of a turn that offers no tools
    but those called beside an answer (a tool's new `aside: true`, as the voice plugin's `end_call`
    is): one with other tools says its answer once it's whole. A contact's message says 4,096
    characters at most (`CONTACT_TEXT`), never what sent it (`via`), and never titles its chat or
    lets an agent rename it (`title`, `renamable`); a file's media type is one (`MEDIA_TYPE`, 127
    characters at most, `MEDIA_TYPE_LENGTH`), which the agent is told. WhatsApp, voice and MCP
    contacts never held a browser connection: they read only through the app's own code.
  - **Security:** `/connect`, sign-in and sign-out (and the orgs host's own POSTs) answer only the
    app's own page: an `Origin` that isn't this host (as the front says it), over https off this
    machine and its LAN, or a cross-site `Sec-Fetch-Site`, is a 403, so another site can't make its
    visitors arrive here or sign anyone in. Bodies there are JSON objects of 16 KiB at most; route
    bodies are refused (413) as soon as `content-length` is over 10 MB, and read no further than
    that while streaming. What either host answers in JSON is `cache-control: no-store`, and what
    goes wrong says only its public words, with its code's status (500s are logged). So does a
    route's Action that refuses (`forbidden`, `invalid`, `not_found`, `unauthorized`: its status,
    and its words only when public). The caller's address parser (`callerFrom`, `callerProblem`,
    `CallerSettings`, and `countedOf` for a socket's) moved from MCP into the runtime, so MCP and
    web lines read callers one way. `mcp.call` refuses a contact without an MCP line (a web
    visitor), naming a line or not.
  - **Limits on browsers:** 30 tickets per actor a minute (`createTickets({ perMinute })`; past them
    `/connect` is a 429 with `retry-after`, and `issue` throws `too_many`), 16 browsers (worker ids)
    per actor, each on two connections at most (one coming while the last goes), 512 watched reads
    per connection (past them, `too_many`; those watched keep going), 16 resume credentials per
    actor (the oldest dropped), each working once, for the browser it was given to. A connection
    counts from the moment it's let in (Welcome) until it goes, ready or not, and one that doesn't
    say it's ready within 10 seconds is closed (the owner's Hypervisor `readyTimeoutMs`, for every
    worker: none starts anything before Ready). A contact far less: 2 browsers, 32 watched reads on
    each connection; and contacts together 16 connections from a network (as many times as it
    counts: by the tags of `actor.from`, `scaleOf`), 300 on a web line, 400 in all: well under what
    a listener holds (`LISTENER`, Oxian's Node adapter's 1,000), so people find room. Runtimes on
    one listener count their contacts together with one `contactsPool()`: the orgs host gives each
    org one (`open`'s `given.browsers`, for `createRuntime({ browsers })`). The limits are settings:
    `createRuntime({ browsers })` (`BrowserLimits`: `sockets`, `watches`, `resumes`, `contact`,
    `network`, `line`, `contacts`, `pool`), checked at start; people never count against contacts'.
    A contact's browser is told a failure's words only when they're for anyone (`public`), as MCP's
    callers are: never a provider's (a transcription's raw error said a key's prefix). Tickets and
    resumes expire on a timer (`runtime/expiring.ts`), never by looking through them all on each one
    issued.
  - **Cookie names, and a one-time sign-out:** every entrance's cookie is the host's alone unless it
    says `hostOnly: false`: identity's session is `__Host-session` wherever it's Secure, and the
    orgs host's own cookies (`dir`, `org`, `s_<org>`) and every org's entrances' are `__Host-` too,
    so no other host under the domain (a preview's page) can set one to make a browser someone it
    chose. The names change: every browser signed in before is signed out once, on upgrade, and what
    it held under the old plain name is ended where it lives and cleared (on `/connect` and on
    sign-out), so a version rolled back that reads the plain names finds no one there. Stripping
    `Domain` from a preview's Set-Cookie (as previews do) doesn't stop that by itself: a preview's
    page script can still set `document.cookie` with `Domain=<parent>`; the `__Host-` names are what
    stop it.
  - **Signing out, and erasing a contact, end their browsers** (`runtime.disconnect(actor)`, and
    `ctx.disconnect` from an Action): their resume credentials go and each connection closes. A
    browser comes back only with a new ticket: the client now asks for one when its way back is
    refused (it used to stop, until its page reloaded), which only a cookie that's still someone
    gets; another device of the same person comes straight back. A connection let in before (not yet
    ready) is never ready, and tickets handed out to them not yet used are no one's (`Tickets.end`,
    which sign-out calls). An org's own (`bound:`) executor can't end anyone's browsers; plugins are
    trusted code, as with `cancel`. With the orgs host, sign-out ends every open org's session the
    browser holds.
  - **Migration:** `serveRoutes({ runtime, … })` is `serve({ runtime, … })` with no `code`.
    `google: { clientId }` and `dev: true` are the plugins' resources now: add `googleSignIn` (with
    the `google` resource) and `devSignIn` to the runtime's plugins (the directory's, with orgs). A
    listener of the app's own (`Deno.serve`) says where each request came from
    (`setClientAddress(request, info.remoteAddr.hostname)`, from `copilotz/web/server`), and so do
    tests that sign in with dev sign-in through a hand-made `Request`
    (`setClientAddress(request, "127.0.0.1")`); `serve` and `listen` do it themselves. Web lines
    need the `links` resource. `whomOf(runtime, { cookie?, front? })` (was
    `whomOf(runtime,
    cookie?)`), and `setCookie` takes the request's site
    (`siteOf(request, front)`). An entrance whose cookie something else under the domain reads says
    `hostOnly: false`. A visitor's page finds its chat through its memberships (`member`
    `{ member: "contact:<id>" }`), not by reading every `thread`. An app that ran this branch
    before: visitors' cookies (their secret's format and key changed) and links signed before
    upgrading don't open; visitors are newcomers once.
- **The runtime, for the web host's limits** (from the second security review of the one host):
  - **The in-memory store reaches a document by its id at once.** A filter that keeps to ids (`_id`
    a string, `$eq` one, `$in` strings, also in a top-level `$and`) looks them up, rather than
    copying and scanning the whole collection on every read and write; other reads scan without a
    copy, and stop at a `limit` without a `sort`. The `durable: false` collections (`live`, the web
    lines' counters, billing's `room`) share that store and its one transaction queue, so their cost
    no longer grows with what they hold. Results come in the same order.
  - **Links are signed with a key of their own** (`keyOf(secret, use)`, HKDF-SHA256 of the `links`
    secret; web visitors' cookies use another), never the secret itself, and the `links` resource
    takes the one before it (`previous`), while what it signed should still open: a link until it
    expires, a visitor's cookie (the same contact) while it lasts. **Breaking:** links signed before
    upgrading (an hour's) no longer open. A secret that leaked is never given as `previous`: it goes
    at once.
  - **A rule hears a browser's own reads** (`Guard`'s `direct`, asked with the read's filter before
    it's watched) and may refuse one it won't watch, throwing. Plugins' `check` sees every Action
    (`merged.actions`). A contact reads its own memberships by its key (anyone else, memberships as
    far as they reach: a key `within` a space, that space's).
  - **An aggregate with its own `$match` works under a rule:** the rule's filter joins it in one
    `$match`; before, every such read failed `invalid`.
  - **Who calls, by network:** `networksOf(counted)` (an address's wider networks, each with its
    prefix and `scale`), `SCALE`, `scaleOf(tag)`, `privateAddress(address)`.
- **From the third security review of the one host:**
  - **A watched read is matched only against changes it could concern.** A read whose filter names
    values of a field of its own (a string, `$eq`, `$in` of up to 256 strings: a chat's `thread`, an
    `_id`) is filed under them; a change to a document holding none of them (before or after, in
    that field or an array there) skips it before any matching. The owner's read cache does the same
    for the queries it keeps. Results are exactly as before. New in the reference
    (`runtime/mongo.ts`): `namedBy(filter)`, `valuesAt(doc, field)`.
  - **A web line's budget holds, and fails closed.** Each visitor's message holds an estimate of its
    turn's cost as it goes in (the most one of the line's visitors' model calls cost lately; before
    any is known, the rest of the day's budget, so one turn goes at a time until a cost is),
    released as its first call is charged, or lapsing in two minutes: messages at once can't all
    pass a budget only one fits. Before each model call (and transcription) for a visitor, a spent
    budget refuses it, for good, so a turn's tool loop stops there: the models plugin's `modelUse`
    listeners may now refuse a call before it's made (`may`, its refusal `final`; `mayUse`,
    `ModelCall`). Use the ledger prices at nothing (no price for the model, or pricing failing)
    closes the line for the day, said in the log. New: `contact.budget`; `contact.spent` takes
    `contact`, and `unpriced`.
  - **Web visitors:** a secret dated more than 5 minutes ahead is nobody's. An erased visitor's
    record is kept as long as any cookie made before could last (400 days, the most a line may say,
    `MOST_DAYS`), so raising a line's `days` can't bring an erased visitor back.
  - **MCP's ids** (contacts, chats, users, addresses) are HMACs with the `mcp` key of the app's
    secret (`keyOf`), never the secret itself; with `links.previous`, a conversation made under the
    one before goes on as itself (the new system-only `mcp.conversation`; `mcp.call` takes the chat
    the route found, `thread`). **Breaking:** every MCP conversation from before is new once (no
    deployment uses the MCP interface yet).
- **MCP widgets: an app's web Views drawn inside ChatGPT and other MCP Apps hosts** (#165). A line's
  tool can name a web View (`mcp.lines.<name>.tools.<tool>.widget`); the web host serves one
  `ui://<line>/widget-<version>.html` template per line (`webServer({ widgets: widgetsOf(...) })`),
  and a result carries the View, a snapshot of what it reads, and a short-lived grant in `_meta`
  only, never in what the model reads. Widget-only tools (`visibility: ["app"]`, `action`) refuse
  calls without a grant for that conversation. The widget host is `copilotz/web/widget`
  (`widget({ plugins, root })`), speaking MCP Apps' postMessage bridge with ChatGPT's
  `window.openai` as fallback.
- **A tab comes back after a network flap.** A new connection on a worker id that already has two
  closes the oldest instead of being refused (a Welcome lost on the way no longer locks the tab
  out), and a client that was in once keeps re-enrolling, longer apart, when it's refused.
- **A model the app doesn't pay for is checked against a web line's budget too** (`paid`-tagged ones
  skipped `may`, so a visitor's tool loop could go on past a spent day).
- **A web line's budget loses no charge under load:** `charge` is one atomic write (`$inc` the
  spend, `$unset` the hold), and `hold` retries with jitter until a deadline instead of eight
  immediate tries (no more false "busy"). One call costing more than the whole budget no longer
  closes the line for 30 days: with nothing held, a message holds at most what's left.
- **Voice: a line's `waiting` phrase** (`voice.lines.<name>.waiting`, none by default) is spoken
  once when a turn starts running tools before any answer, so a caller doesn't hear silence. Never
  for an answer without tools, nor for `end_call`.

## 1.0.0-rc.22 — 2026-11-04

**A security release: upgrade now.** Before it, a Google sign-in wrote the new session's secret to
the event log, and connecting a computer wrote the computer's secret (the first entry below). After
upgrading, every deployment should:

1. **End every session made before the upgrade:** delete the `credential` documents of
   `kind: "session"`, so every signed-in person signs in again. Keys are unaffected.
2. **Scrub the old events that hold these secrets**, from the store and from anything that copied it
   (backups, exports, exporters): the `action.started` and `action.completed` events of
   `google.sign-in`, `computer.code`, `computer.enrollment` and `computer.work`, and the
   `action.started` events of `session.end`, `computer.admit`, `pool.admit` and `pool.serve`.
3. **Reconnect computers whose log may have been read:** forget each one (`computer.forget`) and
   connect it again with a new code. A computer's secret can't be rotated yet.

- **Security: a Google sign-in no longer writes the session's secret to the log.** `google.sign-in`
  was a recorded Action, so the event log kept its input, the Google ID token, and its result,
  `{ person, session }`, with the new session's secret in plain text. Anyone who could read the log
  (a database reader, a backup, an export, an exporter) could sign in as that person, staff
  included. The identity plugin keeps secrets only as hashes, and this Action undid that. It is now
  unrecorded (`record: false`), like `session.start`. So is `session.end`, whose input is the secret
  being ended. Found by a security review.
  - **Computers' secrets are kept out of the log too**, found by checking every Action for the same
    mistake. These are now unrecorded: `computer.admit`, whose input is a computer's secret (or the
    code connecting it) on every connect; `pool.admit`, whose input is a pool VM's identity token;
    `computer.code`, whose result is the code that connects a computer as its person; and
    `computer.work`, whose input and result are what a person types and sees in their shell, files'
    contents and the env values they pass. `computer.enrollment`'s result (`code`) and
    `pool.serve`'s `assign.code` and `assign.secret` (also when forwarded by `remotePool`) are
    private: still recorded, so a retried wake gets the same code, but the code isn't logged.
  - **Deployments should end every session made before this fix.** Delete the `credential` documents
    of `kind: "session"`, so every signed-in person signs in again. Keys are unaffected. A
    computer's secret can't be rotated yet: where the log may have been read, forget the computer
    (`computer.forget`) and connect it again with a new code.
  - **Old events still hold these secrets until they're scrubbed**, from the store and from anything
    that copied it: the `action.started` and `action.completed` events of `google.sign-in`,
    `computer.code`, `computer.enrollment` and `computer.work`, and the `action.started` events of
    `session.end`, `computer.admit`, `pool.admit` and `pool.serve`. Ended sessions, used codes and
    expired tokens prove nobody, but scrub them anyway.

- **MCP: a conversation whose first call an owner stopped no longer ends for good.** A new
  conversation's chat is made (`chat.open`) and then shared with its contact (`member.set`), two
  writes; an owner that stopped between them (a deploy, which doesn't wait for running calls, or a
  crash) left a chat its contact couldn't reach, which is how a contact its people took out of its
  chat looks, so every later call said "This conversation with the app is over". A new
  conversation's opening is now noted with its first call's counts (`mcp_opening`, durable, no
  events, gone with its receipts after 15 minutes) and dropped once the chat is shared: a chat out
  of its contact's reach, with its opening noted, goes on as new (asked again within 15 minutes, its
  contact not erased); without one, it stays over. Erasure's tombstones are read first, as before.
  This is what failed the MCP restart test on slower machines (macOS CI); the test now waits on what
  it watches for, not on fixed times, and a new one stops an owner at each of a first call's writes.
- **Contacts: a start cut short after a contact's record, before sharing it with the contact, is
  finished when it's started again** (`contact.start`, on WhatsApp, voice and MCP): the contact, and
  the agent working for it, read the record again. A known contact was returned as it was.
- **Maintenance SQL can run as the store's own role, told so:**
  `postgresStore({ url, schema, maintenance: { storeRole: true } })`, beside a role of its own
  (`maintenance: { url }`; both at once stop the store from opening, and neither still refuses raw
  SQL on a server, its message naming both). Anyone holding the maintenance key can then do whatever
  the store's role can: drop or truncate its tables, delete from the log, read every schema it
  reaches. Only the allowlist check is skipped; the statement filter, a connection of its own for
  each statement over the extended protocol, the timeouts, caps and `connections`, fenced writes in
  the owner with their `maintenance.sql` event, the rollback of what changes `meta` or makes a
  trigger, and the emptied cache all hold. Still refused, before each statement and after a write: a
  role that is or may become a superuser, a member of `pg_execute_server_program`,
  `pg_read_server_files` or `pg_write_server_files`, one with `CREATEROLE` before PostgreSQL 16, or
  one that may run the server's file functions (`pg_read_file`, `lo_import`, `lo_export`…). Cloud
  SQL's `postgres` user passes from PostgreSQL 16. An orgs host's orgs still don't get the plugin.

## 1.0.0-rc.21 — 2026-11-04

- **Security: a burst of calls no longer drops an executor's connection** (Oxian 0.23.3). About 35
  concurrent calls on one executor (around 20 holding transactions) filled Oxian's queues, and the
  connection was lost with every job in flight on it (`executor_lost`): a remote DoS on any app with
  a public entry point, flagged by a security review. Full queues now hold senders back instead.
  Long-lived workers also move to a fresh connection before one's streams run out, instead of
  failing calls with `capacity`; Copilotz treats the move as the same worker (#154).
- **MCP: models outside the app call its tools** (the new `mcp` interface; widgets come next). An
  app declares lines in `resources.mcp.lines.<name>`, each an MCP server at `POST /mcp/<name>`
  (`/o/<org>/mcp/<name>` under many orgs): the space its chats live in (`in`), the tools it offers
  (`tools`, by name: only these, never an agent's; each needs its `tool:<name>` View, else it isn't
  offered, and one whose `offer` says no to a contact isn't either), how each is shown (`title`,
  `annotations`, ChatGPT's `invoking`/`invoked` lines, 64 characters), who calls (`client`, the
  steps' sender), `title`, `version`, `instructions`, `handles`, `origins`, `org` and `limits`; and
  plugin-wide, how it knows a caller's address (`caller`) and calls at once in the process
  (`atOnce`, 8). Checked at start; it needs the `links` resource's secret.
  - **The protocol:** Streamable HTTP and JSON-RPC 2.0, written in the plugin, answered as JSON,
    with no session (GET and DELETE are 405; no `Mcp-Session-Id`). MCP 2026-07-28 (per-request
    `_meta`, `server/discover`, the `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name` and
    `Mcp-Param-*` headers checked against the body: -32020) and 2025-11-25, 2025-06-18 and
    2025-03-26 (`initialize`; batches only for 2025-03-26, 10 messages at most, one after another).
    Unknown versions are -32022 with the supported ones. Every tool says `noauth`, and all four of
    MCP's hints. A request with an `Origin` the line doesn't name is 403; input nested past 64
    levels, or holding a `$blob`, is -32602.
  - **Conversations:** ChatGPT's `_meta["openai/session"]` (with `openai/subject`) names one; a
    client that names none gets a `chat` handle (128 random bits, an optional input on every tool,
    said once, at the end of the first answer), or with `handles: false` is refused. Each is a
    contact (`via: "mcp"`) in a chat of its own in the line's space, its ids HMACs of the key with
    the `links` secret: no table. A handle the app never gave is refused; a chat whose contact its
    people took out, or that was erased (`contact.forget`, `chat.erase`: a tombstone, `mcp_closed`,
    no personal data), is over for good.
  - **A call** is `mcp.call`, called by the route as the conversation's contact (an actor only the
    route makes: `{ kind: "contact", id, mcp, client }`, which the Action's `allow` asks for). It
    runs the tool through chat's runner, writes a private step from the line's `client` in the chat
    (in its space as it is now; only input that fit the tool's schema, else a note of what was
    sent), and answers with the tool's View, read as the contact, never its output as it is. Only a
    public error (below) says its message. `ctx.callId` is the step's id (the call's,
    `mcp:<thread>:<hash of the request id>:<hash of tool and input>`, and when it began), the same
    however often a call cut short runs again; a new call has a new one. A tool that changes things
    keeps a receipt (`mcp_receipt`, durable, no events, gone after 15 minutes) by what it asks in
    its conversation (tool and input), whatever the request's id: the same call while it runs waits
    for that run; asked again, under any id, within two minutes of its end it's answered what it
    said (kept up to 8,000 characters), beginning with a line saying it wasn't done again (so a
    second, deliberate purchase isn't taken for done); begun and never done (stopped, an owner
    restarted, or failed by accident and told to try again), it runs again as the same step, with
    `retry` and the same `callId`. A public refusal is an answer, and is said again. A read-only
    tool always runs.
  - **Limits** (`limits`): calls at once in the runtime (`mcp.atOnce`, 4: each org's own under the
    orgs host), on the line (4: an executor's connection takes about that many tools that change
    things at once until Oxian's send backpressure is released), from one caller's address (2; a
    batch's every call counts) and in one conversation (2), past any of which it's 503 busy, -31000
    (a batch, an error for each of its requests; a batch with more tool calls than `addressAtOnce`
    is refused, -32600); how long the route waits for an answer (`timeout`, 20 s: then the model is
    told it's still working, as long as few calls are, `lateAtOnce` 2 on the line and
    `addressLateAtOnce` 1 from an address, else it's stopped) and a call may run (`stop`, 60 s: then
    it's stopped; tools should honour `ctx.signal`); a request's body (64 KiB), calls a minute by
    conversation (30), by caller's address (60) and on the line (600), new conversations an hour by
    user (30, ChatGPT's `openai/subject`), by address (20) and on the line (600), and an answer's
    length (100,000 characters). Only calls taken count, and a new conversation once it's made. The
    address is believed only as the app's front says it (`caller`: its header, with the front's
    secret, a request without which is refused, or the proxies' `hops`, which a list header such as
    `x-forwarded-for` needs); IPv6 is counted by its /64, IPv4 written as IPv6 as IPv4, and an
    address that can't be read with every other such call, as one. Ranges in `caller.exempt`
    (OpenAI's) aren't limited by address.
- **A failure can be public** (`failure(code, message, { public: true })`, `isPublic`): its message
  is for any caller, even a model outside the app over MCP, which no other error's words reach. It
  stays public from job to job. A code alone isn't public: libraries' errors have codes too.
- **Chat's tool runner is in its contract** (`runTool`, `toolText`): a tool's input checked, run,
  and its result read as agents read it, as a turn does; the turn uses them. Input that doesn't fit
  a tool's schema is a public failure, and the runner says so (`unchecked`). `Tool` gains `title`
  and `annotations` (`readOnly`, `destructive`, `idempotent`, `openWorld`).

- **Phone calls: the `voice` plugin** (in `copilotz/plugins/interfaces`), on Twilio's
  ConversationRelay. The app declares its lines (`resources.voice.lines.<name>`: `in`, `account`,
  `token`, `origin`, and optionally `agent`, `language`, `tts`, `voice`, `stt`, `texts`, `gap`,
  `trustCallerId`, `keys`, `limits`, `org`), each a Twilio number open to anyone who calls; their
  settings are checked at start.
  - **Twilio's webhook** is `POST /hooks/voice/<line>` (the `voice.hook` route): checked against
    `X-Twilio-Signature` with the line's auth token. A caller the line's managers blocked isn't
    taken (`voice.block { thread, days? }`, kept by the number's hash; `voice.unblock { block }`
    lifts it by its id, whatever is left of the call); then a call is taken within its caller's
    limits (`callerAtOnce` 1, `callerPerDay` 10; withheld numbers, together, their own
    `hiddenAtOnce` and `hiddenPerDay`, by default the line's `atOnce` and half its `perDay`), then
    the line's (`atOnce` 2, `perDay` 50 calls that went on in any 24 hours), or rejected as busy
    (`<Reject reason="busy"/>`: nothing is spent). A call taken gets TwiML that opens the line's
    socket (`<Connect><ConversationRelay>`, the line's language, greeting and voice) with a ticket
    good once, for a minute; `POST /hooks/voice/<line>/over` hears the relay end and hangs up.
  - **The socket** (`GET /hooks/voice/<line>/relay`, a `serve` route): its signature checked, its
    ticket used, then Twilio's `setup` must name the call the ticket was for. The caller is a
    contact (`via: "voice"`) in a chat of their own in the line's space, answered by the line's
    agent (a line whose agent doesn't answer there fails the call). A number isn't proof of who's
    calling: calling back goes on in the same contact and chat (until the line's `gap`, 12 hours,
    and never into a chat with another call on, checked in the write that puts the call live) only
    when Twilio verified the number (`StirVerstat` `TN-Validation-Passed-A`) or the line sets
    `trustCallerId`; otherwise, and for withheld numbers (Twilio's placeholders, `+266696687`,
    `+7378742833` and the like), each call is a new contact.
  - **What's said:** what the caller says goes to the agent at once, one prompt after the other; a
    prompt said while the answer to the one before is still being written stops that turn, and the
    next turn reads both (Twilio already waits for the caller to finish: a quiet window would add to
    every answer). What the agent writes is said as it writes it, word by word (a step's words
    before its tools, then its answer), through the `voice_call` View read as the caller, and only
    of the turns the caller's own words started: a staff member's turn in their chat isn't said.
    Speaking over it (`interrupt`) cuts what was being said, and the agent is told what was heard
    (the `voice` context). Keys pressed (with `keys`) come as a tap, `keys:<digits>`.
  - **What a call may cost** (`limits`): an answer that failed, or took longer than `turn` (25 s,
    then stopped), says the line's `failed` text, never the error; one past `said` characters
    (1,200) is cut at a word and stopped; `idle` (90 s) of silence, a call past `call` (600 s) or
    past `turns` prompts (30) says `bye` and ends it. The goodbye waits 15 seconds at most for
    what's being said; a call is over by its hard end (`call`, the goodbye and closing), and holds
    its place among the line's calls until then. A call that ends stops its turn, and any turn of it
    that starts just after. The agent ends a call too, once its goodbye is said (the `end_call`
    tool, offered to whoever answers a call while it goes on). Twilio's `end` says why
    (`handoffData`).
  - **The phone is a medium:** messages are said through their `message` View (renderer `voice`: the
    words without Markdown, a link's words, a web address's site), which an app may replace.
  - Each call is a small record (`voice_call`, no events: when, how long, why it ended, whether the
    number was verified; the caller's number private), and `voice_phone` keeps each verified
    caller's contact and chat. Erasing a contact erases its number from both; erasing a chat
    (`chat.erase`, `contact.forget` with `chats`) erases what the calls kept of it. Calls' records
    go after the plugin's `keep` days (30, at least 1: `voice.prune`, daily), once they're over: a
    call going on is never pruned. Agents working for a caller are told it's a phone call, and that
    the number isn't proof of who they are (the `contact` context).
  - It needs a host that takes a route's socket (`host.upgrade()`: `serveRoutes`, or `serve`, from
    `copilotz/web/node`).

- **Maintenance endpoints** (the new `maintenance` plugin, in `copilotz/plugins/interfaces`): HTTP
  under `/maintenance/` for an app's operators when they can't reach its database. A key (`key`, or
  several in `keys` to rotate one; 32 random characters at least, a weak one stops the app),
  compared in constant time; without one, every request is unauthorized. Requests act as the
  maintenance actor (`{ kind: "maintenance", by }`), whose Actions run as the system on the record,
  and each writes a line (`log`) before it runs. An orgs host's orgs don't get it.
  - `POST /maintenance/sql`: one read-only statement, with `params`, at most `limit` rows and
    `bytes`, cut off after `timeout`.
  - `POST /maintenance/collections/<collection>/<op>`: insertOne… deleteMany, find… aggregate,
    through the owner's write path: schema-checked, recorded, cached, heard by Processors.
  - `POST /maintenance/queries/<collection>.<name>`: a collection's named query, the body its
    params, read as the system.
  - `POST /maintenance/sql/write`: one statement that writes, run by the owner alone among its
    writes, fenced by its epoch, with a `maintenance.sql` audit event in the same commit; then the
    owner empties its read cache, runs observed Views again and re-reads its timers. A statement
    that changes `meta` (the epoch, Processors' positions) is rolled back. An `Idempotency-Key`
    makes it safe to send again.
  - `GET /maintenance/blobs/<id>`: a blob's bytes, as a download.
- **SQL on the store port, for maintenance only:**
  `Store.inspect?(sql, params?, { limit, timeout })` (now SQLite's too), a transaction's
  `execute?(sql, params?)` and `transaction(…, { maintenance })`. Both run exactly one statement: a
  second, or one that ends the transaction or changes the connection (`COMMIT`, `SET`…), is refused
  (PostgreSQL ran every statement of an unparameterized `inspect` before; PostgreSQL's line comments
  end at a CR too). `runtime.maintenance` is the owner's way to them; plugin code has none. The
  cache gains `clear()`, observers `stale()`.
  - **PostgreSQL servers:** raw SQL runs only as a role of its own
    (`postgresStore({ maintenance: { url, connections } })`), which must hold exactly maintenance's
    grants: no attribute but LOGIN, membership in no role (but Cloud SQL's IAM marker, itself held
    to the same), no settings of its own, nothing owned (a large object neither), nothing granted
    outside the store's schema, `CREATE` nowhere, no large object, table or column of another's to
    read, nothing on the store's tables beyond what it needs, no `SECURITY DEFINER` function to run,
    no `dblink` or `postgres_fdw`, no trigger on the store's tables: checked before each statement
    and again after a write, in its transaction, reading only `pg_catalog`'s names. `ALTER ROLE`,
    `DO` and `LOCK` don't run; a password literal is kept as `PASSWORD '***'`. Each statement on a
    connection of its own, over the extended protocol, closed after; at most 2 at once, else `busy`.
    A read stops fetching before a row would pass its bytes. PGlite runs it as its one session, and
    discards what it left there.
  - **SQLite:** the store names its tables in `main`, so a temporary object can't stand in for them
    (a write that leaves one, or a trigger, is rolled back); a read runs in a process of its own
    (`deno`, `node` or `bun` itself, never a compiled app; an empty environment; on Deno and Node,
    read access to the database's files alone), killed at its timeout. Else, on the reading
    connection, a pragma only from those that only read, said once and on each answer
    (`inline: true`).

- **Security: a forged blob reference is refused, never loaded.** Large strings are kept as blobs
  and documents hold `{ $blob, size, type }` in their place; the owner loaded any object with a
  string `$blob` on every read. So an Action that stores what it's given (a tool's input, a
  webhook's body) could plant one: an id no blob has made every read of that document fail (a chat
  that can't be read or erased, Processors giving up on its events); another document's hash pulled
  that content in; and a path or a name read a file (`fileBlobs`) or any object in the bucket
  (`gcsBlobs` without a prefix).
  - What plugin code writes (documents, updates, upserts' filters, edges, events, records, timers'
    inputs, Action results) and what an Action is called with may hold no `$blob` key: `invalid`.
    The owner checks it as it walks what it offloads, so it costs no extra pass.
  - No part of an update's field path may start with `$` (as MongoDB refuses) or be `__proto__`
    (`invalid`): `{ $set: { "bio.$blob": … } }` made a reference out of plain strings, and on Node
    and Bun `{ $set: { "__proto__.x": … } }` set `x` on every object's prototype (Deno has no
    `__proto__`). `constructor` and `prototype` are fields like any other: paths read and make a
    document's own fields only, so a filter on `constructor` no longer finds `Object` in every
    document.
  - A path ends at a blob reference as it does at a string, so a large string is treated like a
    small one (`$set: { "text.note": 1 }` replaced the reference's insides, losing the text), and at
    any other object with a `$blob` key, so no update turns a planted one into a reference.
  - An aggregate's `$group` can't name a field `$…` either: `_id: { $blob: …, size, type }` built a
    reference from strings, which a browser's own read then loaded.
  - The API's event stream sends a call's result whole; one over 16 KiB went as its reference.
    Published events (`runtime.subscribe`) have `full()`: the event with its large values.
  - Only an exact reference loads a blob: the keys `$blob`, `size` and `type`, a `sha256-<64 hex>`
    id, a numeric size and a string type. Any other object is data.
  - Every blob store (memory, SQLite, PostgreSQL, `fileBlobs`, `httpBlobs`, `gcsBlobs`) takes only a
    blob's id (`checkBlobId`, exported for your own `Blobs`).
  - Fixed on the way: a timer's input over 16 KiB reached its Action as a reference; it comes whole.
    An occurrence of one that a deploy to this version cuts short fails once when it resumes
    (`id_conflict`: it started with the reference as its input); the timer's next ones run.
  - A store may already hold planted references: an exact one still loads (its blob gone, reads
    fail), and any other, carried on, is now refused. #155 has read-only queries (PostgreSQL,
    SQLite) that find them; clean every one, `sys.timers` first.

- **Contacts: people outside the org who talk to its agents** (the new `contacts` plugin, part of
  `access`). A WhatsApp customer is a contact, its own kind of actor (`{ kind: "contact", id }`),
  never a person: every `allow: people` Action and query stays shut to it, and nothing that asks for
  a person (`personOf`) finds one. The runtime's `principalOf` says whom work is for, a person or a
  contact (it moved there from chat), and `peopleOrContacts` is what an Action opened to contacts
  allows: today only `chat.send`, whose message is then from `contact:<id>`.
  - A contact's chat is shared with it on its own (a membership `on` the thread, made by
    `contact.chat`): it reaches that chat, what's said and filed there, and its own record, nothing
    else. The space's people reach it as any chat there; the agent working for the contact reaches
    exactly that chat. Three generic completions in spaces make it so, and help people too (a person
    can now share one chat): a shared collection's documents can be part of another's (`part`: a
    message's `thread`), reached with it; an agent working for someone reaches a document one of
    them reaches on its own in a space the other reaches; and `present(ctx, space)` says whether
    someone reaches a space or a document in it, so `space.roster` tells a contact in its chat who
    answers (agents only).
  - A contact is let into documents only, never a whole space (`member.set`, a request granted), and
    never manages one. `request_access` isn't offered to agents working for a contact, nor memory: a
    customer's chat keeps to itself.
  - `contact.start` (trusted code, idempotent by id) and `contact.chat`; `contactOf(actor)` says
    whose work an event's actor's is (the contact's id, through the agent working for them too);
    agents are told whom they talk with (the `contact` context) and see them by name: the `names`
    resource is now a map of sources
    (`{ people: { collection: "profile" }, contact: { collection: "contact", prefix:
    "contact:" } }`),
    replacing `{ collection }`. On the web, add `contactsWeb` to show contacts by name.
- **A WhatsApp number can be a customer line.** Its space's managers open it to anyone
  (`whatsapp.set { number, open, agent, gap }`). A stranger who writes is then a contact, in a chat
  of their own in the number's space, answered by the number's agent (or who answers new chats
  there); a chat quiet for `gap` hours (12 by default) is over, and their next message starts a new
  one. Their text always goes to the agent (commands stay linked people's); a code from the app
  still links a phone, and linked phones keep working as their person. The `whatsapp` plugin now
  requires `contacts`.
- **WhatsApp is a medium.** A View for it (renderer `whatsapp`) returns parts, each one WhatsApp
  message, built with the toolkit in WhatsApp's contract (`text`, `buttons`, `list`, `carousel`,
  `image`, `document`, and `clip` for titles), which checks Meta's limits and throws `invalid`
  instead of cutting anything short. A message goes out as its `message` View there (the plugin's:
  its text as WhatsApp formats it; an app's replaces it).
  - **Additions:** chat declares the `additions` resource kind (`{ order?, agents? }`, each an
    `addition:<name>` View in the medium, given `{ thread, answer }`, returning `Addition`s:
    `{ key, parts, fallback?, note? }`). After an agent's final answer that didn't fail
    (`isAnswer`), each goes once per chat per key, recorded in chat's new `shown` ledger through
    `chat.shown` (trusted code, unrecorded); its `note` is told to the model after that answer
    (`[then shown: …]`).
  - **One message, not two:** an answer's last text goes as the first addition's body (or caption)
    when there's room, as Meta charges per message. A part Meta refuses (a 400 that isn't the token
    or the 24-hour window) sends the addition's fallback instead, with the answer joined to it;
    without one, it's logged. A retried delivery sends only what didn't go (`whatsapp_sent` now
    keeps each part by id, with its addition's `key` and `thread`).
  - **Taps:** a button's, a list row's, a carousel card's or a template's reply comes as its title
    with `tap: { id, title, key }` (`chat.send` takes `tap`; messages keep it), answering the
    message it was on; agents read `Carla: PIX [tapped: pay:pix]`. Typing the title is just text. A
    tap is a choice, not a permission: anyone can send any id, so a tool acting on one checks it
    against what was shown there. A quote or a tap answers only what went out in its own chat.
  - What a message and its additions show is read as whom they go to, never with the reach of
    whoever's work the answer was.
  - **"Typing…" while agents work:** each step an agent takes in a WhatsApp chat shows it again once
    WhatsApp may have hidden it (after 20 s, for up to five minutes); nothing says "please wait".
  - **Media:** a part's picture or file is a public https link (as given), one of the app's routes
    (`{ route, params }`: a link signed for a day with its params, which the route checks with
    `verifyLink`), or a chat's file (`{ file }`: a signed link to `/files/<id>`, or, without the
    app's `links`, uploaded to Meta and sent by its id). A carousel's pictures must be links: a file
    with nowhere to link it sends the fallback. A message's files go as images (jpeg, png up to 5
    MB) or documents, a short text as the first one's caption.
- **WhatsApp lines for an app, as it uses them**:
  - **A line the app declares** in its settings (`resources.whatsapp.lines.<name>`: the space,
    Meta's number id, token and app secret, its own verify token, a webhook path it routes to
    `whatsapp.hook`, its agent, gap, rate, quiet window and language): open to anyone, kept as the
    settings say at every use, with no person connecting or opening it; people can't change it
    (`whatsapp.set`, `whatsapp.credentials` and `whatsapp.disconnect` refuse), and the web tab
    leaves it alone. `whatsapp.set` stays for numbers people connect.
  - **Spaces the app declares** (the spaces plugin's `spaces` resource, by id: `{ name, agents }`):
    the app's own, owned by no person, made and kept by the system when something needs them
    (`space.keep`, trusted code; a declared line keeps the space it's `in`). Its agents are editors
    there, the first answering its new chats; people neither take them out, nor change their role,
    nor rename the space. Otherwise it's a space like any other.
  - **The reply is the body:** after an answer, an addition's own words (a question its buttons ask)
    are what it says without one; with the answer, the answer is its whole body. A fallback keeps
    its words after the answer.
  - **What Meta took but couldn't deliver** (a failed status on the webhook, such as a picture it
    couldn't fetch: `whatsapp.undelivered`) sends that addition's fallback, once, with the answer's
    text when it went in the same message.
  - **A burst gets one answer:** a customer's messages wait for the line's quiet window (`quiet`, 4
    s by default, up to 30) before the agent answers, all of them in one turn and one reply
    (`chat.send`'s new `quiet`: a durable timer each message sets again, `chat.quiet`, so a restart
    in the window still answers once).
  - **A failed turn** tells a customer only that, in their line's language, never its error.
  - Each sender's quiet window is their own (`quiet:<thread>:<sender>:<agent>`): a staff member's
    message never takes a customer's place, nor the reverse. Erasing a chat ends its windows, and a
    window whose message is gone (or no longer theirs to read) starts no turn.
  - A declared line is one org's with the orgs host: it names the org (`org`), and every other org's
    runtime has nothing of it; a line naming none is a single-org app's.
  - What Meta couldn't deliver is rendered again as its addressee, as any reply is.
- **Signed links** (the runtime's `signLink` and `verifyLink`, with the app's `links` resource:
  `{ origin, secret }`, a secret of at least 32 bytes, checked at start): the app's origin, a path,
  its params and an expiry (an hour unless said), HMAC-signed, with a line break between origin and
  path, so a link for one app or org never opens another (under `hosts/orgs`, give each org its own
  origin). The web host checks the secret as it starts serving. A chat's file is linked or uploaded
  only for someone who may read it. The web host serves a file at a signed `/files/<id>` link
  without a session, as the system; expired or altered, a 404.
- **Chat in spaces declares its own `shared` entries** (`thread`, `message` with labels, `file`,
  `live` and `shown`, each a part of its thread). `chat.open` opens an empty chat in a space;
  `chat.say { id, thread, from, text, to? }` has an agent say a fixed message in a chat without a
  turn (trusted code only; the same `id` is said once), sent out like any of its answers.
- **What a contact's chat shows stays theirs to see** (from a security review):
  - A document others are parts of (a chat) labels as itself, and so do its parts: a write into a
    chat shared with someone outside its space (a contact) that drew on anything else, even the same
    space, carries that space as its source (staff read it; the contact doesn't), or an agent
    writing it is refused (`needs_share`). WhatsApp sends only what its addressee may read.
  - Agents are told who else is in a chat from outside the org (the `where` context), from a chat's
    members on its own, which its space's people now read by asking for that chat.
  - A part of a shared document, and a document shared on its own, are reached only where it lives:
    nothing written as one lands in another space. `may`, `must` and `present` never take a document
    shared on its own for a space (`may(ctx, verb, id, on)` asks about the document).
  - A contact's message goes to whom its chat is with (or the agent that wrote what it replies to):
    never to agents it names. Anyone's `replyTo` is kept only for a message of the same chat that
    they read.
  - A tool whose `offer` is a function decides for agents that name it too; `request_access` refuses
    for a contact; computers aren't woken (or billed) for work that's no person's; memory declares
    its own `shared` entry; the identity guard keeps people's records to people.
  - `chat.say`'s message is `<thread>:say:<id>`, said only by an agent answering in that chat.
  - Work handed to another space from a chat shared with a contact comes back labelled with that
    space (`sources`): the contact doesn't read it (spaces' contract: `sharedWith`).
  - The `shared` resource's entries are its own keys: a collection named like what objects inherit
    (`constructor`) is none.
- **Erasure:** `contact.forget { contact, chats? }` (managers of its space) ends a contact's access
  at once, deletes its record (`contact.deleted`: WhatsApp erases its phone, but a block on it
  stays, by the phone's hash) and, with `chats`, its chats, each for someone who manages that chat's
  space (chat's new `chat.erase`, trusted code only: messages, files, waits, steps in flight; the
  history plugin erases its summaries on `thread.deleted`). The event log keeps what happened (what
  WhatsApp delivered, each change with its document) until retention removes it; memories learned in
  staff's chats, and chats a hand-over opened elsewhere, aren't erased.
- **An open line, kept in hand:** `whatsapp.block { thread, blocked }` (managers) blocks the phone
  behind a chat: what it sends goes nowhere, unanswered. A customer sending more than the number's
  `rate` a minute (20) goes unanswered. One taken out of their chat is heard again once it's been
  quiet for the gap. Customers are told what can't go on in the number's `language` (`en`, `pt`),
  never in an error's own words.
- **Fixed:** `message.questions`, and the terminal's `shell.mine`, `shell.set` and `shell.print`,
  let anyone whose id matched in; they're a person's own now.

- **Private fields for recorded Actions.** `private: ["buyer", "passengers"]` on an Action (dot
  paths, as a collection's): its calls are recorded without them, in `action.started`'s input and
  `action.completed`'s result alike, so the personal data a booking's buyer gives (names, CPFs,
  emails) never lands in the log, while the calls are still recorded, retried and deduplicated.
  - The call's `inputHash`, and so a nested call's id, still covers the whole input: a retry with
    the same input answers from the log, and a changed one is a new call (under an outside call id,
    `id_conflict`).
  - A result that had private fields is kept whole in `sys.results` (a document by call id, written
    in the completion's commit, no events), and `action.completed` says `private: true`: a retry
    answers with all of it, as it would without them.

- **A host without the web app: `serveRoutes`** (`copilotz/web/node`), for an app people use on
  WhatsApp or on the phone. Given the runtime, it serves the app's routes alone (webhooks),
  `/health` (unless a route takes it), and 404 for anything else: no page, no code, no sign-in; a
  route's Action is called as a visitor. Its `close({ drain })` stops listening, letting running
  requests finish, then closes the runtime with those options. A runtime that declares the `socket`
  transport still takes its sockets at `/oxian`. `routeHost(runtime)` (`copilotz/web/server`) is the
  same as a fetch handler. On Node, Deno and Bun (`examples/web-node/routes.ts`).
- **A route can take a WebSocket** (a voice call's relay): a `serve` route calls `host.upgrade()`,
  and answers with the response it gives; its `socket` is a browser's `WebSocket` as far as
  `onmessage`, `send` and `close` go. It can refuse first, before any handshake. `serveRoutes` and
  the web host's `serve` take it, through Oxian's adapter (route sockets, Oxian 0.23).

- **A tool call runs once, even when its turn is tried again.** A step that failed after its tools
  ran (a tool's `llm` View throwing, a commit failing) was run again whole: its model asked again,
  its tools run again, with whatever input the model now chose, and the model never saw the first
  run. Now a step's calls are written before any of them runs (chat's new `intent` collection, one
  document per running turn, no events), and what each returns as soon as it does. A retried turn
  goes on with those calls without asking its model: a call that returned answers from its record,
  and one cut short (its executor lost, the runtime closed) runs again as itself.
  - Tools get `ctx.callId`, the same however many times the call runs (`<turn>:<step>:<n>`): the
    idempotency key for what they do outside. `ctx.retry` is now true only for a call that may have
    run before. The recorded Actions a tool calls answer from the log when it runs again.
  - A turn that ends without its step (failed for good, or stopped mid-tool) keeps the step, with
    what each call returned, or that it never did ("Interrupted before it returned: it may or may
    not have taken effect…"); a stopped answer no longer repeats that step's text.
  - A tool step costs one more commit (its calls, before they run) and one per tool call (what it
    returned). A step that only sends messages costs nothing more: they commit with it.
- **Closing drops no turn.** `runtime.close()` returned from a delivery it cut short as if it were
  done, then saved its Processor's cursor past it, so a turn running at a deploy never answered. Now
  closing starts no more deliveries or timer occurrences, gives the running ones `drain` ms to
  finish (`close({ drain })`, 5 s by default), and keeps each cursor before an event it didn't
  finish: the next owner delivers it again, with `retry`, and with the above it doesn't repeat its
  tools. Workers are told they're gone after the drain, so running work can still use them. The orgs
  host's `close({ drain })` passes it on to every org's runtime.

- **Fixed: messages in a row ended an agent's prompt with its own answer.** A person writing several
  messages a few seconds apart starts a turn for each; one that ran after the agent had answered
  (while it wrote, or with the next turn) was sent a conversation ending with that answer, which
  Anthropic's newer models refuse ("assistant message prefill", HTTP 400), so it failed. Now an
  answer keeps how far its turn had read its thread (`knew`, the `at` of the newest message there);
  the prompt reads what others said after that, while it wrote, after the answer; and the turn of a
  person's message that an answer to them had already read ends without a model call. Adapters never
  send a conversation ending with the model's own message: a user turn ("Continue.") follows it, for
  every provider alike.
- **Fixed: a failed turn's answer said what its provider said.** "booking failed: Anthropic 400:
  {…}" was written in the chat, where everyone there read it (and a WhatsApp customer got it). It
  now says "booking failed: something went wrong, so it couldn't answer. Try again in a moment."
  What went wrong stays in the `processor.failed` event; a missing key still says who can add one.
- **Fixed: MiniMax's usage counted no input.** Anthropic's adapter read input and cache counts only
  from `message_start`; MiniMax (on Anthropic's protocol) says them in `message_delta`, so its calls
  were recorded with 0 input tokens. It now reads every count from both, the greatest of each (they
  are totals so far), so Anthropic's, said in both, count once.
- **OpenAI keeps nothing: `store: false`.** The Responses API stores every response (30 days) unless
  told not to, and Copilotz never read them back: a model's reasoning already comes back encrypted
  and goes back with each call. A server that refuses `store` is asked again without it, from then
  on, as one refusing `include` is. A model's `options` can still set it.

- **Fixed: a collection's private fields reached the log on PostgreSQL.** Writes that go as the
  store's single command (most of them) recorded `.created`, `.updated` and `.deleted` with the
  whole document, so `private` fields (a computer's `pending` secret, unsealed account tokens) were
  in the log there; memory and SQLite left them out. The command now records documents without them
  too. Events already written still hold them.

## 1.0.0-rc.20 — 2026-11-04

- **A model thinking past two minutes isn't a dropped call.** A call counted as dropped once its
  adapter yielded nothing for `silence` (2 minutes), and was retried or handed to the next model. A
  reasoning model yields nothing while it thinks, though its provider's stream goes on (GPT-6 Luna
  at xhigh on a hard problem: 108 s before its first word), so its thinking was thrown away past two
  minutes while the page showed the agent thinking. Adapters now say a stream is alive (`thinking`
  chunks, at most about once a second, for every provider); `generate` passes them on without
  counting them as written, so a model that thinks and then truly stalls still hands over.
  `complete` no longer reads a chunk it doesn't know as usage.
- **`terminal`: a running command is seen again by its `commandId` alone.** rc.19 said so, but sent
  the computer no input with it, and every look at a slow command answered "stdin is required". A
  `commandId` beside a blank `command` is a look too; beside a real one, the refusal says how to
  look, type into it or stop it.
- **An agent's OK shows once its own turn is over.** With agents answering in parallel, the
  computer's approval cards waited for every agent's turn to end, so one that asked and finished
  waited on a card that didn't show. Chat's `conversation` Views get `busy` (the agents whose turns
  run, each held 600 ms after its last step) beside `working`.
- **People show by name on the web.** The browser loads only front ends, and the `names` resource
  was declared only by the spaces plugin: everyone signed in with a sign-in id (`google:…`) showed
  as "someone", in Members, a chat's people and messages, memories, computers and routines. The
  spaces front end declares it too.
- **People's pictures beside their names**, in a space's Members, a chat's "In this chat" and a
  person's messages: a `profile.pictures` query (`{ ids }`), and `picturesIn` for Views.
- **`openai-compatible` sends a model's thinking back.** `reasoning_content` (DeepSeek, Moonshot,
  Qwen, vLLM) is kept as the answer's state and goes back with it, as Anthropic's, Gemini's and
  OpenAI's already did; DeepSeek asks for it once tools are given.
- **OpenAPI tools** (`openapi({ name, spec })`, in `copilotz/plugins/agents`): an API's operations
  as recorded Actions (`<name>.<operationId>`, not called again when a turn is retried) and agent
  tools (`<name>_<operationId>`); settings per deployment in `resources.openapi.<name>` (base URL,
  headers, query, timeouts, size limits, file fields).
- **History by age:** an agent's `history: { maxAge }` (ms) leaves older messages out of its prompt
  (they stay in the chat), counted back from the newest message it sees, its start on a grid of a
  tenth of `maxAge` so the prompt cache holds between steps.
- **Blobs in Google Cloud Storage:** `gcsBlobs({ bucket, prefix? })` (`copilotz/blobs/gcs`), signed
  in as the process's service account on Cloud Run or Compute Engine.

## 1.0.0-rc.19 — 2026-11-03

- **`terminal` takes the command in `command`.** It took it in `stdin`, while `start_job` takes
  `command`, and the tool answered any other field with an empty success: a model that sent
  `command` (gpt-6-luna in 21 of 22 calls in our tests, Claude Haiku 5.5 in 7 of 35) was told it ran
  when nothing had. Now `command` runs a command; `commandId` with `stdin` answers a running one,
  and with `operation: "interrupt"` stops it. A call it can't read (another field, both a command
  and a commandId, an empty command, `stdin` without a commandId) runs nothing and says what to give
  instead. The computer program is unchanged. A chat shows the command from `command`, and from
  `stdin` on calls made before.

## 1.0.0-rc.18 — 2026-11-03

- **Model tiers for the app's agents** (the new `tiers` plugin, in `copilotz/plugins/agents`). An
  app declares its tiers (`tiers` resource: a title, what it's good for, and a model for each of its
  agents, as an agent's `model` takes one). Which one an agent thinks with, first that applies: a
  model picked for it in the space, the space's tier, a model picked for it by the org, the org's
  tier, the tier the org's plan names (`planTier`), else its own model.
  - An org's owners and admins choose for the org, a space's managers for the space (`tiers.choose`,
    `tiers.pick`); everyone who reaches them sees it (`modelChoice.offered`, `modelChoice.agent`).
    Choices keep the tier's name, so retuning a tier moves everyone on it.
  - A pick keeps the tier's list behind it as fallback, and carries the `maxTokens` of the entry it
    replaces, and its `effort` when the picked model takes it (`models.efforts`, from the catalog).
  - Chat asks through a new `agentModel` resource, once per run, for the app's agents only; agents
    people make keep their own model. A turn's usage now says its `space`.
  - On the web (`tiersWeb`): "Agents' models" in org settings (the tiers with a typical reply's
    price, choosing one with Undo, a model per agent), and on a space's Members tab its tier and
    each app agent's model with where it comes from. Team's model picker is a View (`model.pick`)
    other plugins show.
- **Plans say whom they're for and which tier they give.** `PlanTerms.for` (`"personal"` or
  `"team"`) is enforced on every move to a plan (checkout, staff, a provider's webhook);
  `PlanTerms.models` names the plan's tier (`billing.tier`). The Billing page offers an org only the
  plans for its kind that its seller can sell (`billing.sellable`), says how much of this period's
  plan credits is left and when they lapse, and speaks of seats only to teams.
- **The Usage page, rebuilt around money.** One line: spent this billing month, against the budget,
  what's left and how long it lasts at this pace. One "By" switch (kind, space, person, agent,
  model) drives a stacked daily chart and a ranked list; a row filters the page. Activity shows
  turns, computer sessions, app days and conversation upkeep instead of ledger records; staff see
  cost and margin in place.
  - `usage.calls` is gone: `usage.activity` replaces it. `usage.org` groups and filters by
    `category` (agents, computers, apps; `usage.categories`) and by `tags.space`, and names what it
    groups by as the caller reads them, through a new `usageNames` resource kind each owning plugin
    contributes (spaces, conversations, computers, apps).
  - Cloud computers' records say their `space` and, for VM time, their `session`; summaries, memory
    notes and their embeddings say their conversation's `thread` and `space`.
  - Rollups keep `tags.space`. A closed day remembers its shape; days closed with an older one are
    read from records until `usage.close` closes them again (the next nightly close, or by hand).
- **An app's own instructions are sent as instructions.** A `context` entry with
  `instructions: true` (`system` only) goes right after the agent's instructions, without the
  `<context>` tag that marks other contexts as information, not instructions.

## 1.0.0-rc.17 — 2026-11-03

- **A model's state goes back with its answers.** What a model returns to be sent back (Anthropic's
  signed thinking, Gemini's thought signatures) was kept on tool steps but dropped on the final
  answer, so the next turn started without it. Answers keep it now, and agents are sent it on
  text-only messages too. A message's `state` is private, like `told`: people's reads and events go
  without it, and an answer handed back to another space doesn't carry it.
- **OpenAI's reasoning goes back to it.** The Responses adapter asks for a reasoning model's
  reasoning, encrypted (`include: ["reasoning.encrypted_content"]`), keeps it as its answer's state,
  in its place among the answer's text and calls, without ids, and sends it back. Between tool steps
  the model carries on instead of thinking again: on gpt-6.1-sol, a two-turn tool task wrote 42%
  fewer output tokens. A server that refuses `include` is asked again without it, and not asked
  again. Sent back, past reasoning stays in later prompts (a probe: 616 input tokens with it, 48
  without), so a state now says about what it adds (`LlmState.tokens`), and history counts it.
- **History counts what a prompt really carries.** The history plugin's tail is measured in
  estimated tokens of what an agent is sent for each message: its text, its model's state, text
  files' content, transcripts, images (1,600 each) and PDFs (2,000 a page), and agents' tool steps,
  which leave the tail without a line. `tail` is in tokens now (was bytes), and its default stays
  `[16_000, 48_000]`, so a text-only conversation keeps about four times more whole.
  - Until the tail first cuts, every message is sent: no 50-message cut before anything is
    summarized. That holds for threads whose outline began with them; older ones get chat's window
    until their first cut.
  - The four newest shared messages always stay whole, so a big file stays while it's talked about.
  - A message's line names its files, and `zoom(id, 1)` gives the message as the agent is sent it,
    text files' content included.
  - After a cut, state from before it (thinking bound to how the conversation began) isn't sent
    again; and when a provider refuses a model's own state as stale anyway, the call is tried once
    more without any.
  - Outlines no longer log events.
- **Without the history plugin,** an agent's window holds 50 to 100 messages and drops 50 at a time
  (was the latest 50, one off every turn), so the prompt cache holds between drops. `lineage`
  (exported) takes `batched`; its `since: ""` now means every message, and its db needs
  `countDocuments`.
- **Fixed:** lifting a usage waiver gave back nothing for a use recorded in the very millisecond it
  was lifted (a flaky billing test showed it).

## 1.0.0-rc.16 — 2026-11-02

- **Fixed:** staff by email weren't staff anywhere but going into an org. `org.mine` asked without
  their email, so anyone signed in with Google, whose id isn't their email, had no console and no
  "Enter as staff". It takes `email` now, and the orgs host passes the one they verified.

## 1.0.0-rc.15 — 2026-11-02

- **Enter as staff, in your own org too.** Staff who belong to an org go in as one of its people, as
  before, but can now ask to go in as staff: from the console, or the org switcher. They keep their
  role, get the staff tools, and "Continue as Owner" takes them back. `POST /orgs/enter` takes
  `staff: true`, `org.enter` takes `staff`, and `GET /orgs` says `asStaff`, which `asStaff()` now
  reads instead of guessing from membership.

## 1.0.0-rc.14 — 2026-11-02

- **Credits** (`plugins/billing/credits`): what an org can spend. Plans, credits and payments are
  its own rows, the balance is walked from them and the ledger, and one check stops model calls,
  computers and builds at the limit, in plain words. Staff set plans, give credits, waive usage or
  seats, and record payments; gift codes wait in the directory.
- **Stripe** (`plugins/billing/stripe`): Checkout, the customer portal and signed webhooks, for one
  or more accounts. A subscription's credits come with its paid invoice.
- **Prices:** a use on an org's own key costs nothing; a plan can name a price list; `usage.quotes`;
  the model picker shows the org's real price.
- **Removed:** the cloud plugin's `create` and `budgetUsd` settings. Anyone in an org but its guests
  makes a computer; what the org can spend keeps the cost.
- **Fixed:** model use listeners are awaited, so a late record isn't lost; a VM's seconds stop at
  its lease, so an org closed for days isn't charged for a VM long gone.
- `composerNotes`, a note above the composer from another front end.

## 1.0.0-rc.13 — 2026-11-01

- **Choose an agent's model from the catalog, with your own key.** The agent editor searches every
  provider and model in the models.dev catalog an agent can work with (`models.offered`): those with
  a protocol we speak and an address of their own. An org's owners and admins add a key for a
  provider right there (`modelKey.set`): it's sealed, shows only its end, and its agents' calls to
  that provider use it, over the app's. Those uses are tagged `paid: "own-key"`. The catalog now
  keeps names, release dates, and which models can't call tools or answer in text.
- **Secrets stay out of the log.** `env.set` and `apps.configure` recorded their input, so a space's
  or an app's secret was kept in plain text in its `action.started` event, sealed field or not. Both
  are unrecorded now. Secrets set before this remain in events already written: rotate them.
- **Agents manage cloud computers.** `list_computers`, `create_computer` and `manage_computer` (add,
  remove, rename, default, destroy) work in the conversation's space, as the person the agent works
  for, through the same Actions and rules a person has. Nothing asks first except destroying, which
  loses the disk: like publishing, it's asked every time and only "once" allows it. A person's own
  machine isn't an agent's to manage. An agent in a space with no computer is told it can make one.
- **A query an Action runs knows who asks.** Named queries called from an Action or a transaction
  lost the actor for what they call themselves, so a query asking another Action could fail, or
  answer as though nobody asked.
- **A read's answer no longer overwrites something newer.** The owner answers a batch of reads once
  its slowest is ready, so a change could be pushed before the answer that didn't include it. The
  client then showed the older answer until the read next changed: on a page's first load (the push
  was dropped) and after a reconnect (the push was overwritten). What's pushed while a read is asked
  for now wins over its answer, and a connection that's been replaced is no longer listened to.

## 1.0.0-rc.12 — 2026-11-01

- **An agent can hand work to itself in another space.** "Itself" now means the same agent in the
  same chat: North in Personal and North in Project management are two pieces of work. Whoever a
  space says answers takes what's handed there, even the agent that sent it, instead of being
  skipped for someone else, so a space where only that agent answers can receive work too. It reads
  what it handed over, and the answer back, as input (`You (via delegated "Solo"): …`), not as
  something it said.
- **Delegated messages name the other space:** "Delegated: Personal" there, "Delegated: Project
  management" back, with an icon of their own.

## 1.0.0-rc.11 — 2026-10-31

- **A routine can run with nobody watching.** What its agent needs a yes for can now be allowed for
  that routine alone: "Allow for this routine" on the card, or "What it can do without asking" on
  its page (run commands, start jobs, change files, per computer), ahead of its first run. Allowing
  it answers every run already stopped on the same thing. What a run waits on shows on the routine's
  page, with the way to its chat. In the terminal: `/approve <n> routine`.
- **That yes covers only that routine's runs, as it was.** A run's work carries the routine as its
  `origin`, on the actor (`originOf`, chat's contract), which only code can set: a person's own
  message to the same agent still asks, even one claiming `via` a routine. Changing what a routine
  does (what it asks, whom, as whom) makes a new version (`routine.rev`), which the yes doesn't
  cover: its page says so and offers "Allow again". Name and schedule don't count. Where a
  computer's owner keeps the answers, only they can say it (`computer.allowOrigin`).
- **Plugins can add to a routine's page:** the `routinePanels` resource (`{ view, order? }`), a View
  given the routine.
- **Authorization is one model.** `personOf`, `forbidden`, `invalid`, `failure`, `people` and
  `inPerson` come from the runtime; `may`, `must` and `mustOwnOr` from the spaces contract,
  replacing seven `personOf` copies, about 25 hand-written checks and about 30 local error helpers.
  `reachOf` is the only answer to what someone may do, and respects every limit on them.
- **Fixed: taking over a space.** A thread named after a space could be used to become its manager.
  A document's memberships now live under its own name (`note:n1`), and only shared collections can
  be named.
- **Fixed: keys left their space.** Actions that checked reach, then wrote as the system, ignored a
  key's limit. Reach respects it now (`within`, which replaces `at` on a key's actor), and the API's
  own narrowing rules are gone. Keys can't answer approvals.
- **Fixed: agents asked by agents ran as the agent that asked.** A turn is always its own agent, for
  the person the work is for, including where a computer's owner answered.
- **Publishing is asked every time.** Nothing wider than once is offered or honored.
- **Approvals can be taken back,** from the Computer tab. What's allowed for a routine comes from
  the routine (`origins` resource), not from what the caller says.
- **Roles are given one way** (`seat`): a granted request can't name a role that doesn't exist or
  make an agent a manager, and custom roles count everywhere.
- **An archived space isn't written in,** which only views enforced before.
- **Replacing or rebuilding an app** takes its publisher or a manager. **Where a computer's owner
  answers,** only they change anything on it directly; others still read it.
- **Leaving ends what someone left behind,** however they left: desks, yeses and keys for that
  space, and out of the org, all of them and their own computers. Cloud computers stay for those who
  run the org. A preview's cookie asks whether its person is still a member on each request.
- **Agents can hand work to other spaces.** `send_message` takes `space`: any space the person can
  write in, listed in the agent's context with who answers there. A new chat opens there, visible to
  its members and marked as delegated, for the same person; the answer comes back to the chat it
  came from, and stopping that chat stops the work. An agent can't hand work to itself.

## 1.0.0-rc.10 — 2026-10-31

- **A routine made from a chat posts back in that chat.** `schedule_routine` keeps the chat it was
  called from (`routine.thread`), where before no setting could reach it: `same` meant a new chat
  made by the first run. `routine.create` takes `thread` (a chat in that space its maker can see),
  and `post` now defaults to `same`, in the web form too. Its confirmation says where it posts. If
  the chat is deleted or moved to another space, the run starts a new one and says why
  (`routineRun.note`).
- **A new chat each run is a first-class choice,** for runs to open later (a daily analysis):
  `post:
  "new"`. Each chat is named by `chatName`, with `{name}`, `{date}`, `{time}` (its
  timezone) and `{run}` filled in; by default its name and the day (and time, for `hours` and
  `cron`), so runs no longer all share one name. Its agent may then name it for what it found, with
  the new `name_chat` tool, offered only in those chats. The routine's page lists runs by their
  chats' names. The form and the agent's confirmation say how many chats a day it comes to, when it
  runs at least hourly.
- **A routine's messages say they're its.** `chat.send` takes `via` (`{ kind, name, path? }`): the
  message is still its sender's, but shows "Routine: Pricing", linked to the routine, and agents
  read `ana (via routine "Pricing"): …`, so they know nobody typed it just now. `chat.send` also
  takes `title` and `renamable` for a new thread, in the same commit as its first message.

## 1.0.0-rc.9 — 2026-10-31

- **A space's page has a few tabs, and their sections.** A `spaceTabs` entry `under` another tab is
  a section of it, listed in its menu, with an optional `group` heading; a tab with sections names
  its own View among them (`own`) and shows them in a menu beside (`menu: "side"`) or as tabs above
  (`top`, the default). A section's key opens its tab there (`?tab=memories`), so every address
  still works, and the palette lists sections too. The tabs now: Chats, Board and Documents (an
  app's), Computer (Computers, Environment, Apps), Routines and Settings (General, Members,
  Memories, Skills, Channels: WhatsApp, API). Where there's no room for a menu beside (a phone),
  Settings is a list to tap into, and a section says how to get back; in the side panel, sections
  are tabs under the panel's. Who's waiting to join shows on Settings and on Members.
- **On phones, an app's page.** The viewport spans the screen (`viewport-fit=cover`; the composer
  keeps clear of the home bar) and the keyboard resizes the page where browsers allow
  (`interactive-widget`); pinching still zooms. The page never scrolls sideways or bounces as a
  whole, and a tap is a tap (no double-tap zoom, no grey flash). On touch screens, text is 16px,
  fields too at least (so Safari never zooms in on one you type in), and buttons, icon buttons,
  fields and copy buttons are 44px targets (40px small).
- **A conversation scrolls up and down only.** What's wider (a table, code) scrolls in its own box;
  text wraps; a file's chip and a tool call being written no longer widen it.
- **What an agent asks you never covers the conversation.** The command or the file it shows scrolls
  within a few lines (a command can wrap into dozens), with a copy button, so the answers are always
  in sight; the cards keep to at most 60% of the chat's height and scroll there.

## 1.0.0-rc.8 — 2026-10-31

- **Agents' prompts only grow, so the prompt cache keeps them whole.** A turn context (the
  computers', the spaces elsewhere, memories, an app's) is sent after the conversation only when it
  says something new: when its text isn't what the agent was last told there. The turn's first
  message keeps what it was told (`told`, `[{ name, text }]`, a private field: people's reads come
  without it), and later turns are sent it there. So each model call starts with the whole call
  before it, tool steps and earlier contexts included, where before a turn's context, dropped the
  next turn, cut the cached prefix at the turn's start. `Prompt.turn` is now `{ name, text }[]`:
  what's new this turn.
- **OpenAI's newer models keep the prefix where told.** Since GPT-5.6, OpenAI caches only at
  breakpoints: its implicit one falls at the end of the latest user message, the turn's context,
  which the next turn didn't send, so a conversation reused only its system text. The Responses
  adapter now marks a message with `cache` (the end of the history) with an explicit
  `prompt_cache_breakpoint`, on the user's or tool's input at or before it. A model that refuses
  breakpoints (earlier ones, other servers) is asked again without, and never again. What OpenAI
  wrote to the cache is metered as `cacheWrite` (billed at a premium by models that report it).
- **Memory: the system text says how to remember; what's remembered is told.** The `memory` context
  (system) is the guide alone, the same in every conversation, so the system text is cached across
  all of an agent's conversations in a space. Core memories about who's here are the new
  `remembered` turn context: those learned before the conversation began, told at its start and kept
  there. Core memories learned since come up in `recall` when relevant (query `relevant` takes
  `since`; `core` takes `before`), so a memory learned mid-conversation never rewrites its prompt.
- **History summarizes a message when it leaves the tail**, not when it comes: only then is its line
  read (in the outline, or by `zoom`). A conversation that stays within the tail never calls the
  summarizer; a longer one builds the same tree, in batches, as its tail shrinks. The outline keeps
  the tail's message ids (`tailIds`); threads summarized before keep the lines they have.
- Measured on Compass's own plugins with real OpenAI calls (gpt-6.1-sol; a 12-turn conversation,
  then a 4-turn one with tool steps, the same agent in the same space): the agent's calls read 95.5%
  of their input from the prompt cache, up from 59.3%, and every model call in the run (memory
  extraction included) 92.4%, up from 44.4%, with no summarizer call (101 before). A 24-turn
  conversation that outgrew its tail: 92.4% for the agent, its one miss when the outline arrives
  (the prompt is new from there).

## 1.0.0-rc.7 — 2026-10-30

- **Agents choose among a space's computers.** Every computer tool (the terminal, jobs, files, the
  browser, web search, `preview`, and the apps' `publish`) takes `computer`: one of the space's
  computers by its name (any case, or part of it when only one has it) or its id; the space's
  default otherwise. An unknown or ambiguous name, or a computer that's offline, is told with the
  ones to choose from; naming a cloud computer that's asleep wakes it. Each turn, an agent's context
  lists the space's computers (whose, a cloud computer or a machine, how it is now, its system, what
  it asks first, the default marked) when there are several; one stays as it was. In a space with
  several, an answer says the computer it came from (`computer`), and the web's tool steps show it.
- **A job is found on whichever computer runs it:** `computer.preview` and `computer.scope` (and so
  `app.publish` and the agents' `preview` and `publish`) take a job without a computer and look for
  it on the space's computers that are online, the default first. `computer.preview`,
  `computer.scope`, `computer.allowed` and `app.publish` take `computer` (a name or an id).
- **The default computer** is named so on the web (a "Default" badge, "Make it the default") and in
  `/computers`.
- **Apps: what serves a preview serves the app.** A folder with no Dockerfile is built into an image
  made for it (no more buildpacks, which found nothing to build in a plain folder): the computer's
  system (Debian 12) with Node.js 24 and Python, the folder as it was sent, its dependencies
  installed again (npm, pnpm, yarn; `requirements.txt`) and its `build` script run, then its job's
  command behind a front that passes the platform's port on to the job's port on localhost,
  WebSockets included. A job bound to `127.0.0.1` (as previews allow) is served all the same; the
  job is given its own port as `PORT`. `AppHost.build` answers the port its image serves on. Without
  a Dockerfile, an app is published from its job (its command).
- **A space's environment: variables and secrets.** Each space has its own (collection `envVar`,
  `{ name, value, secret, computers, by, at }`, names like `API_URL`). Its managers change it
  (`env.set` `{ in, name, value?, secret?, computers? }`, `env.unset`); its members read names and
  the values of variables. A secret is sealed at rest (AES-GCM, with the new `computers: { key }`
  resource, else kept as given) and never read back by anyone: people see only that it's there (and
  a long one's last 4 characters), agents only its name. Every job and shell started in the space,
  from the web or by an agent, gets the variables with `computers` (true unless said), under its own
  `env` (`jobs.start` and `terminal` take `env`; the `start_job` tool too); a job kept running keeps
  its env on the computer's disk and starts again with it. A secret given to computers can be read
  by any process there, and the web says so where it's given. Agents' computer context lists the
  names they have (`$NAME`), never a value.
- **Apps get the space's environment.** An app is deployed with all of its space's variables and
  secrets, and its own over them (`envVar` with `app`; queries `here` and `apps`), passed to Cloud
  Run as its env. `app.configure` `{ app, env? }` (its publisher, or the space's managers) changes
  its own and deploys its image again with them, without a build (the port the image serves is kept
  as `served`). A change to the space's environment doesn't redeploy anything: it reaches an app
  when it's published again, or at once with "Apply to apps". Taking an app down removes its own
  environment (`env.unset` `{ in, app }`).
- **Web: Environment.** A space's Environment tab lists its variables (a secret masked, whether its
  computers get it, who set it and when); its managers add, change and remove them, with the honest
  limit shown beside a secret given to computers. Under it, its live apps and "Apply to apps"
  (through computers' new `envActions` resource). An app's row opens its environment: the space's
  shown, its own edited, saved with a redeploy. The job start form takes its own environment
  (`NAME=value` lines). The toolkit's `Time` also draws on a server.
- **People by name, everywhere:** agents' prompts, notes, the terminal and the web show a person's
  name where they showed their id (`google:1139…`). The spaces plugin keeps each person's profile
  (collection `profile`: their name as sign-in verified it, else their email's name, and picture;
  never their email), from the identity plugin's `person` as it changes, at `org.join`, and on
  `space.personal` (each page load), so people known before it get one the next time they come.
  Anyone in the org reads names through the query `profile.names` `{ ids }` (a browser reads
  profiles only through it); two people of one name stay apart ("Ana (2762)"). The new `names`
  resource says where names are (`{ collection: "profile" }`), and the spaces contract (and
  `copilotz/plugins/access`) gives `nameOf`, `namesOf`, `namesIn` (Views), `namesFor` (Actions,
  Processors, tools), `withNames`, `idsIn` and `PROFILE`. A sign-in's id is never shown as a name:
  without a profile, it's "someone".
- **Agents' prompts:** others' messages read "Ana Lima: …", "People here:" names people, a
  conversation's space is "Ana Lima's Personal space", the computers context says whose computer it
  is and who says yes by name, as do waiting asks, routines (who made one, whom it runs as), history
  summaries and zoom, and recall. Memory extraction writes names, and `remember`'s `about` takes a
  person by name.
- **Notes and summaries written before names:** a memory or a summary that says someone's id
  (`google:1139…'s cloud computer…`) reads with their name wherever it shows (prompts, recall, the
  Memories page, the terminal), substituted when it's shown: nothing stored is changed, and nothing
  needs migrating.
- **The web:** the Members tab (people, requests to join, invitations), the space header's faces,
  other people's Personal spaces ("Ana Lima's Personal"), invitations ("Ana Lima invited you"), chat
  messages and the conversation's people, memories (grouped, by whom, search), routines, skills
  ("Made by"), apps ("by"), computers (whose each is, who asks first, who started a job or made a
  preview), usage and the org's people show names. **The terminal:** `/computers`, `/approvals`,
  `/requests`, `/grant`, `/invitations`, memories and messages, likewise; `/remove` takes a person's
  id with a colon (`google:1139…`).
- **Share refusals** name the spaces a write would reveal ("Ana Lima's Personal space"), not their
  ids. An org invitation made by a space invitation says who invited them.

## 1.0.0-rc.6 — 2026-10-30

- **Computer program:** an app on another machine over plain `ws:` (an `http://` address that isn't
  localhost) fails at once, saying to use https, instead of waiting to connect forever: Oxian
  refuses plain `ws:` but to this machine.
- **Cloud pools:** a pool grown for a wake isn't shrunk while its VM boots. `pool.take` records what
  it waits for (`poolWant`), and `pool.tick` sizes each pool to its floor, the takes of the last 2
  minutes and the wakes still waiting. Before, the next minute's sizing set the pool back to its
  floor, deleting the VM a wake had grown it for before it connected.
- **Cloud computers:** `cloudComputer.sizes` also says whether the person asking may make one now
  (`create`, and `why` not: `admins`, `budget`), and the warm and view minutes; `cloud.may` says
  just that. The web's "Use a cloud computer" choice shows why it can't be picked, and the copy says
  the app's minutes.
- **Cloud computers shared into a space:** each computer's state is kept on it and its desks
  (`status`: `{ kind: "cloud", state, size }`, set with the new system Action `computer.mark`, as
  the cloud plugin sees it change), so the space's members see how anyone's is (asleep, waking,
  awake), not "offline".
- **Previews:** `preview.here` records carry their address (`url`); the web no longer works it out.
  `computer.preview` and `computer.scope` take a `desk` (one of the space's), and so does
  `app.publish`: the web makes previews and publishes apps from the computer it's on, not the
  space's default.
- **Apps:** an agent's `publish` asks its person with where the app will be ("wants to publish Shop
  at https://shop.copilotz.app").
- **`org.me`** isn't recorded (it only reads), so reads (queries, Views) ask it too.
- **The local cloud host** is one per app and account, whichever executor asks: with several
  executors, a VM one started was turned away by another.

## 1.0.0-rc.5 — 2026-10-30

- **Cloud computers** (plugin `cloud`, see design/cloud-computers.md): computers the app hosts for
  its people. A cloud computer is a disk; a VM from a pool serves it for one wake, then goes.
  `cloud.create` `{ size, in?, name? }` makes one (an org's owners and admins, or its members when
  the settings say, under the org's monthly `budgetUsd`); work for one that's asleep wakes it (a few
  seconds; about 30 from cold); unused for `warmMinutes` (10) it's released, and after `coldDays`
  (7) it goes cold, kept as a snapshot. A person with it open (`computer.view`, every few minutes
  from its panel) keeps it awake up to `viewMinutes` (120). Its agents ask their person nothing
  first (the `cloud` settings' `approve`, `[]` by default, in place of the computers plugin's;
  publishing an app is always asked). `cloud.destroy`, `cloud.org`, queries `cloudComputer.mine` and
  `cloudComputer.sizes` (each size priced an hour). Hosts are adapters: Compute Engine (`gceHost`:
  managed instance groups as pools, pd-balanced disks, VMs admitted by their Google identity tokens)
  and a local one for development and tests. Metered under `computer` as `cloud/<size>` (VM
  seconds), `cloud/disk` and `cloud/snapshot` (GB-hours).
- **Cloud pools** (plugin `cloudPool`): the pools' VMs, where they connect (the `pool` worker kind),
  and the Actions `cloud` reaches them through: `pool.take`, `pool.serve`, `pool.stop`, `pool.drop`,
  `pool.renew`, and `pool.tick` each minute (pools sized by the hour). Each VM given is leased:
  renewed each minute while its computer uses it, deleted once nobody does. A VM serving a computer
  connects again as itself when its socket drops, until it's told to stop; then, or gone, never
  again. One runtime has both plugins; an app of many orgs runs `cloudPool` once (its directory's
  runtime, needing nothing else) and gives each org's runtime `remotePool(call, org)`, the same
  Actions forwarded there, each org touching only its own VMs.
- **Computer program:** `computer pool --app <url>`, a free VM of an app's pool: it waits to serve a
  computer, mounts its disk, and runs it, connected at the address it's told (its org's). Given the
  app's socket (`wss://…`), its identity is still for the app's https origin. scripts/cloud has a
  Google Cloud project's setup and the pool VMs' startup script.
- **Previews:** what a job serves, at `https://<computer>-preview.<domain>`, carried to the computer
  over its own connection (no inbound network), streamed both ways (`computer.http`). For a space's
  members (a signed cookie, given by the app) or anyone with the link. `computer.preview`,
  `computer.previews`, `computer.unpreview`, and the agents' `preview` tool. Settings
  `computers.previews` `{ domain, key }`. WebSockets aren't carried yet.
- **Apps** (plugin `apps`): what a job serves, published to run on its own at
  `https://<label>.copilotz.app`. The space's folder is archived by its computer
  (`computer.archive`), built (its Dockerfile, else buildpacks) and deployed as a service that
  scales to zero. `app.publish` (and the agents' `publish` tool, always asked), `app.list`,
  `app.redeploy`, `app.remove`; builds and running metered under `app`. Hosts: Cloud Run
  (`cloudRun`) and a local one (`localApps`).
- **Apps' safety:** services and images are named `cz-app-<name>` (an app never replaces another
  service in its project); builds run as `cz-build@<project>` (`buildServiceAccount`), never the
  project's default service account, as they run the app's own Dockerfile. `app.publish`'s `port`
  wins over its job's.
- **Previews' safety:** a preview's `Set-Cookie` loses its `Domain` (no preview sets cookies for the
  domain's other hosts); a request with several `cz_preview` cookies gets in when any is its host's.
- **Jobs** can say their `port` (a preview's) and be kept (`keep`): a kept job runs again when its
  computer wakes.
- **A person's panel** (`computer.work`): `wake` wakes a computer that sleeps (its page opened);
  what only reads (`jobs.list`, `jobs.logs`, `files.list`, `files.read`, `search`) neither wakes it
  nor keeps it awake, so a page left open lets it sleep (`computer.view` keeps it awake while
  viewed, up to the limit). A computer the app makes says what its agents ask about
  (`computer.provision`'s `approve`, kept on it and its desks).
- **On the web** (`copilotz/plugins/compute/web`: `computersWeb`, `cloudWeb`, `appsWeb`):
  - adding a computer is one choice: a cloud computer (its sizes, priced an hour), your own machine,
    or one of yours;
  - a cloud computer shows its state, how long it's been awake and about what that came to; asleep,
    waking it, with honest progress; deleting it, asked first;
  - a job serving a port can be previewed (members, or anyone with the link), opened, copied and
    published as an app (live as it builds), and a space has an Apps tab;
  - jobs can be kept running.
- **Web host:** routes by host (`{ host }` beside `{ path }`); a trusted front (`front`: a secret
  header and the host it forwards) for apps behind a proxy; orgs claim hosts in the directory
  (`orgHost`), resolved at `/__copilotz/hosts/resolve`.
- **Runtime:** `runtime.workers.dispatch(kind, id, workload, body?)`, for host code (a route)
  streaming work to a connected worker.
- **Usage:** `usage.quote` prices quantities as a use would be, without recording one.

## 1.0.0-rc.4 — 2026-10-30

- **Usage: every use has a price.** It's the cost (a margin of 0) unless the app's price book says
  otherwise: rates of its own, or a gross `margin` on the cost (`{ margin: 0.9 }` is ten times the
  cost), from its `since` date on. `markup` is gone: a margin says it. Uses recorded before count at
  their cost, in totals and when re-rated.
- **Usage: by part.** Each record keeps its cost and price by part (input, cache reads, cache
  writes, output, reasoning…) and what caching saved; totals and rollups sum them.
- **Usage: people see prices.** `usage.totals`, `usage.org` and `usage.calls` give people prices
  only; costs (and so margins) only platform staff and the system. Each of `usage.org` and
  `usage.calls` says whether it shows costs (`costs`).
- **Usage page and `/usage`:** spend (the price) everywhere, with caching visible: hit rate, what
  reading and writing the cache was charged, and what it saved, overall and by model; cached tokens
  in the chart and in each call. Platform staff also see cost and gross margin, marked staff-only.
- **Models:** OpenAI-compatible providers' cache reads and writes are read as each reports them
  (DeepSeek's cache hits, Moonshot's cached tokens, OpenRouter's cache writes).

## 1.0.0-rc.3 — 2026-10-30

- **Computers:** connecting one more app (`computer install <app> --code`) no longer stops the
  computer running in the background: it enrolls beside it, then that one starts again with every
  app. Turned away, the background one runs on as it was (before, a code refused while it was
  stopping left it stopped). The state's lock waits a moment for one that's stopping.
- **Computers:** a new app's folder never takes the name of a space folder kept in the root by a
  computer from before apps had folders of their own.
- **Install script:** it always says, last, how the terminal it ran in gets `computer` (new ones
  have it).

## 1.0.0-rc.2 — 2026-10-30

- **Orgs:** an org's socket is in its own address (`/o/<org>/oxian`), beside the shared `/oxian`, so
  a browser that sends no cookies with a WebSocket (Safari) reaches its org. The web host's page
  says which socket to use (`socket`) and its base (`base`).
- **Web:** a person shows as their name, from their profile, not as their id: the viewer has a
  `label` beside its `name`, which the shell's account menu and the chat's greeting use.
- **Computers:** one machine serves many apps, or many orgs of one. Each is a computer of its own
  there, with its own id and secret, all in one program; a state kept before becomes its one
  connection. `computer list` says which and where; `computer disconnect <app-url>` leaves one. An
  org's spaces go in a folder named for the org (`~/Copilotz/acme-studio`, `~/Copilotz/personal`): a
  code made on an org says it (`folder`), and the install lines pass it on (`--folder`).
- **The computer program's release:** each release on GitHub has it, made by the publish workflow on
  a Mac. When the program is the same as the last release's (`source` in its manifest), the release
  has that one's binaries, version and all, so computers don't download what they have.
  `computerDownloads()` serves this Copilotz's own release by default.

## 1.0.0-rc.1 — 2026-10-30

Copilotz 1.0 is a new runtime, written from scratch: one runtime for agents and the apps around
them, on Node, Deno, Bun, Cloudflare Workers and the browser. It's published as `copilotz` on npm
(Node first) and as `@copilotz/copilotz` on JSR.

- **Primitives only:** the runtime knows plugins, collections (JSON Schema, with the MongoDB
  collection API), Actions, Processors, Views, resources and adapters, and never what a plugin is
  for. Everything durable is an event, a document (node), an edge, a vector or a blob, in one store
  with one writer (the owner); executors run plugin code beside it or elsewhere, over Oxian.
- **Plugins, by theme:** models (llm, embeddings, transcription, with the models.dev catalog),
  agents (chat, history, memory, team, skills, routines), access (spaces, identity, Google sign-in,
  connected accounts, the directory of orgs), billing (the usage ledger), compute (computers people
  connect, on macOS, Linux and Windows) and interfaces (the terminal and web shells, the developer
  API, WhatsApp).
- **Stores:** memory, SQLite and PostgreSQL (a server, or PGlite), with the same MongoDB semantics
  and one conformance suite; blobs in the store, in files or in a bucket over HTTP. On PostgreSQL,
  many orgs share a schema, each a tenant, over one pool of connections per process; a tenant's rows
  are copied, exported (as SQL) or dropped on their own.
- **Hosts:** the terminal (Ink) and the web (React 19 in the browser, signed in as a person under
  the access rules, with a design system an app rebrands by one theme resource), and orgs: many orgs
  behind one address, each a runtime of its own, opened when used, and reached by its own address
  too (`/o/<org>`) by what has no browser session: API keys, webhooks, computers. On Node,
  `copilotz/web/node` bundles the browser's code with esbuild and serves the web host, its sockets
  through Oxian's Node adapter, for one runtime or one per org.
- **Entry points:** `copilotz`, `copilotz/stores/*`, `copilotz/blobs/*`, `copilotz/plugins/<theme>`
  with its `web` and `terminal` front ends, `copilotz/web` (with `server`, `tickets`, `theme` and
  `node`), `copilotz/orgs`, `copilotz/terminal`, `copilotz/exporters` and `copilotz/testing`; the
  same names on JSR.
- **Metrics:** the runtime and plugins measure themselves the OpenTelemetry way, exported as OTLP or
  Prometheus text.

1.0 doesn't read 0.x data, and there's no migration: a 1.0 app starts with a new database. Copilotz
0.x lives on the [`v0`](https://github.com/copilotzhq/copilotz/tree/v0) branch, where its releases
and their changelog continue; its last release is 0.90.2.
