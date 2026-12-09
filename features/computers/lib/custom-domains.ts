/**
 * Custom domains as their Actions reach them (`domain.claim`, `domain.verify`,
 * `domain.remove`, `domain.list`; see lib/domains.ts): people only, on the
 * published previews they may change, never as platform staff on a computer
 * that isn't theirs.
 */
import type { Context } from "../../../runtime/mod.ts";
import type { Domain } from "../collections/domain.ts";
import type { Preview } from "../collections/preview.ts";
import { fail } from "./claims.ts";
import { recordName } from "./domains.ts";
import { plainHost } from "./hosts.ts";
import { notStaffOn, previewToChange } from "./publish.ts";
import { settingsOf } from "./settings.ts";

/** Agents don't add or change domains: people do. */
export function inPeople(ctx: Context): void {
  if (ctx.actor?.kind === "agent") throw fail("Custom domains are people's to add.", "forbidden");
}

/** The DNS records a domain needs: its TXT record, and its CNAME where the app says. */
export const recordsOf = (
  ctx: Context,
  domain: Domain,
): { type: string; name: string; value: string }[] => {
  const cname = settingsOf(ctx).publish?.cname;
  return [
    ...(cname ? [{ type: "CNAME", name: domain._id, value: cname }] : []),
    { type: "TXT", name: recordName(domain._id), value: domain.token },
  ];
};

/** The published preview a name is, that the caller may change. */
export async function publishedAs(ctx: Context, name: string): Promise<Preview> {
  const found = await ctx.db.collection<Preview>("preview").findOne({ name });
  if (!found) throw fail(`Nothing here is published as ${name}.`, "not_found");
  const preview = await previewToChange(ctx, found._id);
  await notStaffOn(ctx, preview.computer);
  return preview;
}

/** A domain the caller reaches, and its published preview, which they may change. */
export async function domainToChange(
  ctx: Context,
  given: string,
): Promise<{ domain: Domain; preview: Preview }> {
  const domain = await ctx.db.collection<Domain>("domain").findOne({ _id: plainHost(given) });
  if (!domain) throw fail("No such domain here.", "not_found");
  return { domain, preview: await publishedAs(ctx, domain.name) };
}
