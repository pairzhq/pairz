/**
 * Work's plugins, for `pairz gen`, which assembles each from its folder
 * (`plugins/<name>/`) into `.pairz/build/`, as it does an app's. After
 * changing a declaration, run `deno run -A ../../cli/mod.ts gen` here.
 */
import { access } from "pairz/plugins/access";
import { chat } from "pairz/plugins/agents/chat";
import { models } from "pairz/plugins/models";
import boards from "./.pairz/build/plugins/boards/mod.ts";
import documents from "./.pairz/build/plugins/documents/mod.ts";

export function plugins() {
  return [models, chat, ...access, boards, documents];
}
