---
title: "directory"
description: "The directory, for apps that serve many orgs behind one address: who signs in, the orgs each belongs to, invitations, where each org lives and the hosts it claims."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# directory

The directory, for apps that serve many orgs behind one address: who signs in, the orgs each belongs
to, invitations, where each org lives and the hosts it claims.

```ts
import { directory } from "@pairz/directory";
```

## How it works

Each org's runtime gets `directory.member(dir, org)`, with the org as `org.info` says it.

## What it keeps

It keeps 6 collections, each on the record: every change to one is an event.

| Collection   | Kept as   | Fields                                                                                  |
| ------------ | --------- | --------------------------------------------------------------------------------------- |
| `creditCode` | documents | `amount`, `expires`, `until`, `note`, `by`, `at`, `org`, `person`, `claimed`, `revoked` |
| `invite`     | documents | `org`, `email`, `role`, `by`, `from`, `at`                                              |
| `membership` | documents | `org`, `person`, `role`, `entered`, `at`                                                |
| `org`        | documents | `name`, `kind`, `by`, `placement`, `suspended`, `summary`, `at`                         |
| `orgHost`    | documents | `org`, `target`, `preview`, `at`                                                        |
| `staff`      | documents | `at`                                                                                    |

Its named queries read for callers, as the rules let them:

| Query             | Who outside runs it |
| ----------------- | ------------------- |
| `org.info`        | the app's code      |
| `orgHost.resolve` | the app's code      |

## What it lets callers do

Only the app's own code calls its 22 Actions, `code.claim`, `code.create`, `code.list`,
`code.revoke`, `host.claim`, `host.free`, `host.release`, `invite.answer`, `invite.cancel`,
`invite.mine`, `invite.org`, `invite.send`, `org.create`, `org.delete`, `org.enter`, `org.leave`,
`org.list`, `org.mine`, `org.place`, `org.rename`, `org.report` and `org.suspend`: its features, its
schedules and the system. Nobody outside does.

| Action the app calls | What it does                                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `code.claim`         | Claims a gift code for an org.                                                                                                                           |
| `code.create`        | Makes a gift code of credits; it's shown this once.                                                                                                      |
| `code.list`          | Gift codes, newest first.                                                                                                                                |
| `code.revoke`        | Takes back a gift code nobody has claimed.                                                                                                               |
| `host.claim`         | Makes a host an org's (its requests go to the org's routes, or to a target).                                                                             |
| `host.free`          | Whether an org may claim a host: nobody's, or its own already.                                                                                           |
| `host.release`       | A host is no longer an org's.                                                                                                                            |
| `invite.answer`      | Accepts or declines an invitation, for the person whose email it's to.                                                                                   |
| `invite.cancel`      | Takes back an org's invitation.                                                                                                                          |
| `invite.mine`        | The invitations waiting for an email, with their orgs' names.                                                                                            |
| `invite.org`         | The invitations an org has waiting.                                                                                                                      |
| `invite.send`        | Invites an email to an org, with a role.                                                                                                                 |
| `org.create`         | Makes an org (personal or a team's); its maker belongs as its owner.                                                                                     |
| `org.delete`         | Forgets an org: it, who belonged, its invitations and hosts (its rows are dropped apart).                                                                |
| `org.enter`          | Whether someone may go into an org, and how: the role they join with, whether as staff (asked for, or staff who don't belong to it), and where it lives. |
| `org.leave`          | Someone no longer belongs to an org.                                                                                                                     |
| `org.list`           | Every org, newest first, with what each last reported: for staff's console.                                                                              |
| `org.mine`           | The orgs someone belongs to, the one they were in last first, and if they're staff.                                                                      |
| `org.place`          | Says where an org's rows now live (after they were moved there).                                                                                         |
| `org.rename`         | Renames an org.                                                                                                                                          |
| `org.report`         | Keeps what an org last reported of itself, for the console.                                                                                              |
| `org.suspend`        | Suspends an org (nobody but staff goes in) or lifts it.                                                                                                  |

What each Action takes (`features.json` has each whole schema):

| Action          | Required                              | Optional                     |
| --------------- | ------------------------------------- | ---------------------------- |
| `code.claim`    | `code`, `org`, `person`               |                              |
| `code.create`   | `amount`, `by`                        | `expires`, `until`, `note`   |
| `code.list`     | nothing                               |                              |
| `code.revoke`   | `id`                                  |                              |
| `host.claim`    | `org`, `host`                         | `target`, `preview`          |
| `host.free`     | `org`, `host`                         |                              |
| `host.release`  | `org`, `host`                         |                              |
| `invite.answer` | `invite`, `person`, `email`, `accept` |                              |
| `invite.cancel` | `org`, `email`                        |                              |
| `invite.mine`   | `email`                               |                              |
| `invite.org`    | `org`                                 |                              |
| `invite.send`   | `org`, `email`, `role`, `by`          | `from`                       |
| `org.create`    | `name`, `by`                          | `kind`, `id`                 |
| `org.delete`    | `org`                                 |                              |
| `org.enter`     | `org`, `person`                       | `email`, `staff`             |
| `org.leave`     | `org`, `person`                       |                              |
| `org.list`      |                                       | `limit`, `skip`              |
| `org.mine`      | `person`                              | `email`                      |
| `org.place`     | `org`, `placement`                    |                              |
| `org.rename`    | `org`, `name`                         |                              |
| `org.report`    | `org`                                 | `people`, `spaces`, `active` |
| `org.suspend`   | `org`, `suspended`                    |                              |

It answers 15 routes over HTTP:

| Method    | Path                        |
| --------- | --------------------------- |
| ANY       | `*://*:*/*`                 |
| ANY       | `/*`                        |
| GET       | `/__copilotz/hosts/resolve` |
| GET       | `/__pairz/hosts/resolve`    |
| GET, POST | `/console/codes`            |
| POST      | `/console/codes/revoke`     |
| GET       | `/console/orgs`             |
| GET, POST | `/console/orgs/:org`        |
| GET, POST | `/console/orgs/:org/:what`  |
| ANY       | `/o/:org`                   |
| ANY       | `/o/:org/*`                 |
| GET, POST | `/orgs`                     |
| POST      | `/orgs/enter`               |
| POST      | `/orgs/invites/answer`      |
| POST      | `/signout`                  |

## Where it shows

It has no Views of its own: its front ends show it, [`directory-web`](directory-web.md).

- **What it adds to resources:** `cookies` (`names`).

## What it needs

You set it in `resources.directory`.

| Setting                | Type         | Required | What it is                                                                                                                                                          |
| ---------------------- | ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `directory.pool`       | `string`     | no       | The schema new orgs share (`"orgs"` unless said): a big org is placed apart by changing its placement.                                                              |
| `directory.staff`      | `string[]`   | no       | The emails of platform staff to start with.                                                                                                                         |
| `directory.orgs`       | `Runtimes`   | no       | The orgs' runtimes (`runtimes(open)`), each opened with the org's own store and features, and `directory.member(dir, org)`: the directory's routes forward to them. |
| `directory.lobby`      | `object`     | no       | What answers someone signed in nowhere, the sign-in page: a runtime with the page (`webPage`), or any fetch handler; without one, they're told to sign in (401).    |
| `directory.operations` | `Operations` | no       | What staff may do to an org's rows: move them to another placement, export them, drop them.                                                                         |

It also reads `caller`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`identity`](identity.md): add it too.

It ships in a package of its own, `@pairz/directory@1.0.0-rc.96`, for `pairz` `1.0.0-rc.96`: install
it beside `pairz`.

## Listing

It breaks 15 listing rules as it is:

- Route "_://_:_/_" takes whole hosts, not paths under /directory.
- Route "/*" isn't under /directory.
- Route "/__copilotz/hosts/resolve" isn't under /directory.
- Route "/__pairz/hosts/resolve" isn't under /directory.
- Route "/console/codes" isn't under /directory.
- Route "/console/codes/revoke" isn't under /directory.
- Route "/console/orgs" isn't under /directory.
- Route "/console/orgs/:org" isn't under /directory.
- Route "/console/orgs/:org/:what" isn't under /directory.
- Route "/o/:org" isn't under /directory.
- Route "/o/:org/*" isn't under /directory.
- Route "/orgs" isn't under /directory.
- Route "/orgs/enter" isn't under /directory.
- Route "/orgs/invites/answer" isn't under /directory.
- Route "/signout" isn't under /directory.
