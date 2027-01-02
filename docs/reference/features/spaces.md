---
title: "spaces"
description: "Spaces: who reaches what, for every collection that shares its documents."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# spaces

Spaces: who reaches what, for every collection that shares its documents.

```ts
import { spaces } from "pairz/features/spaces";
```

## How it works

- **Spaces** see what the org has (a document of a shared collection says which see it, or the one
  it's in: `in`), and have members: people, or other spaces, each with a role. A space that's a
  member of another draws on it. Everyone has a Personal space (`space.personal`); shared spaces are
  for working with others, and those who manage one rename it (`space.rename`).
- **Invitations:** people join a shared space by accepting an invitation to the email they sign in
  with (`invitation.send`, `invitation.accept`, `invitation.decline`); sending one never says if the
  address has an account. A request someone makes to join is granted (`request.grant`).
- **Agents work where their list says** (`in`: lib/agents.ts): one space, several, or all of them
  and new ones. Who manages every space on it changes it (`seen.set`); who manages one takes out, or
  brings in, an agent the app declares or all spaces have. The app's default agents work everywhere
  until someone says otherwise. Chat asks who works at a place through its `roster` resource
  (`space.roster`): only they answer there, the space's default responder, or the org's, first
  (`space.agent`).
- **Reach:** an actor reaches the spaces they're a member of, and the spaces those draw on, with
  what the roles along the path allow. An agent acting for someone (`actor.for`) reaches what both
  reach. A space with the public as a viewer is read by everyone: the public, and every person,
  contact and agent, member or not (it isn't listed among their spaces).
- **Until a time:** `member.set` with `until` (ISO 8601) gives a membership an end: past it, reach
  ignores it, and a timer removes it (`member.expire`, the system's). Set again without one, it
  lasts.
- **Rules** (the runtime's guard, lib/rules.ts): what the org has is read where a space you're in
  sees it, and worked on where you may write in one; it's made, taken away, and shown to others
  (`seen.set`) by who may in every space that sees it: what all spaces see (`*`), by who runs the
  org. A document shared on its own is reached through its own members. A query naming a space it
  reaches is sent to the store as it is.
- **Where an agent's work goes**: it reads only what both its destination and its asker reach (a
  space and what it draws on; a chat shared with a contact, and what its space lets contacts read;
  its person's own Personal space, all they reach), so its answer there shows nobody what they
  couldn't see. Writing anywhere whose readers don't all reach that is a share: refused
  (`needs_approval`) until its person says yes. In front of a contact, trusted code goes beyond its
  caller only for an Action a contact may call: a contact can't steer an agent's tools past what
  everyone in the conversation may do (refused, it "goes beyond what everyone in this conversation
  may see"). An agent's turn is a Processor, so its tools run in a Processor's job: what the app's
  own rules do on their own when an event comes (moving a contact's chat to people on an agent's
  reply) is a Processor that declares a grant (`as`), acting for nobody, which this doesn't ask
  about; every other Processor runs as the event's actor, as the agent's tools do. An agent's
  messages say which other spaces its work read (`drew`), on the record, never a gate.
- **People by name:** each person's profile (collection `profile`: their name and picture, as
  sign-in verified them, kept as it changes), which anyone in the org reads; wherever an id would
  show, the name does (`nameOf`, `withNames` in the contract).
- **Where you are:** with the chat feature, agents are told the space a conversation is in, its
  members and what it draws on (`where` context), and each turn, the other spaces they can read for
  their person (`elsewhere` context), to look in when what they need isn't here.

- **The app's own spaces** (the `spaces` resource, by id: a name and its agents) are made and kept
  by the system when something needs them (`space.keep`), owned by no person; people neither rename
  them nor take their agents out.
- **The org's people** (`org.*`): everyone in the org has a role there (owner, admin, finance,
  member, guest; see lib/reach.ts), and nobody is in it until they're let in. With the directory, an
  org's maker owns it. An app serving one org names its people in the `orgPeople` resource, by id or
  the email they sign in with, each with the role they join with (`{ "ana@example.com": "owner" }`):
  they're let in as they're made or sign in, and keep a role they have (`org.role` changes it).

Collections opt in through the `shared` resource:

```ts
resources: {
  shared: {
    note: {
      list: true;
    }
  }
} // who sees each: `in`, a list of spaces
resources: {
  shared: {
    comment: {
      part: "note";
    }
  }
} // part of one: goes with it
resources: {
  shared: {
    desk: {}
  }
} // each in one space: `in`, a space's id
resources: {
  roles: {
    commenter: ["read"];
  }
} // more roles, as verbs
```

## What it keeps

It keeps 6 collections, each on the record: every change to one is an event.

| Collection   | Kept as   | Fields                                                   |
| ------------ | --------- | -------------------------------------------------------- |
| `invitation` | documents | `at`, `by`, `email`, `name`, `role`, `space`             |
| `member`     | documents | `contacts`, `member`, `on`, `role`, `space`, `until`     |
| `org`        | documents | `agent`                                                  |
| `profile`    | documents | `at`, `name`, `picture`                                  |
| `request`    | documents | `at`, `by`, `member`, `reason`, `space`                  |
| `space`      | documents | `agent`, `archived`, `declared`, `kind`, `name`, `owner` |

Its named queries read for callers, as the rules let them:

| Query              | Who outside runs it                            |
| ------------------ | ---------------------------------------------- |
| `invitation.mine`  | people, agents for a person, keys and routines |
| `member.counts`    | people, agents for a person, keys and routines |
| `member.who`       | people, agents for a person, keys and routines |
| `profile.names`    | people, agents for a person, keys and routines |
| `profile.pictures` | people, agents for a person, keys and routines |
| `request.open`     | people, agents for a person, keys and routines |
| `space.handoffs`   | people, agents for a person, keys and routines |
| `space.reached`    | people, agents for a person, keys and routines |
| `space.seeing`     | people, agents for a person, keys and routines |

## What it lets callers do

Of its 33 Actions, people may call 24; agents may call 10; contacts and someone signed out may call
none.

| Action               | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                                                               |
| -------------------- | ------ | ----- | ------- | ------ | --- | ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `invitation.accept`  | yes    | no    | no      | no     | no  | no      | Joins the space an invitation to your email is for.                                                                        |
| `invitation.decline` | yes    | no    | no      | no     | no  | no      | Turns down an invitation to your email; a space's managers take one back.                                                  |
| `invitation.send`    | yes    | no    | no      | no     | no  | no      | Invites someone into a shared space by email, with a role; they join once they accept.                                     |
| `member.remove`      | yes    | no    | no      | no     | no  | no      | Removes someone from a space.                                                                                              |
| `member.set`         | yes    | no    | no      | no     | no  | no      | Makes someone a member of a space, with a role, until a time if said.                                                      |
| `org.invite`         | yes    | no    | no      | no     | no  | no      | Invites someone to the org by email, with a role; they join when they accept.                                              |
| `org.invites`        | yes    | yes   | no      | no     | yes | yes     | The org's invitations waiting to be accepted.                                                                              |
| `org.me`             | yes    | yes   | no      | no     | yes | yes     | Your standing in the org: your role, whether you're platform staff, and the org (in an app serving many).                  |
| `org.people`         | yes    | yes   | no      | no     | yes | yes     | Who's in the org, with their roles, names and emails: for its members.                                                     |
| `org.remove`         | yes    | no    | no      | no     | no  | no      | Takes someone out of the org: their memberships end, and the shared spaces only they managed go to `to` (you, by default). |
| `org.rename`         | yes    | no    | no      | no     | no  | no      | Renames the org: its owners'.                                                                                              |
| `org.role`           | yes    | no    | no      | no     | no  | no      | Changes someone's role in the org.                                                                                         |
| `org.uninvite`       | yes    | no    | no      | no     | no  | no      | Takes back an invitation to the org.                                                                                       |
| `request.deny`       | yes    | no    | no      | no     | no  | no      | Turns a request down.                                                                                                      |
| `request.grant`      | yes    | no    | no      | no     | no  | no      | Lets in whoever a request is for, with a role (viewer by default).                                                         |
| `seen.count`         | yes    | yes   | no      | no     | yes | yes     | How many people would see something seen by these spaces, and how many are guests.                                         |
| `seen.set`           | yes    | yes   | no      | no     | yes | yes     | Say which spaces see something: a list of spaces, or all of them.                                                          |
| `space.agent`        | yes    | yes   | no      | no     | yes | yes     | Sets the default responder of a space, or the org's (`*`): an agent, or none.                                              |
| `space.archive`      | yes    | yes   | no      | no     | yes | yes     | Archives a space you manage, or brings it back.                                                                            |
| `space.can`          | yes    | yes   | no      | no     | yes | yes     | Whether you may read, write in or manage a space.                                                                          |
| `space.create`       | yes    | no    | no      | no     | no  | no      | Makes a space (a shared one, an org…); its maker manages it.                                                               |
| `space.leave`        | yes    | no    | no      | no     | no  | no      | Leaves a shared space you're in.                                                                                           |
| `space.personal`     | yes    | yes   | no      | no     | yes | yes     | Your Personal space, where what you make alone lives.                                                                      |
| `space.rename`       | yes    | yes   | no      | no     | yes | yes     | Renames a space you manage.                                                                                                |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `member.expire`, `member.upgradeAgents`, `org.join`, `org.seats`,
`org.summary`, `space.agents`, `space.keep`, `space.roster` and `space.several`: its features, its
schedules and the system.

| Action the app calls   | What it does                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------- |
| `member.expire`        | Ends a membership whose time is up.                                                    |
| `member.upgradeAgents` | Makes each agent's list of where it works from its memberships, which go.              |
| `org.join`             | Lets someone into the org, with a role the first time (member by default): the host's. |
| `org.seats`            | How many people count as the org's seats: everyone but its guests.                     |
| `org.summary`          | How big the org is: its people and spaces, for the platform console.                   |
| `space.agents`         | Where every agent works, and in which of these spaces.                                 |
| `space.keep`           | Makes or keeps a space the app declares, as declared.                                  |
| `space.roster`         | Who's in a space: its agents, its default responder, and its people.                   |
| `space.several`        | Whether the org has more than one shared space in use.                                 |

What each Action takes (`features.json` has each whole schema):

| Action                 | Required                   | Optional                  |
| ---------------------- | -------------------------- | ------------------------- |
| `invitation.accept`    | `invitation`               |                           |
| `invitation.decline`   | `invitation`               |                           |
| `invitation.send`      | `email`, `space`           | `role`                    |
| `member.expire`        | `member`, `space`, `until` |                           |
| `member.remove`        | `member`, `space`          | `on`                      |
| `member.set`           | `member`, `role`, `space`  | `contacts`, `on`, `until` |
| `member.upgradeAgents` | nothing                    |                           |
| `org.invite`           | `email`                    | `role`                    |
| `org.invites`          | nothing                    |                           |
| `org.join`             | `person`                   | `role`                    |
| `org.me`               | nothing                    |                           |
| `org.people`           | nothing                    |                           |
| `org.remove`           | `person`                   | `to`                      |
| `org.rename`           | `name`                     |                           |
| `org.role`             | `person`, `role`           |                           |
| `org.seats`            | nothing                    |                           |
| `org.summary`          | nothing                    |                           |
| `org.uninvite`         | `email`                    |                           |
| `request.deny`         | `id`                       |                           |
| `request.grant`        | `id`                       | `role`                    |
| `seen.count`           | `in`                       |                           |
| `seen.set`             | `on`, `id`, `in`           |                           |
| `space.agent`          | `space`                    | `agent`                   |
| `space.agents`         | `spaces`                   |                           |
| `space.archive`        | `archived`, `space`        |                           |
| `space.can`            | `space`, `verb`            |                           |
| `space.create`         | `name`                     | `id`, `kind`              |
| `space.keep`           | `id`                       |                           |
| `space.leave`          | `space`                    |                           |
| `space.personal`       | nothing                    |                           |
| `space.rename`         | `name`, `space`            |                           |
| `space.roster`         | `space`                    |                           |
| `space.several`        | nothing                    |                           |

Agents act through its tool, as whoever they work for:

| Tool             | What it does                                                                             | Calls | Offered to                          |
| ---------------- | ---------------------------------------------------------------------------------------- | ----- | ----------------------------------- |
| `request_access` | Ask the managers of a space you can't see to let the person you work for in, saying why. |       | every agent, where its `offer` says |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It also adds rules every read and write keeps to (`guard`) and carries what a job read to what it
writes (`labels`).

## Where it shows

Its Views show to the model.

- **To the model:** `context:elsewhere`, `context:where`.
- **Agents' tools:** `request_access`.
- **Front ends:** [`spaces-terminal`](spaces-terminal.md) and [`spaces-web`](spaces-web.md).
- **What it adds to resources:** `context` (`elsewhere`, `where`), `names` (`people`), `roster`
  (`spaces`), `usageNames` (`space`).

## What it needs

Nothing to set. It reads `agents`, `directory`, `names`, `org`, `orgPeople`, `roles`, `shared` and
`spaces`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`identity`](identity.md): add it too.

It ships with `pairz@1.0.0-rc.136`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `spaces.orgPeople` runs on `credential.created` or `person.created`.
- `spaces.profile` runs on `person.created` or `person.updated`.

## Listing

It keeps every listing rule.
