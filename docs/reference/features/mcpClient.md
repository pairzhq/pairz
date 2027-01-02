---
title: "mcpClient"
description: "MCP client: integrations, outside MCP servers people install and connect at runtime, whose tools agents use."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# mcpClient

MCP client: integrations, outside MCP servers people install and connect at runtime, whose tools
agents use.

```ts
import { mcpClient } from "pairz/features/mcpClient";
```

## How it works

Each has a list of the spaces that see it (`in`): all of them (by the org's owners and admins), some
(by who manages them, under the org's policy), or one person's Personal space, which goes with them
wherever they work. Each is used one way (`mode`): each person signs in with their own account, a
space's manager signs in once for everyone there, or nobody signs in. Where one stands for each
person (ready, as whom; needs them; needs its setup; waits on a manager or an admin) is one rule,
`mcp.here`'s. The app is the client: tokens stay here, never on a computer, and every engine gets
the tools through chat's one tool path.

A tool its server doesn't say only reads asks its person first. An agent uses the integrations its
settings list (`integrations`; all, when absent; none, for one from outside that lists none),
checked where tools are listed and where they're called. Work an event started uses no person's own
sign-in, only what's the space's or the org's. An entry may say what its tools use that's paid for
(`mcp.add`'s `usage`): each call that did has it on its event, as `ctx.use` puts it there, and never
at a price its server names.

```ts
features: [
  models,
  chat,
  ...access,
  accounts,
  webTools,
  mcpClient,
  defineFeature({
    name: "app",
    resources: { mcpClient: { url: "https://app.example", key: secrets.mcpKey } },
  }),
];
```

## What it keeps

It keeps 5 collections.

| Collection        | Kept as                    | Fields                                                                                                                                                                                                                                                                                                                         |
| ----------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mcpConnection`   | documents                  | `checked`, `clientId`, `era`, `expires`, `header`, `in`, `issuer`, `name`, `notLoaded`, `off`, `person`, `problem`, `reason`, `refreshed`, `registration`, `resource`, `rev`, `scopes`, `server`, `shared`, `staleAt`, `status`, `tokenEndpoint`, `tools`, `toolsOff`, `url`, `version`, `wanted`; private: `secret`, `tokens` |
| `mcpFlow`         | in memory, gone on restart | `clientId`, `connection`, `expires`, `issRequired`, `issuer`, `person`, `redirect`, `registration`, `resource`, `scopes`, `tokenEndpoint`, `url`, `verifier`                                                                                                                                                                   |
| `mcpPolicy`       | documents                  | `spaces`                                                                                                                                                                                                                                                                                                                       |
| `mcpRegistration` | documents                  | `clientId`, `issuer`; private: `secret`                                                                                                                                                                                                                                                                                        |
| `mcpServer`       | documents                  | `approved`, `asked`, `by`, `clientId`, `header`, `in`, `mode`, `name`, `setup`, `status`, `tools`, `url`, `usage`; private: `secret`                                                                                                                                                                                           |

The access rules cover `mcpServer`: each document is in a space, and only those who reach the space
reach it.

## What it lets callers do

Of its 18 Actions, people may call 16; agents may call 1; contacts and someone signed out may call
none.

| Action           | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                                              |
| ---------------- | ------ | ----- | ------- | ------ | --- | ------- | --------------------------------------------------------------------------------------------------------- |
| `mcp.add`        | yes    | no    | no      | no     | no  | no      | Installs an integration (an MCP server) for the org, a space or yourself, and how it's used.              |
| `mcp.approve`    | yes    | no    | no      | no     | no  | no      | Approves (or refuses) a space's MCP server, or an existing connection, that waits for the org's yes.      |
| `mcp.authorize`  | yes    | no    | no      | no     | no  | no      | Starts signing in to a connection's server again, or for more access.                                     |
| `mcp.callback`   | yes    | no    | no      | no     | no  | no      | Finishes signing in to an MCP server, once its authorization server answered.                             |
| `mcp.connect`    | yes    | no    | no      | no     | no  | no      | Connects an MCP server with the person's own account, so their agents can use its tools.                  |
| `mcp.disconnect` | yes    | no    | no      | no     | no  | no      | Removes a connection and its tokens.                                                                      |
| `mcp.edit`       | yes    | no    | no      | no     | no  | no      | Changes an MCP server's address or OAuth client; everyone connected signs in again.                       |
| `mcp.here`       | yes    | no    | no      | no     | no  | no      | Lists the integrations a screen shows, where each stands for the caller, and the connections behind them. |
| `mcp.look`       | yes    | no    | no      | no     | no  | no      | Shows the tools an MCP server offers, for who decides which of them agents may use.                       |
| `mcp.pending`    | yes    | no    | no      | no     | no  | no      | Lists the spaces' MCP servers, and connections from before the catalog, that wait for the org's yes.      |
| `mcp.policy`     | yes    | no    | no      | no     | no  | no      | Reads, or sets, whether the org's spaces may connect MCP servers.                                         |
| `mcp.refresh`    | yes    | no    | no      | no     | no  | no      | Asks a connection's server, or an integration nobody signs in to, for its tools again.                    |
| `mcp.remove`     | yes    | no    | no      | no     | no  | no      | Removes an MCP server from the catalog, and everyone's connections to it.                                 |
| `mcp.servers`    | yes    | no    | no      | no     | no  | no      | Lists the MCP servers in the catalog the person may connect, and which they did.                          |
| `mcp.set`        | yes    | no    | no      | no     | no  | no      | Switches a connection off for some agents, switches some of its tools off, or shares it with its space.   |
| `mcp.use`        | yes    | yes   | no      | no     | yes | yes     | Calls a tool of a connected MCP server, or of one nobody signs in to.                                     |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `mcp.seen` and `mcp.upgradePersonal`: its features, its schedules and
the system.

| Action the app calls  | What it does                                                                       |
| --------------------- | ---------------------------------------------------------------------------------- |
| `mcp.seen`            | Changes which spaces see an integration.                                           |
| `mcp.upgradePersonal` | Makes the Personal space of who has integrations of their own, where there's none. |

What each Action takes (`features.json` has each whole schema):

| Action                | Required                        | Optional                                                                                 |
| --------------------- | ------------------------------- | ---------------------------------------------------------------------------------------- |
| `mcp.add`             | `name`, `space`, `tools`, `url` | `clientId`, `clientSecret`, `header`, `later`, `mode`, `usage`                           |
| `mcp.approve`         | `yes`                           | `connection`, `server`, `tools`                                                          |
| `mcp.authorize`       | `connection`                    |                                                                                          |
| `mcp.callback`        |                                 | `code`, `error`, `iss`, `state`                                                          |
| `mcp.connect`         |                                 | `clientId`, `clientSecret`, `name`, `server`, `shared`, `space`, `token`, `tools`, `url` |
| `mcp.disconnect`      | `connection`                    |                                                                                          |
| `mcp.edit`            | `server`                        | `clientId`, `clientSecret`, `url`                                                        |
| `mcp.here`            |                                 | `space`                                                                                  |
| `mcp.look`            |                                 | `server`, `url`                                                                          |
| `mcp.pending`         | nothing                         |                                                                                          |
| `mcp.policy`          |                                 | `spaces`                                                                                 |
| `mcp.refresh`         |                                 | `connection`, `server`                                                                   |
| `mcp.remove`          | `server`                        |                                                                                          |
| `mcp.seen`            | `id`, `in`                      |                                                                                          |
| `mcp.servers`         | nothing                         |                                                                                          |
| `mcp.set`             | `connection`                    | `off`, `shared`, `toolsOff`                                                              |
| `mcp.upgradePersonal` | nothing                         |                                                                                          |
| `mcp.use`             | `tool`                          | `arguments`, `connection`, `server`                                                      |

It answers 2 routes over HTTP:

| Method | Path                     |
| ------ | ------------------------ |
| GET    | `/mcp-client/callback`   |
| GET    | `/oauth/mcp-client.json` |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

It has no Views of its own: its front ends show it, [`mcpClient-web`](mcpClient-web.md).

- **What it adds to resources:** `toolSources` (`mcp`).

## What it needs

You set it in `resources.mcpClient`, and 1 is a secret, kept out of your code.

| Setting                  | Type                                  | Required | What it is                                                                                                                                   |
| ------------------------ | ------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `mcpClient.url`          | `string`                              | no       | The app's public address. Its client metadata document and its OAuth callback live under it. Sign-in needs it.                               |
| `mcpClient.key`          | `string`                              | no       | Secret. What connections' tokens are sealed with at rest (accounts' sealing).                                                                |
| `mcpClient.clientName`   | `string`                              | no       | What authorization servers see the app called.                                                                                               |
| `mcpClient.clients`      | `Record<string, PreregisteredClient>` | no       | Clients registered by hand, by authorization server (its issuer).                                                                            |
| `mcpClient.loopback`     | `boolean`                             | no       | Development only: also reach MCP and authorization servers on this machine (`localhost`, `127.0.0.1`), over plain http. Never in production. |
| `mcpClient.settingsOnly` | `boolean`                             | no       | Disable agent tools and invocation, for apps where chat cannot isolate MCP results.                                                          |
| `mcpClient.timeout`      | `number`                              | no       | How long one request may take (30 s).                                                                                                        |
| `mcpClient.maxBytes`     | `number`                              | no       | The most one response may be (1 MB).                                                                                                         |
| `mcpClient.maxResult`    | `number`                              | no       | The most of a tool's result an agent is given (100 KB).                                                                                      |
| `mcpClient.maxTools`     | `number`                              | no       | The most tools one connection offers (500).                                                                                                  |

## What it requires

The runtime doesn't start without [`chat`](chat.md), [`spaces`](spaces.md),
[`accounts`](accounts.md) and [`webTools`](webTools.md): add them too.

It ships with `pairz@1.0.0-rc.136`.

## Listing

It breaks 2 listing rules as it is:

- Route "/mcp-client/callback" isn't under /mcpClient.
- Route "/oauth/mcp-client.json" isn't under /mcpClient.
