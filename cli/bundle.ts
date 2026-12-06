/**
 * `pairz bundle <entry> --out <file.json> [--single]`: the browser's code
 * bundled ahead of time (esbuild, as `bundle` from `pairz/web/node` does on
 * a page's first request), written as JSON, `{ entry, files }`: what a
 * page's `code` takes as it is. For a host that can't bundle as it serves
 * (Workers: `import code from "./dist/page.json"`). `--single` makes one
 * file, lazy imports inlined: a widget's (`widgetsOf`).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { bundle } from "../hosts/web/node/bundle.ts";

export async function bundleTo(
  root: string,
  entry: string,
  out: string,
  options: { single?: boolean } = {},
): Promise<void> {
  const code = await bundle(resolve(root, entry), { split: !options.single });
  const to = resolve(root, out);
  await mkdir(dirname(to), { recursive: true });
  const text = JSON.stringify(code);
  await writeFile(to, text);
  const files = Object.keys(code.files).length;
  console.log(
    `pairz bundle: ${entry} → ${relative(root, to)} (${files} file${files === 1 ? "" : "s"}, ` +
      `${Math.round(text.length / 1024)} KiB)`,
  );
}
