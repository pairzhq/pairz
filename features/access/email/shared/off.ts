/**
 * Whether email is off as the app sets it, and why: no adapter chosen, a delivery adapter
 * missing what it needs (resend's key, smtp's host, a from), or mail kept on this machine
 * (`console`, `capture`) while the app's links say it's somewhere public. Off, nothing is sent:
 * `email.send` refuses, and the feature's check says so once at start.
 */
import { nearby } from "../../../../runtime/mod.ts";
import type { EmailSettings } from "../contract.ts";

/** The app's origin, when its `links` resource says it's somewhere public (not this machine's network). */
export const publicOrigin = (resources: Record<string, unknown>): string | undefined => {
  const origin = (resources.links as { origin?: unknown } | undefined)?.origin;
  if (typeof origin !== "string" || !origin) return undefined;
  try {
    return nearby(new URL(origin).hostname) ? undefined : origin;
  } catch {
    return origin;
  }
};

export function emailOff(resources: Record<string, unknown>): string | undefined {
  const settings = resources.email as Partial<EmailSettings> | undefined;
  if (!settings?.adapter) {
    return "off until the email resource names its adapter (console on a laptop)";
  }
  if (settings.adapter === "resend" && (!settings.apiKey || !settings.from)) {
    return "off until the email resource's resend adapter has its apiKey and from";
  }
  if (settings.adapter === "smtp" && (!settings.smtp?.host || !settings.from)) {
    return "off until the email resource's smtp adapter has its from, and smtp: { host }";
  }
  if (settings.adapter === "sendmail" && !settings.from) {
    return "off until the email resource's sendmail adapter has its from";
  }
  const origin = publicOrigin(resources);
  if (settings.adapter === "capture" && origin && settings.capture?.allowPublicOrigin !== true) {
    return `off: the capture adapter keeps messages here, and the app's links origin (${origin}) ` +
      "is public. Use a delivery adapter, or set email.capture.allowPublicOrigin for a test";
  }
  if (settings.adapter === "console" && origin) {
    return `off: the console adapter writes mail to the log, for a laptop, and the app's links ` +
      `origin (${origin}) is public: send with resend (or an adapter of your own)`;
  }
  return undefined;
}
