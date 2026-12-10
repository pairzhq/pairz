/**
 * What only the computers feature's server entry (`pairz/features/computers`)
 * exports: where the computer program is downloaded from
 * (`computerDownloads`), and its pool mode as code (`startPool`). They need
 * Node's built-ins and the computer program, which a browser can't load, and a
 * bundler follows even a lazy `import()`: so they're here, not in
 * contract.ts, which the web front end exports too. Each loads its code when
 * called, so the server's entry stays light.
 */
import type { Feature } from "../../runtime/mod.ts";
import type { Pool, PoolOptions } from "./lib/program/pool.ts";

/**
 * The app's downloads of the computer program, as a feature (see
 * lib/downloads.ts): this Pairz's release on GitHub by default, a release
 * folder of its own (`{ dir }`, served at `/computer/download/`), or one at
 * a URL (`{ url }`).
 *
 * ```ts
 * features: [...features, await computerDownloads()]
 * ```
 */
export async function computerDownloads(
  from?: { dir: string } | { url: string },
): Promise<Feature> {
  const { computerDownloads } = await import("./lib/downloads.ts");
  return await computerDownloads(from);
}

/**
 * The computer program's pool mode, as code: what each VM of an app's pool
 * of hosted computers runs (`computer pool`, see lib/program/pool.ts),
 * started in a process of the app's own instead: a local host's VMs in
 * development, and tests. The program's command line is
 * lib/program/main.ts.
 */
export async function startPool(options: PoolOptions): Promise<Pool> {
  const { startPool } = await import("./lib/program/pool.ts");
  return await startPool(options);
}
