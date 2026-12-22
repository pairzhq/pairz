---
title: "directory"
description: "The directory (`@pairz/directory`), for apps that serve many orgs behind one address (see design/tenancy.md): a runtime of its own, beside identity and the ways to sign in, in front of every org's."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# directory

The directory (`@pairz/directory`), for apps that serve many orgs behind one address (see
design/tenancy.md): a runtime of its own, beside identity and the ways to sign in, in front of every
org's.

```ts
import { directory } from "@pairz/directory";
```

## How it works

It knows who signs in (the identity feature's people, by their sign-in method), which orgs each
belongs to, invitations to orgs by email, where each org lives, the hosts orgs claimed (a custom
domain, an app's; or a name, a first label on every domain: a published app's, a preview's;
`orgHost.resolve` says whose), and platform staff. An org's own data (its people's roles, spaces,
conversations) lives in the org: each is a runtime of its own, opened on its first use and closed
when idle (the app's `runtimes(open)`, in `directory.orgs`), with `directoryMember(dir, org)` among
its features.

Its runtime is the app's `fetch`: its routes answer what's the directory's, and hand everything
else, untouched, to the org's runtime:

- `/o/<org>/…`: that org, by its address (its page's `/connect` and socket, its API, its webhooks,
  its computers);
- anything else: the org the browser is in (its `org` cookie), going in first when a page needs it
  to; for someone signed in nowhere, the lobby (`directory.lobby`: the sign-in page);
- a host an org claimed (with the app's own named, `hosts`): that org's routes by host alone;
  `GET /__pairz/hosts/resolve` says whose a host is, for the app's front.

Its own: `GET /orgs`, `POST /orgs`, `POST /orgs/enter`, `POST
/orgs/invites/answer`, `POST /signout`
out of every org, and staff's download of an org's rows, `GET
/console/orgs/<id>/export`. Staff's
console calls the rest as the staff member, over the directory's REST API (`org.list`,
`org.suspend`, `org.rename`, `org.place`, `org.delete`, `code.list`, `code.create`, `code.revoke`:
see lib/staff.ts). People sign in at the directory, with its features' routes (`/signin/google`,
`/signin/dev`); its session is identity's, in the `dir` cookie (`__Host-dir` wherever it's Secure);
which org a browser is in, `org`; each org's session, `s_<org>`. Today's names, so nobody signs in
again.

```ts
import { identity } from "pairz/features/identity";
import { googleSignIn } from "pairz/features/google-sign-in";
import { directory, directoryMember } from "@pairz/directory";

const dir = await createRuntime({
  store,
  features: [
    identity,
    googleSignIn,
    directory,
    defineFeature({
      name: "d",
      resources: {
        directory: { staff: ["you@example.com"], orgs, lobby },
        hosts: { "app.example.com": true },
      },
    }),
  ],
});
const orgs = runtimes(async (id) => {
  const org = await dir.query("org.info", { org: id });
  return org &&
    await createRuntime({ store: storeOf(org), features: [...app, directoryMember(dir, org)] });
});
Deno.serve(dir.fetch);
```

## What it keeps

It keeps 6 collections, each on the record: every change to one is an event.

| Collection   | Kept as   | Fields                                                                                  |
| ------------ | --------- | --------------------------------------------------------------------------------------- |
| `creditCode` | documents | `amount`, `at`, `by`, `claimed`, `expires`, `note`, `org`, `person`, `revoked`, `until` |
| `invite`     | documents | `at`, `by`, `email`, `from`, `org`, `role`                                              |
| `membership` | documents | `at`, `entered`, `org`, `person`, `role`                                                |
| `org`        | documents | `at`, `by`, `kind`, `name`, `placement`, `summary`, `suspended`                         |
| `orgHost`    | documents | `at`, `org`, `preview`, `target`                                                        |
| `staff`      | documents | `at`                                                                                    |

Its named queries read for callers, as the rules let them:

| Query             | Who outside runs it |
| ----------------- | ------------------- |
| `org.info`        | the app's code      |
| `orgHost.resolve` | the app's code      |

## What it lets callers do

Of its 22 Actions, people may call 8; agents, contacts and someone signed out may call none.

| Action        | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                              |
| ------------- | ------ | ----- | ------- | ------ | --- | ------- | ----------------------------------------------------------------------------------------- |
| `code.create` | yes    | no    | no      | no     | no  | no      | Makes a gift code of credits; it's shown this once.                                       |
| `code.list`   | yes    | no    | no      | no     | no  | no      | Gift codes, newest first.                                                                 |
| `code.revoke` | yes    | no    | no      | no     | no  | no      | Takes back a gift code nobody has claimed.                                                |
| `org.delete`  | yes    | no    | no      | no     | no  | no      | Forgets an org: it, who belonged, its invitations and hosts (its rows are dropped apart). |
| `org.list`    | yes    | no    | no      | no     | no  | no      | Every org, newest first, with what each last reported: for staff's console.               |
| `org.place`   | yes    | no    | no      | no     | no  | no      | Says where an org's rows now live (after they were moved there).                          |
| `org.rename`  | yes    | no    | no      | no     | no  | no      | Renames an org.                                                                           |
| `org.suspend` | yes    | no    | no      | no     | no  | no      | Suspends an org (nobody but staff goes in) or lifts it.                                   |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `code.claim`, `host.claim`, `host.free`, `host.release`,
`invite.answer`, `invite.cancel`, `invite.mine`, `invite.org`, `invite.send`, `org.create`,
`org.enter`, `org.leave`, `org.mine` and `org.report`: its features, its schedules and the system.

| Action the app calls | What it does                                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `code.claim`         | Claims a gift code for an org.                                                                                                                           |
| `host.claim`         | Makes a host an org's (its requests go to the org's routes, or to a target).                                                                             |
| `host.free`          | Whether an org may claim a host: nobody's, or its own already.                                                                                           |
| `host.release`       | A host is no longer an org's.                                                                                                                            |
| `invite.answer`      | Accepts or declines an invitation, for the person whose email it's to.                                                                                   |
| `invite.cancel`      | Takes back an org's invitation.                                                                                                                          |
| `invite.mine`        | The invitations waiting for an email, with their orgs' names.                                                                                            |
| `invite.org`         | The invitations an org has waiting.                                                                                                                      |
| `invite.send`        | Invites an email to an org, with a role.                                                                                                                 |
| `org.create`         | Makes an org (personal or a team's); its maker belongs as its owner.                                                                                     |
| `org.enter`          | Whether someone may go into an org, and how: the role they join with, whether as staff (asked for, or staff who don't belong to it), and where it lives. |
| `org.leave`          | Someone no longer belongs to an org.                                                                                                                     |
| `org.mine`           | The orgs someone belongs to, the one they were in last first, and if they're staff.                                                                      |
| `org.report`         | Keeps what an org last reported of itself, for the console.                                                                                              |

What each Action takes (`features.json` has each whole schema):

| Action          | Required                              | Optional                     |
| --------------- | ------------------------------------- | ---------------------------- |
| `code.claim`    | `code`, `org`, `person`               |                              |
| `code.create`   | `amount`, `by`                        | `expires`, `note`, `until`   |
| `code.list`     | nothing                               |                              |
| `code.revoke`   | `id`                                  |                              |
| `host.claim`    | `host`, `org`                         | `preview`, `target`          |
| `host.free`     | `host`, `org`                         |                              |
| `host.release`  | `host`, `org`                         |                              |
| `invite.answer` | `accept`, `email`, `invite`, `person` |                              |
| `invite.cancel` | `email`, `org`                        |                              |
| `invite.mine`   | `email`                               |                              |
| `invite.org`    | `org`                                 |                              |
| `invite.send`   | `by`, `email`, `org`, `role`          | `from`                       |
| `org.create`    | `by`, `name`                          | `id`, `kind`                 |
| `org.delete`    | `org`                                 | `confirm`                    |
| `org.enter`     | `org`, `person`                       | `email`, `staff`             |
| `org.leave`     | `org`, `person`                       |                              |
| `org.list`      |                                       | `limit`, `skip`              |
| `org.mine`      | `person`                              | `email`                      |
| `org.place`     | `org`, `placement`                    |                              |
| `org.rename`    | `name`, `org`                         |                              |
| `org.report`    | `org`                                 | `active`, `people`, `spaces` |
| `org.suspend`   | `org`, `suspended`                    |                              |

It answers 11 routes over HTTP:

| Method    | Path                        |
| --------- | --------------------------- |
| ANY       | `*://*:*/*`                 |
| ANY       | `/*`                        |
| GET       | `/__copilotz/hosts/resolve` |
| GET       | `/__pairz/hosts/resolve`    |
| GET       | `/console/orgs/:org/export` |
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

| Setting                | Type         | Required | What it is                                                                                                                                                         |
| ---------------------- | ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `directory.pool`       | `string`     | no       | The schema new orgs share (`"orgs"` unless said): a big org is placed apart by changing its placement.                                                             |
| `directory.staff`      | `string[]`   | no       | The emails of platform staff to start with.                                                                                                                        |
| `directory.orgs`       | `Runtimes`   | no       | The orgs' runtimes (`runtimes(open)`), each opened with the org's own store and features, and `directoryMember(dir, org)`: the directory's routes forward to them. |
| `directory.lobby`      | `object`     | no       | What answers someone signed in nowhere, the sign-in page: a runtime with the page (`webPage`), or any fetch handler; without one, they're told to sign in (401).   |
| `directory.operations` | `Operations` | no       | What staff may do to an org's rows: move them to another placement, export them, drop them.                                                                        |

It also reads `caller`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`identity`](identity.md): add it too.

It ships in a package of its own, `@pairz/directory@1.0.0-rc.118`, for `pairz` `1.0.0-rc.118`:
install it beside `pairz`.

## Listing

It breaks 11 listing rules as it is:

- Route "_://_:_/_" takes whole hosts, not paths under /directory.
- Route "/*" isn't under /directory.
- Route "/__copilotz/hosts/resolve" isn't under /directory.
- Route "/__pairz/hosts/resolve" isn't under /directory.
- Route "/console/orgs/:org/export" isn't under /directory.
- Route "/o/:org" isn't under /directory.
- Route "/o/:org/*" isn't under /directory.
- Route "/orgs" isn't under /directory.
- Route "/orgs/enter" isn't under /directory.
- Route "/orgs/invites/answer" isn't under /directory.
- Route "/signout" isn't under /directory.
