/**
 * Two of a part side by side: as it is, and as a plugin would write it.
 * Whether they agree tells one the plugin wrote from one someone changed,
 * and where they don't is what a person reads to choose between them. Pure.
 */
import type { Its } from "./kinds/kind.ts";

/** Where two of a part differ: which of its fields (or files), and each one's text. */
export type Difference = { what: string; yours: string; theirs: string };

const object = (value: unknown): value is Its =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Nothing there, however it's written. */
const nothing = (value: unknown): boolean =>
  value === undefined || value === null || value === "" ||
  (Array.isArray(value) && !value.length) || (object(value) && !Object.keys(value).length);

/** Whether two values say the same: a field left out is one that's empty, and text is trimmed. */
export function agrees(one: unknown, other: unknown): boolean {
  if (nothing(one) || nothing(other)) return nothing(one) && nothing(other);
  if (typeof one === "string" && typeof other === "string") return one.trim() === other.trim();
  if (Array.isArray(one) && Array.isArray(other)) {
    return one.length === other.length && one.every((value, i) => agrees(value, other[i]));
  }
  if (object(one) && object(other)) {
    return [...new Set([...Object.keys(one), ...Object.keys(other)])]
      .every((key) => agrees(one[key], other[key]));
  }
  return one === other;
}

const said = (value: unknown): string =>
  nothing(value)
    ? ""
    : typeof value === "string"
    ? value
    : Array.isArray(value) && value.every((one) => typeof one === "string")
    ? value.join("\n")
    : JSON.stringify(value, null, 2);

/**
 * Where `yours` (what's there; nothing, for one that's gone) isn't what
 * `theirs` says, field by field, and a skill's files path by path.
 */
export function differences(yours: Its | undefined, theirs: Its): Difference[] {
  const filesOf = (its?: Its) => object(its?.files) ? its.files : {};
  const between = (one: Its, other: Its, keys: string[]) =>
    keys.filter((what) => !agrees(one[what], other[what]))
      .map((what) => ({ what, yours: said(one[what]), theirs: said(other[what]) }));
  const [mine, its] = [filesOf(yours), filesOf(theirs)];
  return [
    ...between(yours ?? {}, theirs, Object.keys(theirs).filter((what) => what !== "files")),
    ...between(mine, its, [...new Set([...Object.keys(its), ...Object.keys(mine)])]),
  ];
}
