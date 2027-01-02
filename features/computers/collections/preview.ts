/**
 * Previews: what a job on a space's computer serves (a port of its), at an
 * address of its own, `https://<_id>.<domain>/` on each preview domain (see
 * lib/previews.ts), the first's shown. Its id is its host's first
 * label: ten random letters and digits, then `-preview`. It lives in the
 * space (the `shared` resource: `space`), whose members see it, as they see
 * its computers; `link` lets anyone with the address open it, `members`
 * only the space's members, signed in. Who may open it changes in place:
 * its address stays.
 *
 * Published (`name`), it's also `https://<name>.<domain>/` on each publish
 * domain, open to anyone, and its job is kept running (see
 * lib/publish.ts); a custom domain (collections/domain.ts) may answer
 * for it too.
 */
import { defineCollection, people, type ReadContext } from "../../../runtime/mod.ts";
import type { Domain } from "./domain.ts";
import { publishedUrls } from "../lib/hosts.ts";
import { previewUrl } from "../lib/preview-url.ts";
import { settingsOf } from "../lib/settings.ts";
import { isIn } from "../../spaces/contract.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface PreviewFields {
  computer: string;
  space: string;
  // The computer's folder for the space, and whose jobs (`scope.who`) serve it.
  folder: string;
  who: string;
  /** @integer */
  port: number;
  // The job that serves it, when it was made from one.
  job?: string;
  // What it serves, by that job's name when it had one: what a space's Apps call it.
  title?: string;
  // The person who made it (or whose agent did).
  by: string;
  visibility: "members" | "link";
  // The name it's published under: one across the whole app, while it's published.
  name?: string;
  // When it was published.
  published?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

/** It, if its computer is still in its space (a desk there), as the web host reads it. */
async function served(found: Preview | null, ctx: ReadContext): Promise<Preview | null> {
  if (!found) return null;
  const desk = await ctx.db.collection("desk").findOne({
    computer: found.computer,
    in: found.space,
  });
  return desk ? found : null;
}

export default defineCollection<PreviewFields>({
  indexes: [["space"], ["computer"], ["name"]],
  queries: {
    /**
     * A space's previews, the newest first, each with its address (`url`)
     * and, where the app publishes, where (`publishing`: its domains, and
     * where custom domains point); a published one with its addresses on
     * each publish domain (`urls`) and its custom domains (`domains`). In
     * the org's page (`"*"`), those of every space the asker reaches but
     * Personal ones.
     */
    here: {
      description: "A space's previews, the newest first, each with its addresses",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (previews, params, ctx) => {
        const space = isIn((params as { in: string }).in);
        const settings = settingsOf(ctx);
        const domain = settings.previews?.domain;
        const found = await previews.find({ space }, { sort: { at: -1 } });
        const custom = found.some((p) => p.name)
          ? await ctx.db.collection<Domain>("domain").find({ space }, {
            sort: { at: 1 },
          })
          : [];
        const { publish } = settings;
        const publishing = publish
          ? { domains: publish.domains, ...(publish.cname ? { cname: publish.cname } : {}) }
          : undefined;
        return found.map((p) => ({
          ...p,
          ...(domain ? { url: previewUrl(domain, p._id) } : {}),
          ...(publishing ? { publishing } : {}),
          ...(p.name
            ? {
              urls: publishedUrls(p.name, settings.publish?.domains ?? []),
              domains: custom.filter((d) => d.name === p.name),
            }
            : {}),
        }));
      },
    },
    /**
     * A preview by its label, while its computer is still in its space (a
     * desk there): the web host's, as the system, for each request.
     */
    label: {
      description: "A preview by its label, while its computer is still in its space",
      run: async (previews, params, ctx) => {
        const { label } = params as { label?: string };
        return await served(await previews.findOne({ _id: String(label ?? "") }), ctx);
      },
    },
    /** The preview published under a name, on the same terms: the system's. */
    named: {
      description: "The preview published under a name, while its computer is still in its space",
      run: async (previews, params, ctx) => {
        const { name } = params as { name?: string };
        return name ? await served(await previews.findOne({ name: String(name) }), ctx) : null;
      },
    },
  },
});

export type Preview = PreviewFields & {
  _id: string;
  /** Its address, as `preview.here` gives it. */
  url?: string;
  /** Where the app publishes: its domains, and where a custom domain's CNAME points. */
  publishing?: { domains: string[]; cname?: string };
  /** Published, its addresses on each publish domain, and its custom domains. */
  urls?: string[];
  domains?: Domain[];
};
