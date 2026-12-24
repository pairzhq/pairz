/**
 * Whether a plugin may set prices here: what the app itself offers may, and
 * else only an exact version somebody at the platform has approved, by the
 * hash of its files (the `directory` resource's `pluginApproved`). Asked as
 * each install starts, and refused when nobody can say, so a plugin brought
 * from anywhere can't choose what it charges, nor make its own AI free.
 */
import type { Context } from "pairz";
import type { Plugin, Problem } from "./plugin.ts";
import { pluginsOf } from "./offered.ts";
import { digestOf } from "./record.ts";

type Directory = {
  pluginApproved?(
    version: { plugin: string; version: string; hash: string },
  ): Promise<boolean> | boolean;
};

/** What's wrong with a plugin having prices here, if anything. */
export async function unapproved(
  ctx: Pick<Context, "resources">,
  plugin: Plugin,
): Promise<Problem[]> {
  const { name, version, prices } = plugin.manifest;
  if (!prices?.length || plugin.outside) return [];
  const hash = await digestOf(plugin);
  const own = pluginsOf(ctx).find(({ manifest }) => manifest.name === name);
  if (own && await digestOf(own) === hash) return [];
  const directory = ctx.resources.directory as Directory | undefined;
  const asking = async () => await directory?.pluginApproved?.({ plugin: name, version, hash });
  const yes = await asking().catch(() => false);
  return yes === true
    ? []
    : [{ at: "plugin.json: prices", message: "the prices of this version aren't approved" }];
}
