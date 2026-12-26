---
title: "Features"
description: "Every feature Pairz exports: what it keeps, who may call what, where it shows, what it needs."
section: "Reference"
order: 2
---

<!-- Made by scripts/describe.ts from the features themselves: run it again rather than edit this page. -->

# Features

Each page here is read from the feature itself, so it says what the code does. `features.json` has
the same, as data.

## In `pairz`

- [`accounts`](features/accounts.md): Connected accounts: a person connects an outside account once,
  and agents working for them use it.
- [`accounts-web`](features/accounts-web.md): Connected accounts' web front end, for the browser.
- [`api`](features/api.md): Developer keys: what code calls the app with, as someone, over the
  runtime's REST API (`/api/`) or its socket (`/connect`): `Authorization: Bearer <key>`.
- [`api-web`](features/api-web.md): The developer API's web front end, for the browser.
- [`chat`](features/chat.md): Chat: threads where people and agents talk.
- [`chat-channels`](features/chat-channels.md): Channels, ready made: a feature for the page that
  shows a space's threads as channels (Slack-like) instead of chats (ChatGPT-like).
- [`chat-channels-pt-br`](features/chat-channels-pt-br.md): Channels' words in Brazilian Portuguese:
  after `ptBR` and `chatChannels`, it has the last word.
- [`chat-terminal`](features/chat-terminal.md): Chat's terminal front end, for the process that
  draws the terminal.
- [`chat-web`](features/chat-web.md): Chat's web front end, for the browser: home (a new chat), how
  a chat looks with what agents are writing right now, a message and its files, where you type, and
  at the top of the sidebar, starting one.
- [`computers`](features/computers.md): Computers: people connect a machine (the computer program,
  run once, with a one-time code) to a space, and the agents of that space's conversations work on
  it.
- [`computers-terminal`](features/computers-terminal.md): Computers' terminal front end:
  `/computers` and `/computer`.
- [`computers-web`](features/computers-web.md): Computers' web front end, for the browser.
- [`contacts`](features/contacts.md): Contacts: people outside the org who talk to its agents, such
  as a WhatsApp customer writing to a business's number.
- [`contacts-web`](features/contacts-web.md): Contacts on the web: their names, wherever a page
  shows who wrote (spaces' `names` resource, for the browser): "Ana", not "someone".
- [`dev-sign-in`](features/dev-sign-in.md): Dev sign-in: people sign in by the name they type, from
  this machine only, for trying an app out (with the identity feature).
- [`email`](features/email.md): Email: the app's port for sending it.
- [`email-sign-in`](features/email-sign-in.md): Email sign-in: people make an account, sign in and
  set a new password with their email address, or a code sent to it (with identity and `email`).
- [`google-sign-in`](features/google-sign-in.md): Google sign-in: `google.sign-in` turns a Google ID
  token into a person and a session (with the identity feature).
- [`history`](features/history.md): Summarizes each thread's older messages as they leave its tail,
  and sends agents the outline and the recent messages whole (it replaces chat's `history` View).
- [`identity`](features/identity.md): Identity: who people are and what proves it.
- [`maintenance`](features/maintenance.md): Maintenance: HTTP endpoints for an app's operators, for
  when they can't reach its database themselves (a client's network that keeps their database user
  out).
- [`mcp`](features/mcp.md): MCP: models outside the app (ChatGPT, Claude, any MCP client) call the
  app's tools.
- [`mcpClient`](features/mcpClient.md): MCP client: integrations, outside MCP servers people install
  and connect at runtime, whose tools agents use.
- [`mcpClient-web`](features/mcpClient-web.md): MCP client's web front end, for the browser.
- [`memory`](features/memory.md): Memory: what agents know across conversations.
- [`memory-extraction`](features/memory-extraction.md): Memories that arrive on their own: the
  extractor model reads every few messages, and what a conversation said before going quiet.
- [`memory-terminal`](features/memory-terminal.md): Memory's terminal front end: how a memory looks
  there, and `/memories`.
- [`memory-web`](features/memory-web.md): Memory's web front end, for the browser: what agents
  remember (the `memories` View, as the terminal's `/memories` lists it: ★ for core memories, always
  in mind).
- [`models`](features/models.md): Models: talking to models, one way for every kind.
- [`openapi`](features/openapi.md): OpenAPI: an HTTP API's operations as Actions and as tools for
  agents, made from its OpenAPI 3 spec.
- [`password-sign-in`](features/password-sign-in.md): Password sign-in: people sign in by an
  identifier (a username, a badge number, a CPF) and a password, with the identity feature.
- [`push`](features/push.md): Push notifications (Web Push): the app reaches a person on their
  devices when something waits on them, the app closed or out of sight.
- [`push-web`](features/push-web.md): Push notifications' web front end, for the browser:
  Notifications (`/notifications`), in the person's menu, where they turn them on for this device
  and off for any of theirs.
- [`routines`](features/routines.md): Routines: something done by itself in a space, on a schedule
  or when something happens there ("every weekday at 9:00, ask @researcher for the news on X"; "when
  a card is done, ask @writer for a summary").
- [`routines-web`](features/routines-web.md): Routines' web front end, for the browser.
- [`skills`](features/skills.md): Skills: know-how an agent reads only when it needs it.
- [`skills-web`](features/skills-web.md): Skills' web front end, for the browser.
- [`spaces`](features/spaces.md): Spaces: who reaches what, for every collection that shares its
  documents.
- [`spaces-terminal`](features/spaces-terminal.md): Spaces' terminal front end.
- [`spaces-web`](features/spaces-web.md): Spaces' web front end.
- [`terminal`](features/terminal.md): The terminal feature: a command line's data, built from the
  same primitives as everything else, which every process has.
- [`terminal-shell`](features/terminal-shell.md): The terminal's front end, for the process that
  draws: the `shell` View (what's open, the scrollback, where you type), where you type's prompt,
  and the View any kind without its own falls back to.
- [`usage`](features/usage.md): What was used, what it cost, and what to charge for it: rating,
  totals, rollups and corrections.
- [`usage-terminal`](features/usage-terminal.md): Usage's terminal front end: how totals look there,
  and `/usage`.
- [`usage-web`](features/usage-web.md): Usage's web front end: where the app serves many orgs, the
  org page's Usage section (the web shell's `orgSettings`).
- [`voice`](features/voice.md): Voice: people call the app's phone number and talk to its agents,
  through Twilio's ConversationRelay (Twilio hears them and speaks for the agent; the app gets and
  sends text).
- [`web-lines`](features/web-lines.md): Web lines: sites the app declares (`resources.web.<name>`),
  where anyone with a browser talks to the site's agent as a visitor, in a chat of their own.
- [`web-page`](features/web-page.md): The page: the app's code, its files, its manifest and worker,
  and the page itself.
- [`web-shell`](features/web-shell.md): The web shell: the web's root View, which the web host
  observes for the address it's at.
- [`webTools`](features/webTools.md): Web tools: agents that search the web and read a page, without
  a computer.
- [`whatsapp`](features/whatsapp.md): WhatsApp: people talk to their agents from WhatsApp, through
  Meta's Cloud API.
- [`whatsapp-web`](features/whatsapp-web.md): WhatsApp's web front end, for the browser.

## In packages of their own

- [`boards`](features/boards.md): Boards: kanban boards in a space, for people and agents, the
  team's operational source of truth: one real outcome per card, with its owner, what done looks
  like, an honest column, and any blocker. In `@pairz/work`.
- [`boards-web`](features/boards-web.md): Boards' web front end, for the browser. In `@pairz/work`.
- [`column-actions`](features/column-actions.md): Column actions: what happens when a card enters a
  board's column. In `@pairz/work`.
- [`column-actions-web`](features/column-actions-web.md): Column actions' web front end: "When a
  card enters", in each column's menu (boards' `boardColumnItems`), and a mark on a column that has
  an action, which opens the same. In `@pairz/work`.
- [`credits`](features/credits.md): Credits: what an org has to spend, and the check that stops it
  at its limit. In `@pairz/billing`.
- [`credits-web`](features/credits-web.md): Credits' web front end: the org page's Billing section
  (the web shell's `orgSettings`). In `@pairz/billing`.
- [`directory`](features/directory.md): The directory (`@pairz/directory`), for apps that serve many
  orgs behind one address (see design/tenancy.md): a runtime of its own, beside identity and the
  ways to sign in, in front of every org's. In `@pairz/directory`.
- [`directory-member`](features/directory-member.md): What an org's runtime is given of the
  directory: `dir`, the directory's runtime, and the org. In `@pairz/directory`.
- [`directory-web`](features/directory-web.md): The directory's web front end, for apps that serve
  many orgs behind one address: it fills the web shell's `orgs` slot, and draws the org's pages. In
  `@pairz/directory`.
- [`documents`](features/documents.md): Documents: shared Markdown in a space, for people and
  agents: the canonical artifact of the thing being made, and its working memory. In `@pairz/work`.
- [`documents-web`](features/documents-web.md): Documents' web front end, for the browser. In
  `@pairz/work`.
- [`plugins`](features/plugins.md): Plugins: skills, agents, integrations, boards and routines that
  go together, installed in a space in one step, and what using them costs. In `@pairz/plugins`.
- [`plugins-pt-br`](features/plugins-pt-br.md): Plugins' words in Brazilian Portuguese (`plugins.*`.
  In `@pairz/plugins`.
- [`plugins-web`](features/plugins-web.md): Plugins' web front end, for the browser: a space's
  Plugins (spaces' `spaceTabs`), with its skills and integrations as sections, which their own
  features put there (`under: "plugins"`). In `@pairz/plugins`.
- [`stripe`](features/stripe.md): Stripe: one way an org pays for `credits`, through Stripe's
  Checkout and customer portal. In `@pairz/billing`.
- [`stripe-payouts`](features/stripe-payouts.md): Paying partners with Stripe's Global Payouts: a
  `payouts` adapter, `stripe`, for the directory (`@pairz/directory`), which works out what each
  partner is owed and sends it once staff approve it. In `@pairz/billing`.
- [`stripe-webhook`](features/stripe-webhook.md): Stripe's webhook, `POST /__stripe/<seller>`, where
  the app's accounts send their events: in the runtime of the app's one address (the directory's,
  with many orgs), beside the `stripe` resource. In `@pairz/billing`.
- [`team`](features/team.md): Team: agents people make, beside those the app declares in code. In
  `@pairz/team`.
- [`team-web`](features/team-web.md): Team's web front end, for the browser: making and changing
  agents. In `@pairz/team`.
- [`tiers`](features/tiers.md): Tiers: how hard an app's agents think, chosen by budget rather than
  model by model. In `@pairz/team`.
- [`tiers-web`](features/tiers-web.md): Tiers' web front end, for the browser. In `@pairz/team`.
- [`work-pt-br`](features/work-pt-br.md): Work's words in Brazilian Portuguese (boards', column
  actions' and documents', `boards.*`, `columnActions.*` and `documents.*`. In `@pairz/work`.
