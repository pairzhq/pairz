---
title: "computers"
description: "Computers: people connect a machine (the computer program, run once, with a one-time code) to a space, and the agents of that space's conversations work on it."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# computers

Computers: people connect a machine (the computer program, run once, with a one-time code) to a
space, and the agents of that space's conversations work on it.

## A computer in tests

`fakeComputer` from `pairz/testing` connects as the computer program does and answers its work
without running anything: a command says `ran <command>`, files and jobs answer as they would. So an
app tests its agents' computer work offline, and sees a command wait for its person's yes. The
runtime listens on an in-process topic, and the computer connects there with a code its person made:

```ts
const topic = crypto.randomUUID();
const runtime = await createRuntime({
  store,
  features,
  transports: [{ type: "in-process", config: { topic } }],
});
const { code } = await runtime.call("computer.code", {}, { actor: ana });
const computer = fakeComputer(topic, `code:${code}`);
await computer.worker.ready;
while (!(await runtime.query("desk.here", { in: space }, { actor: ana }))[0]?.online) {
  await new Promise((resolve) => setTimeout(resolve, 10));
}
```

Then the agent's `terminal` call waits on an approval (`approval.pending`) until `chat.approve`
answers it, and `computer.asked` lists the work it was asked once it ran.
`fakeComputer(topic, first, { workloads })` adds or replaces answers; stop it with
`computer.worker.stop()`.

```ts
import { computers } from "pairz/features/computers";
```

## How it works

A computer is in its owner's Personal space, or shared into others (its desks: one per space, with a
folder of its own there), where every member, and their agents, use it; each with their own shell,
jobs and browser, so they never tread on each other. A conversation more than one space sees has no
computer: a folder is one space's. Running commands, starting jobs and writing files wait for a yes
(once, for the conversation, for a routine, or always), asked as chat asks for everything (its
`ask`): of the person the agent works for, or the computer's owner when they keep that to
themselves. The agent's turn waits for it, and goes on once it's answered, the call running then.
Work for platform staff on a computer that isn't theirs (an actor marked `staff`) is all asked, of
its owner, once at a time, whatever the computer asks; and staff change nothing on it from its
panel, its previews included (see lib/where.ts, `staffOn`). What a job serves gets an address of its
own for the space's members (`computer.preview`, the `preview` tool), once the app names a domain
for previews (`computers: { previews }`: see lib/previews.ts); published under a name
(`computer.publish`, the `publish` tool, which asks first), it's open to anyone at `<name>.<domain>`
on each of the app's publish domains (`computers: { publish }`), kept running, and at custom domains
of the org's own, proven by a DNS TXT record (`domain.claim`, `domain.verify`: see lib/domains.ts).
A space's environment (variables and secrets, its managers' `env.set`) is what its jobs and shells
run with, and its apps; one may be several spaces', or all the org's, and a name is there once in
each. Secrets are sealed with `computers: { key }`.

Files cross between a chat and its space's computer: an agent saves one sent in the chat into the
folder (`save_file`, a write like any other) and sends one from the folder into the chat
(`send_file`); a person puts files there from the computer's page (`PUT /computers/upload`, streamed
through to it: lib/upload.ts), where they may change it (`computer.upload`).

A computer also runs its owner's plans: Claude Code, Codex, Antigravity, Grok Build or Cursor (its
SDK), signed in there once (`computer.prepare` readies the computer: awake, on the app's release,
its CLIs as they are; `computer.engines`, `computer.engine.login`, out with
`computer.engine.logout`), so an agent's model calls for them run on their plan, through the CLI,
instead of on an API key (the `claude-plan`, `codex-plan`, `gemini-plan`, `grok-plan` and
`cursor-plan` providers and lib/engines.ts). The CLI is only the engine: the agent's instructions
replace its own (on Cursor, they go on top of its own, as a rule), its built-in tools are off, and
the agent's tools reach it from the computer program. Each is a person's plan to the models feature
(`harness`), and `computer.connected` (trusted code only) says which they've signed in.

```ts
features: [models, chat, ...access, computers],
resources: { agents: { assistant: { tools: ["terminal", "read_file", "web_search"] } } }
```

The computer program is `lib/program/main.ts` (`deno task computer`). It connects to the owner as a
`computer` worker, which `computer.admit` lets in; the feature sends it work through `ctx.workers`.

## What it keeps

It keeps 8 collections, 7 of them on the record.

| Collection   | Kept as   | Fields                                                                                                                               |
| ------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `computer`   | documents | `approve`, `at`, `engines`, `info`, `name`, `online`, `owner`, `pending`, `secret`, `seen`, `status`; private: `pending`, `secret`   |
| `desk`       | documents | `answers`, `approve`, `at`, `computer`, `default`, `folder`, `in`, `info`, `name`, `online`, `owner`, `seen`, `status`               |
| `domain`     | documents | `at`, `by`, `certificate`, `name`, `space`, `token`, `verified`                                                                      |
| `enrollment` | documents | `computer`, `expires`, `in`, `owner`                                                                                                 |
| `envVar`     | documents | `app`, `at`, `by`, `computers`, `hint`, `in`, `name`, `sealed`, `secret`, `value`; private: `sealed`                                 |
| `job`        | documents | `agent`, `at`, `by`, `call`, `computer`, `ended`, `hops`, `id`, `in`, `kind`, `name`, `run`, `scope`, `session`, `thread`, `trigger` |
| `jobWatch`   | documents | `agent`, `at`, `computer`, `in`, `job`, `name`, `origin`, `person`, `scope`, `thread`                                                |
| `preview`    | documents | `at`, `by`, `computer`, `folder`, `job`, `name`, `port`, `published`, `space`, `title`, `visibility`, `who`                          |

The access rules cover `desk`, `domain`, `envVar` and `preview`: each document is in a space, and
only those who reach the space reach it.

Its named queries read for callers, as the rules let them:

| Query           | Who outside runs it                            |
| --------------- | ---------------------------------------------- |
| `computer.cost` | people, agents for a person, keys and routines |
| `computer.mine` | people, agents for a person, keys and routines |
| `desk.here`     | people, agents for a person, keys and routines |
| `desk.of`       | people, agents for a person, keys and routines |
| `domain.host`   | the app's code                                 |
| `envVar.apps`   | people, agents for a person, keys and routines |
| `envVar.here`   | people, agents for a person, keys and routines |
| `preview.here`  | people, agents for a person, keys and routines |
| `preview.label` | the app's code                                 |
| `preview.named` | the app's code                                 |

## What it lets callers do

Of its 48 Actions, people may call 30; agents may call 22; contacts and someone signed out may call
none.

| Action                        | Person | Agent | Contact | Anyone | Key | Routine | Maintenance | What it does                                                                                                       |
| ----------------------------- | ------ | ----- | ------- | ------ | --- | ------- | ----------- | ------------------------------------------------------------------------------------------------------------------ |
| `computer.allowOrigin`        | yes    | no    | no      | no     | no  | no      | no          | Lets an agent do a kind of work at a desk when a routine runs, or stops letting it.                                |
| `computer.code`               | yes    | no    | no      | no     | no  | no      | no          | A one-time code to connect a computer to a space.                                                                  |
| `computer.default`            | yes    | yes   | no      | no     | yes | yes     | no          | Makes a computer the one a space's agents use.                                                                     |
| `computer.engine`             | yes    | yes   | no      | no     | yes | yes     | no          | Runs one step of an agent's model call on its person's plan, on their computer.                                    |
| `computer.engine.cancel`      | yes    | yes   | no      | no     | yes | yes     | no          | Stops what an agent's model call is doing on its person's plan.                                                    |
| `computer.engine.login`       | yes    | no    | no      | no     | no  | no      | no          | Signs a plan's CLI in on one of your computers, step by step.                                                      |
| `computer.engine.logout`      | yes    | no    | no      | no     | no  | no      | no          | Signs a plan's CLI out on one of your computers: its own sign-out, else the sign-in kept in its folder there goes. |
| `computer.engines`            | yes    | no    | no      | no     | no  | no      | no          | Your computers, and which plans' CLIs each runs, signed in or not.                                                 |
| `computer.forget`             | yes    | yes   | no      | no     | yes | yes     | no          | Forgets one of your computers.                                                                                     |
| `computer.move`               | yes    | yes   | no      | no     | yes | yes     | no          | Moves one of your computers to another space.                                                                      |
| `computer.prepare`            | yes    | no    | no      | no     | no  | no      | no          | Gets one of your computers ready for your plans: awake, on this app's program, and what its plans' CLIs are now.   |
| `computer.preview`            | yes    | yes   | no      | no     | yes | yes     | no          | Makes an address for what a job on a space's computer serves.                                                      |
| `computer.preview.visibility` | yes    | yes   | no      | no     | yes | yes     | no          | Changes who may open a preview, in place: its address stays.                                                       |
| `computer.previews`           | yes    | yes   | no      | no     | yes | yes     | no          | A space's previews: what its computers serve, at addresses of their own.                                           |
| `computer.publish`            | yes    | yes   | no      | no     | yes | yes     | no          | Publishes a preview under a name, open to anyone, its job kept running.                                            |
| `computer.publish.check`      | yes    | yes   | no      | no     | yes | yes     | no          | Whether a name is free to publish under, and where it would be.                                                    |
| `computer.rename`             | yes    | yes   | no      | no     | yes | yes     | no          | Names one of your computers.                                                                                       |
| `computer.share`              | yes    | yes   | no      | no     | yes | yes     | no          | Puts one of your computers in a space, for its members and their agents.                                           |
| `computer.unpreview`          | yes    | yes   | no      | no     | yes | yes     | no          | Takes a preview away: its address no longer opens.                                                                 |
| `computer.unpublish`          | yes    | yes   | no      | no     | yes | yes     | no          | Unpublishes a preview: its name goes, with its custom domains.                                                     |
| `computer.unshare`            | yes    | yes   | no      | no     | yes | yes     | no          | Takes a computer out of a space.                                                                                   |
| `computer.upgradeAsks`        | no     | no    | no      | no     | no  | no      | yes         | Keeps computers' old asks and yeses as chat keeps them.                                                            |
| `computer.upgradeJobAsks`     | no     | no    | no      | no     | no  | no      | yes         | Says on each job still going what it was started for.                                                              |
| `computer.upgradeJobs`        | no     | no    | no      | no     | no  | no      | yes         | Keeps the jobs agents are told of, kept the old ways, as jobs.                                                     |
| `computer.upload`             | yes    | no    | no      | no     | no  | no      | no          | Puts a file on a space's computer, in its folder there: where its bytes go.                                        |
| `computer.view`               | yes    | yes   | no      | no     | yes | yes     | no          | Says you have a space's computer open, so it stays awake while you do.                                             |
| `computer.work`               | yes    | no    | no      | no     | no  | no      | no          | Works on a space's computer, in its folder there.                                                                  |
| `domain.claim`                | yes    | yes   | no      | no     | yes | yes     | no          | Claims a domain of yours for a published name: the DNS records that prove it.                                      |
| `domain.list`                 | yes    | yes   | no      | no     | yes | yes     | no          | The custom domains of a space's published names, or of every space you reach.                                      |
| `domain.remove`               | yes    | yes   | no      | no     | yes | yes     | no          | Takes a custom domain away: it's no longer served.                                                                 |
| `domain.verify`               | yes    | yes   | no      | no     | yes | yes     | no          | Looks for a domain's TXT record: found, the domain is served from then on.                                         |
| `env.set`                     | yes    | yes   | no      | no     | yes | yes     | no          | Sets a variable or secret of spaces' environment (or an app's own).                                                |
| `env.unset`                   | yes    | yes   | no      | no     | yes | yes     | no          | Takes a variable or secret away from spaces' environment (or an app's own).                                        |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `computer.admit`, `computer.allowed`, `computer.apps.env`,
`computer.claimNames`, `computer.connected`, `computer.enrollment`, `computer.gone`,
`computer.mark`, `computer.provision`, `computer.ready`, `computer.running`, `computer.scope`,
`computer.watch`, `env.seen` and `env.values`: its features, its schedules and the system.

| Action the app calls  | What it does                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------- |
| `computer.admit`      |                                                                                          |
| `computer.allowed`    | Whether an agent may do something with its conversation's computer.                      |
| `computer.apps.env`   |                                                                                          |
| `computer.claimNames` | Claims every preview's label and published name at the directory.                        |
| `computer.connected`  | The plans the person a call is for has signed in on their computers (trusted code only). |
| `computer.enrollment` |                                                                                          |
| `computer.gone`       |                                                                                          |
| `computer.mark`       |                                                                                          |
| `computer.provision`  |                                                                                          |
| `computer.ready`      |                                                                                          |
| `computer.running`    |                                                                                          |
| `computer.scope`      | Where a space's work goes on its computer.                                               |
| `computer.watch`      |                                                                                          |
| `env.seen`            | Gives a variable to other spaces (spaces' seen.set calls it).                            |
| `env.values`          |                                                                                          |

What each Action takes (`features.json` has each whole schema):

| Action                        | Required                                                   | Optional                                              |
| ----------------------------- | ---------------------------------------------------------- | ----------------------------------------------------- |
| `computer.admit`              | `secret`                                                   |                                                       |
| `computer.allowOrigin`        | `agent`, `allow`, `desk`, `id`, `kind`, `work`             |                                                       |
| `computer.allowed`            | `agent`, `detail`, `kind`, `thread`                        | `computer`, `preview`                                 |
| `computer.apps.env`           | `after`, `in`                                              |                                                       |
| `computer.claimNames`         | nothing                                                    |                                                       |
| `computer.code`               |                                                            | `in`                                                  |
| `computer.connected`          | nothing                                                    |                                                       |
| `computer.default`            | `desk`                                                     |                                                       |
| `computer.engine`             | `engine`, `id`, `instructions`, `model`, `prompt`, `tools` | `computer`, `from`, `results`, `session`              |
| `computer.engine.cancel`      | `computer`, `session`                                      |                                                       |
| `computer.engine.login`       | `computer`, `engine`                                       | `input`, `install`, `stop`                            |
| `computer.engine.logout`      | `computer`, `engine`                                       |                                                       |
| `computer.engines`            | nothing                                                    |                                                       |
| `computer.enrollment`         | `computer`                                                 |                                                       |
| `computer.forget`             | `computer`                                                 |                                                       |
| `computer.gone`               | `id`                                                       |                                                       |
| `computer.mark`               | `computer`, `status`                                       |                                                       |
| `computer.move`               | `desk`, `to`                                               |                                                       |
| `computer.prepare`            | `computer`                                                 |                                                       |
| `computer.preview`            |                                                            | `computer`, `desk`, `in`, `job`, `port`, `visibility` |
| `computer.preview.visibility` | `label`, `visibility`                                      |                                                       |
| `computer.previews`           |                                                            | `in`                                                  |
| `computer.provision`          | `name`, `owner`                                            | `approve`, `in`                                       |
| `computer.publish`            | `label`, `name`                                            |                                                       |
| `computer.publish.check`      | `name`                                                     | `label`                                               |
| `computer.ready`              | `id`                                                       |                                                       |
| `computer.rename`             | `computer`, `name`                                         |                                                       |
| `computer.running`            | `computer`                                                 |                                                       |
| `computer.scope`              | `in`, `who`                                                | `computer`, `desk`, `job`                             |
| `computer.share`              | `computer`, `in`                                           | `answers`                                             |
| `computer.unpreview`          | `label`                                                    |                                                       |
| `computer.unpublish`          | `label`                                                    |                                                       |
| `computer.unshare`            | `desk`                                                     |                                                       |
| `computer.upgradeAsks`        |                                                            | `dryRun`                                              |
| `computer.upgradeJobAsks`     |                                                            | `dryRun`                                              |
| `computer.upgradeJobs`        |                                                            | `dryRun`                                              |
| `computer.upload`             | `desk`, `path`                                             |                                                       |
| `computer.view`               | `desk`                                                     |                                                       |
| `computer.watch`              | `job`                                                      |                                                       |
| `computer.work`               | `desk`, `work`                                             | `as`, `input`                                         |
| `domain.claim`                | `host`, `name`                                             |                                                       |
| `domain.list`                 |                                                            | `in`                                                  |
| `domain.remove`               | `host`                                                     |                                                       |
| `domain.verify`               | `host`                                                     |                                                       |
| `env.seen`                    | `id`, `in`                                                 |                                                       |
| `env.set`                     | `in`, `name`                                               | `app`, `computers`, `secret`, `value`                 |
| `env.unset`                   | `in`                                                       | `app`, `name`                                         |
| `env.values`                  | `in`                                                       | `app`, `computers`                                    |

Agents act through its 15 tools, as whoever they work for:

| Tool         | What it does                                                                                                                                                                                                                                                                                                                                                                                 | Calls              | Offered to          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------- |
| `browser`    | Uses your browser on your person's computer: one of your own for this space, with its own profile (never their personal browser), so sign-ins stay between calls.                                                                                                                                                                                                                            |                    | agents that list it |
| `edit_file`  | Changes a file in this space's folder: replaces text that occurs exactly once in it (old) with new text.                                                                                                                                                                                                                                                                                     |                    | agents that list it |
| `job_logs`   | What one of your background jobs wrote (the end of it, with tail: characters).                                                                                                                                                                                                                                                                                                               |                    | agents that list it |
| `list_files` | Lists a directory in this space's folder (path relative to it; default: the folder).                                                                                                                                                                                                                                                                                                         |                    | agents that list it |
| `list_jobs`  | Your background jobs in this space, on one of its computers: running and finished.                                                                                                                                                                                                                                                                                                           |                    | agents that list it |
| `preview`    | Makes a link to what one of your background jobs serves (a dev server, a site), for the people of this space to open in their browser: give the job (its id or name; it's found on whichever computer runs it) or the port it serves (and the computer, when not the default).                                                                                                               | `computer.preview` | agents that list it |
| `publish`    | Publishes what one of your background jobs serves under a name, for anyone to open, at https://<name>.<domain>/ on each of the app's domains, kept running (started again if it stops).                                                                                                                                                                                                      |                    | agents that list it |
| `read_file`  | Reads a file in this space's folder (text; base64 when it isn't).                                                                                                                                                                                                                                                                                                                            |                    | agents that list it |
| `save_file`  | Saves a file sent in this chat into this space's folder on a computer, where commands and the other tools reach it (a zip to unpack, data to work on, an image to edit). file: its id, as its message shows it ([file … id …], or [sent: …, id …] for one you sent: from one computer to another, say). path: where in the folder (default: its name, at the top); a file there is replaced. |                    | agents that list it |
| `send_file`  | Sends a file from this space's folder on a computer into this chat, for its people to open or download (a report, a chart, a zip you made): up to about 10 MB. text: what you say with it, if anything.                                                                                                                                                                                      |                    | agents that list it |
| `start_job`  | Starts a command that keeps running in the background (a dev server, a watcher, a long build), in this space's folder, in the terminal's shell (bash, or PowerShell on Windows), with the space's environment (your context names it).                                                                                                                                                       | `computer.watch`   | agents that list it |
| `stop_job`   | Stops one of your background jobs (you aren't told it ended: you stopped it).                                                                                                                                                                                                                                                                                                                |                    | agents that list it |
| `terminal`   | Runs a command in your own shell on your person's computer, in this space's folder: bash on macOS and Linux, PowerShell on Windows (your context says which this computer has).                                                                                                                                                                                                              |                    | agents that list it |
| `web_search` | Searches the web: the top results, each a title, link and snippet.                                                                                                                                                                                                                                                                                                                           |                    | agents that list it |
| `write_file` | Writes a whole file in this space's folder, making its directories.                                                                                                                                                                                                                                                                                                                          |                    | agents that list it |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It answers 4 routes over HTTP:

| Method | Path                      |
| ------ | ------------------------- |
| ANY    | `*://*-preview.*:*/*`     |
| ANY    | `*://*:*/*`               |
| GET    | `/__pairz/previews/grant` |
| PUT    | `/computers/upload`       |

It also adds rules every read and write keeps to (`guard`) and lets programs outside the app connect
as workers.

Other features call it through its adapters: `dns` (`doh`), `llm` (`engine`).

## Where it shows

Its Views show to the model.

- **To the model:** `context:computer`.
- **Agents' tools:** `browser`, `edit_file`, `job_logs`, `list_files`, `list_jobs`, `preview`,
  `publish`, `read_file`, `save_file`, `send_file`, `start_job`, `stop_job`, `terminal`,
  `web_search`, `write_file`.
- **Front ends:** [`computers-terminal`](computers-terminal.md) and
  [`computers-web`](computers-web.md).
- **What it adds to resources:** `connectedPlans` (`computers`), `context` (`computer`), `cost`
  (`claude-plan/*`, `codex-plan/*`, `cursor-plan/*`, `gemini-plan/*`, `grok-plan/*`), `provider`
  (`claude-plan`, `codex-plan`, `cursor-plan`, `gemini-plan`, `grok-plan`), `usageNames`
  (`computer`).

## What it needs

You set it in `resources.computers`, and 1 is a secret, kept out of your code.

| Setting                 | Type                                       | Required | What it is                                                                                         |
| ----------------------- | ------------------------------------------ | -------- | -------------------------------------------------------------------------------------------------- |
| `computers.approve`     | `Exclude<Asked, "publish" \| "destroy">[]` | no       | What an agent asks its person before doing: commands, jobs, writes (all three unless set).         |
| `computers.key`         | `string`                                   | no       | Secret. Seals spaces' secrets at rest (their environment): any long secret, from the app's own.    |
| `computers.codeMinutes` | `number`                                   | no       | How long a code to connect a computer lasts, in minutes (10 unless set).                           |
| `computers.url`         | `string`                                   | no       | The app's address as a computer reaches it, which the connect command names.                       |
| `computers.previews`    | `PreviewsSettings`                         | no       | What jobs serve, at `<label>.<domain>` on each domain (`{ domains, key, app }`).                   |
| `computers.publish`     | `PublishSettings`                          | no       | Where a published name answers, `<name>.<domain>` on each domain (`{ domains, reserved, cname }`). |

It also reads `computerWake`, `customHostnames`, `directory`, `downloads`, `hosts`, `org`,
`origins`, `planCredits`, `provider` and `tools`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md) and [`spaces`](spaces.md): add them too.

It ships with `pairz@1.0.0-rc.137`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `computers.left` runs on `member.deleted`.
- `computers.stopped` runs on `action.completed`.
- `computer.claimNames` calls `computer.claimNames`, once, when the runtime first starts with it.
  Claims every preview's label and published name at the directory.
- `computer.upgradeAsks` calls `computer.upgradeAsks`, once, when the runtime first starts with it.
  Keeps computers' old asks and yeses as chat keeps them.

## Listing

It breaks 3 listing rules as it is:

- Route "_://_-preview._:_/*" takes whole hosts, not paths under /computers.
- Route "_://_:_/_" takes whole hosts, not paths under /computers.
- Route "/__pairz/previews/grant" isn't under /computers.
