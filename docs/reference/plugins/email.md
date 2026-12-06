---
title: "email"
description: "Email: the app's port for sending it."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the plugin itself: run it again rather than edit this page. -->

# email

Email: the app's port for sending it.

## Mail in tests: the capture adapter

Send invoices and receipts with `ctx.call("email.send", { to, subject, text, html, attachments })`.
For tests, import `captureEmail` from `pairz/plugins/access/email`. Register the mailbox as an
adapter and select it with the email resource:

```ts
const inbox = captureEmail();
const mail = {
  name: "test-mail",
  adapters: { email: { capture: inbox } },
  resources: { email: { adapter: "capture", from: "billing@example.com" } },
};
```

Run the app with `[email, mail]`, then read `inbox.messages` or empty it with `inbox.clear()`. For
MIME source, import `mime` from the same entry point and call `mime(message, from).source`. Capture
never sends, so an app whose `links` origin is public refuses to start with it, unless a test sets
`email.capture.allowPublicOrigin: true`.
[A complete test and .eml files on disk](../../build-compass/part-10-testing/31-fakes-at-the-edges.md#mail-in-tests-the-capture-adapter).

```ts
import { email } from "pairz/plugins/access";
```

## How it works

`email.send` `{ to, subject, text, html?, from?, replyTo?, attachments? }` (trusted code's,
unrecorded) sends through the adapter the `email` resource names: `resend` (Resend's API, with its
`apiKey`), `smtp` (a mail server: its `smtp` settings, on Node, Deno and Bun, not workerd),
`sendmail` (a sendmail program: its `sendmail` settings, `{ path?, args?, timeout? }`, same
platforms), `console`, which writes each message to the log, for a laptop, or `capture`, which keeps
each one for a test (an app whose `links` origin is public starts with neither, unless a test sets
`capture.allowPublicOrigin`). A message is from the resource's `from`, or from another address its
`senders` allow; files go as MIME parts (base64, 10 MiB in all; one with an `id` is inline: the HTML
says `cid:id`). `mime` writes a message's source, for an adapter of your own: an `email` adapter
(`EmailAdapter`, in the contract).

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Only the app's own code calls its 1 Action, `email.send`: its plugins, its schedules and the system.
Nobody outside does.

| Action the app calls | What it does                                    |
| -------------------- | ----------------------------------------------- |
| `email.send`         | Sends an email through the app's email adapter. |

What each Action takes (`plugins.json` has each whole schema):

| Action       | Required                | Optional                                 |
| ------------ | ----------------------- | ---------------------------------------- |
| `email.send` | `to`, `subject`, `text` | `html`, `from`, `replyTo`, `attachments` |

Other plugins call it through its adapters: `email` (`capture`, `console`, `resend`, `sendmail`,
`smtp`).

## Where it shows

It has no Views: it shows nowhere on its own.

## What it needs

You set it in `resources.email`: 1 setting is required, and 1 is a secret, kept out of your code.

| Setting          | Type               | Required | What it is                                                                                                                                                                                                                                                                                                                                 |
| ---------------- | ------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `email.adapter`  | `string`           | yes      | Which adapter sends: `capture` (keeps messages for tests), `resend` (Resend's API), `smtp` (a mail server, on Node, Deno and Bun), `sendmail` (a sendmail program, on Node, Deno and Bun), or `console` on a laptop, which writes each message to the log (refused where the app's `links` origin is public: a code in a log is a way in). |
| `email.capture`  | `object`           | no       | Set `directory` to save captured messages as .eml files and `allowPublicOrigin: true` to capture mail in a test with a public `links.origin`.                                                                                                                                                                                              |
| `email.from`     | `string`           | no       | Who messages are from: `"Example <noreply@example.com>"`.                                                                                                                                                                                                                                                                                  |
| `email.senders`  | `string[]`         | no       | Who else a message may be from (its own `from`): addresses (`billing@example.com`), or every address at a domain (`@example.com`). Any other is refused.                                                                                                                                                                                   |
| `email.replyTo`  | `string`           | no       | Where replies go, when not to `from`.                                                                                                                                                                                                                                                                                                      |
| `email.apiKey`   | `string`           | no       | Secret. The adapter's key (Resend's).                                                                                                                                                                                                                                                                                                      |
| `email.smtp`     | `SmtpSettings`     | no       | The `smtp` adapter's server: `{ host, port?, secure?, starttls?, user?, password?, ca?, name?, timeout? }` (see `SmtpSettings`). Its password is a secret: keep it out of your code.                                                                                                                                                       |
| `email.sendmail` | `SendmailSettings` | no       | The `sendmail` adapter's program (see `SendmailSettings`).                                                                                                                                                                                                                                                                                 |

Until it's set, the runtime doesn't start. With nothing set, its check says: "set the email
resource's adapter: resend or smtp or sendmail or console or capture (console on a laptop)."

It also reads `links`, resource kinds the app and other plugins fill.

## What it requires

It builds on no other plugin.

It ships with `pairz@1.0.0-rc.87`.

## Listing

It keeps every listing rule.
