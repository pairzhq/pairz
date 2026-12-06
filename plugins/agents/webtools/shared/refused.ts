/**
 * What webTools refuse with: words for the model that asked (a private
 * address, a page too large, a search that timed out), so public failures.
 */
import { failure } from "../../../../runtime/mod.ts";

export const refused = (code: string, message: string): Error =>
  failure(code, message, { public: true });
