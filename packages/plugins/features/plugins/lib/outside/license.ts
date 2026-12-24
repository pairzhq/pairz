/**
 * What a folder's license is, as far as its files say: the name its manifest
 * gives, or the one its license's text is known by. Whether copies of it may
 * be shared follows only from a license that's known to let them: one that
 * isn't found, or isn't known, says no.
 */
import { plainWords } from "./hidden.ts";

export type License = {
  /** `MIT`, as licenses are named (SPDX); as it's written, for one that isn't known. */
  name: string;
  /** Whether it lets copies be shared. */
  shares: boolean;
  /** The file it's in, when there's one. */
  file?: string;
};

/** Licenses that let copies be shared, and words only their text has. */
const KNOWN: [name: string, words?: RegExp][] = [
  ["Apache-2.0", /apache license,?\s+version 2\.0/i],
  ["MPL-2.0", /mozilla public license,?\s+(version\s+)?2\.0/i],
  ["AGPL-3.0", /^[\s\S]{0,200}gnu affero general public license/i],
  ["LGPL-3.0", /^[\s\S]{0,200}gnu lesser general public license/i],
  ["GPL-3.0", /^[\s\S]{0,200}gnu general public license[\s\S]{0,80}version 3/i],
  ["GPL-2.0", /^[\s\S]{0,200}gnu general public license[\s\S]{0,80}version 2/i],
  ["MIT", /permission is hereby granted, free of charge,[\s\S]{0,400}\bsublicense\b/i],
  ["ISC", /permission to use, copy, modify, and(\/or)? distribute this software/i],
  ["BSD-3-Clause", /redistribution and use in source and binary forms[\s\S]*neither the name/i],
  ["BSD-2-Clause", /redistribution and use in source and binary forms/i],
  ["Unlicense", /this is free and unencumbered software released into the public domain/i],
  ["CC0-1.0", /cc0 1\.0 universal/i],
  ["CC-BY-4.0", /creative commons attribution 4\.0/i],
  ["CC-BY-SA-4.0", /creative commons attribution-sharealike 4\.0/i],
  ["0BSD"],
  ["BSL-1.0"],
  ["Zlib"],
];

/** `GPL-3.0-or-later` is the `GPL-3.0`. */
const plain = (name: string) => name.trim().toLowerCase().replace(/-(only|or-later)$|\+$/, "");

const known = (name: string) => KNOWN.find(([one]) => plain(one) === plain(name))?.[0];

/** The license, from what the manifest says and the license's file; undefined when neither is there. */
export function licenseOf(
  said: unknown,
  file?: { path: string; text: string },
): License | undefined {
  const name = plainWords(typeof said === "object" ? (said as { type?: unknown })?.type : said, 80);
  const where = file ? { file: file.path } : {};
  if (name) return { name: known(name) ?? name, shares: known(name) !== undefined, ...where };
  if (!file) return undefined;
  // What tells one is at its start: a text made long is only slow to read.
  const text = file.text.slice(0, 20_000);
  // One with terms added isn't the one it starts as.
  const more =
    /commons clause|non-?commercial|all rights reserved[\s\S]{0,200}(may not|prohibited)/i;
  const found = more.test(text) ? undefined : KNOWN.find(([, words]) => words?.test(text));
  return { name: found?.[0] ?? file.path, shares: found !== undefined, ...where };
}
