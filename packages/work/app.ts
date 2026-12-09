/**
 * Work's features, for `pairz gen`, which assembles each from its folder
 * (`features/<name>/`) into `.pairz/build/`, as it does an app's. After
 * changing a declaration, run `deno run -A ../../cli/mod.ts gen` here.
 */
import { access } from "pairz/features/access";
import { chat } from "pairz/features/agents/chat";
import { models } from "pairz/features/models";
import boards from "./.pairz/build/features/boards/mod.ts";
import documents from "./.pairz/build/features/documents/mod.ts";

export function features() {
  return [models, chat, ...access, boards, documents];
}
