---
title: "mcpClient"
description: "MCP client: people connect outside MCP servers at runtime, and agents in that space use their tools."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# mcpClient

MCP client: people connect outside MCP servers at runtime, and agents in that space use their tools.

```ts
import { mcpClient } from "pairz/features/mcpClient";
```

## How it works

The app is the client: tokens stay here, never on a computer, and every engine gets the tools
through chat's one tool path.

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

It keeps 3 collections.

| Collection        | Kept as                    | Fields                                                                                                                                                                                                                                                                  |
| ----------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mcpConnection`   | documents                  | `checked`, `clientId`, `era`, `expires`, `in`, `issuer`, `name`, `off`, `person`, `problem`, `refreshed`, `registration`, `resource`, `rev`, `scopes`, `shared`, `staleAt`, `status`, `tokenEndpoint`, `tools`, `url`, `version`, `wanted`; private: `secret`, `tokens` |
| `mcpFlow`         | in memory, gone on restart | `clientId`, `connection`, `expires`, `issRequired`, `issuer`, `person`, `redirect`, `registration`, `resource`, `scopes`, `tokenEndpoint`, `verifier`                                                                                                                   |
| `mcpRegistration` | documents                  | `clientId`, `issuer`; private: `secret`                                                                                                                                                                                                                                 |

## What it lets callers do

Of its 7 Actions, people may call all 7; agents may call 2; contacts and someone signed out may call
none.

| Action           | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                  |
| ---------------- | ------ | ----- | ------- | ------ | --- | ------- | ----------------------------------------------------------------------------- |
| `mcp.authorize`  | yes    | yes   | no      | no     | yes | yes     | Starts signing in to a connection's server again, or for more access.         |
| `mcp.callback`   | yes    | no    | no      | no     | no  | no      | Finishes signing in to an MCP server, once its authorization server answered. |
| `mcp.connect`    | yes    | no    | no      | no     | no  | no      | Connects an MCP server, so agents in a space can use its tools.               |
| `mcp.disconnect` | yes    | no    | no      | no     | no  | no      | Removes a connection and its tokens.                                          |
| `mcp.refresh`    | yes    | no    | no      | no     | no  | no      | Asks a connection's server for its tools again.                               |
| `mcp.set`        | yes    | no    | no      | no     | no  | no      | Switches a connection off for some agents, or shares it with its space.       |
| `mcp.use`        | yes    | yes   | no      | no     | yes | yes     | Calls a tool of a connected MCP server.                                       |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

What each Action takes (`features.json` has each whole schema):

| Action           | Required               | Optional                                      |
| ---------------- | ---------------------- | --------------------------------------------- |
| `mcp.authorize`  | `connection`           |                                               |
| `mcp.callback`   |                        | `code`, `error`, `iss`, `state`               |
| `mcp.connect`    | `name`, `space`, `url` | `clientId`, `clientSecret`, `shared`, `token` |
| `mcp.disconnect` | `connection`           |                                               |
| `mcp.refresh`    | `connection`           |                                               |
| `mcp.set`        | `connection`           | `off`, `shared`                               |
| `mcp.use`        | `connection`, `tool`   | `arguments`                                   |

It answers 2 routes over HTTP:

| Method | Path                     |
| ------ | ------------------------ |
| GET    | `/mcp-client/callback`   |
| GET    | `/oauth/mcp-client.json` |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `toolSources` (`mcp`).

## What it needs

You set it in `resources.mcpClient`, and 1 is a secret, kept out of your code.

| Setting                | Type                                  | Required | What it is                                                                                                                                   |
| ---------------------- | ------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `mcpClient.url`        | `string`                              | no       | The app's public address. Its client metadata document and its OAuth callback live under it. Sign-in needs it.                               |
| `mcpClient.key`        | `string`                              | no       | Secret. What connections' tokens are sealed with at rest (accounts' sealing).                                                                |
| `mcpClient.clientName` | `string`                              | no       | What authorization servers see the app called.                                                                                               |
| `mcpClient.clients`    | `Record<string, PreregisteredClient>` | no       | Clients registered by hand, by authorization server (its issuer).                                                                            |
| `mcpClient.loopback`   | `boolean`                             | no       | Development only: also reach MCP and authorization servers on this machine (`localhost`, `127.0.0.1`), over plain http. Never in production. |
| `mcpClient.timeout`    | `number`                              | no       | How long one request may take (30 s).                                                                                                        |
| `mcpClient.maxBytes`   | `number`                              | no       | The most one response may be (1 MB).                                                                                                         |
| `mcpClient.maxResult`  | `number`                              | no       | The most of a tool's result an agent is given (100 KB).                                                                                      |
| `mcpClient.maxTools`   | `number`                              | no       | The most tools one connection offers (64).                                                                                                   |

## What it requires

The runtime doesn't start without [`chat`](chat.md), [`spaces`](spaces.md),
[`accounts`](accounts.md) and [`webTools`](webTools.md): add them too.

It ships with `pairz@1.0.0-rc.104`.

## Listing

It breaks 2 listing rules as it is:

- Route "/mcp-client/callback" isn't under /mcpClient.
- Route "/oauth/mcp-client.json" isn't under /mcpClient.
