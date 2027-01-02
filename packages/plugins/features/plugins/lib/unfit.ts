/**
 * Everything a value gets wrong against a JSON Schema, not only the first
 * thing (as the runtime's own check, `validator`, answers a caller): a
 * plugin's maker fixes them in one go. Each says where, as a path
 * (`.workflows[0].columns`), and what, in words.
 */
import { Validator } from "@cfworker/json-schema";
import type { Problem } from "./plugin.ts";

/** What a field a closed object doesn't have is told. */
export const NO_FIELD = "there's no such field";

/** Errors that only say something inside is wrong, which is said by itself. */
const OUTER = new Set([
  "properties",
  "additionalProperties",
  "items",
  "prefixItems",
  "$ref",
  "allOf",
]);

const pathOf = (pointer: string): string =>
  pointer.replace(/^#\/?/, "").split("/").filter(Boolean)
    .map((part) => decodeURIComponent(part).replace(/~1/g, "/").replace(/~0/g, "~"))
    .map((part) => /^\d+$/.test(part) ? `[${part}]` : `.${part}`).join("");

/** A problem, and whether what it's about is something else than its reader expects, or isn't there. */
export type Unfit = Problem & { odd: boolean };

/** What stops anyone reading on; a wrong word or a number too big doesn't. */
const ODD = new Set(["type", "required", "anyOf", "oneOf"]);

export function unfit(schema: unknown, value: unknown): Unfit[] {
  const { errors } = new Validator(schema as never, "2020-12", false).validate(value);
  const said = errors.filter((e) =>
    // A field that fails is tried as one the object doesn't have, too; and what each branch of a
    // choice says of it isn't what's wrong.
    !OUTER.has(e.keyword) && !/\/(anyOf|oneOf)\/\d/.test(e.keywordLocation)
  );
  const problems = said
    .filter((e) =>
      e.keyword !== "false" ||
      !said.some((other) =>
        other.keyword !== "false" &&
        `${other.instanceLocation}/`.startsWith(`${e.instanceLocation}/`)
      )
    )
    .map((e): Unfit => {
      const at = pathOf(e.instanceLocation);
      const odd = ODD.has(e.keyword);
      const words = e.error.replace(/^Instance /, "it ").replace(/^String /, "it ")
        .replace(/\.$/, "");
      if (e.keyword === "false") return { at, message: NO_FIELD, odd };
      if (e.keyword === "required") {
        return { at: `${at}.${/"([^"]+)"/.exec(e.error)?.[1]}`, message: "it's missing", odd };
      }
      if (e.keyword === "enum") {
        const [, given] = /any of \[(.*)\]/.exec(e.error) ?? [];
        return { at, message: `it's one of ${given?.replaceAll(",", ", ")}`, odd };
      }
      return { at, message: words, odd };
    });
  return problems.filter((p, i) =>
    problems.findIndex((q) => q.at === p.at && q.message === p.message) === i
  );
}
