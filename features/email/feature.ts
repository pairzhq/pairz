/**
 * Email: the app's port for sending it. `email.send` `{ to, subject, text, html?, from?, replyTo?,
 * attachments? }` (trusted code's, unrecorded) sends through the adapter the `email` resource
 * names: `resend` (Resend's API, with its `apiKey`), `smtp` (a mail server: its `smtp` settings,
 * on Node, Deno and Bun, not workerd), `sendmail` (a sendmail program: its `sendmail` settings,
 * `{ path?, args?, timeout? }`, same platforms), `console`, which writes each message to the log,
 * for a laptop, or `capture`, which keeps each one for a test (an app whose `links` origin is
 * public starts with neither, unless a test sets `capture.allowPublicOrigin`). A message is from
 * the resource's `from`, or from another address its `senders` allow; files go as MIME parts
 * (base64, 10 MiB in all; one with an `id` is inline: the HTML says `cid:id`). `mime` writes a
 * message's source, for an adapter of your own: an `email` adapter (`EmailAdapter`, in the
 * contract).
 */
import type { Feature } from "../../runtime/mod.ts";
import type { EmailSettings } from "./contract.ts";
import { captureEmail } from "./lib/capture.ts";
import { consoleEmail } from "./lib/console.ts";
import { emailOff } from "./lib/off.ts";
import { resend } from "./lib/resend.ts";
import { sendmail } from "./lib/sendmail.ts";
import { smtp } from "./lib/smtp-adapter.ts";

export default {
  // In feature.ts, not adapters/: `capture` is a getter, so each executor gets its own mailbox
  // when its registry is assembled.
  adapters: {
    email: {
      resend,
      smtp,
      sendmail,
      console: consoleEmail,
      // Each executor gets its own mailbox when its registry is assembled.
      get capture() {
        return captureEmail();
      },
    },
  },
  // A choice it can't send with is off, not a mistake: said once at start, and `email.send`
  // refuses. An adapter it doesn't have, or a sender that isn't an address, is a mistake.
  check(merged) {
    const settings = merged.resources.email as Partial<EmailSettings> | undefined;
    const adapters = Object.keys(merged.adapters.email ?? {});
    if (settings?.adapter && !adapters.includes(settings.adapter)) {
      throw new Error(`the email resource's adapter is one of ${adapters.join(", ")}`);
    }
    for (const sender of settings?.senders ?? []) {
      if (typeof sender !== "string" || !/@[^\s@]+\.[^\s@]+>?\s*$/.test(sender.trim())) {
        throw new Error(
          `the email resource's senders are addresses, or @domain: "${String(sender)}" isn't`,
        );
      }
    }
    return emailOff(merged.resources);
  },
} satisfies Partial<Feature>;
