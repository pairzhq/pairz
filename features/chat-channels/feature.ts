/**
 * Channels, ready made: a feature for the page that shows a space's threads as
 * channels (Slack-like) instead of chats (ChatGPT-like). A space's few named,
 * long-lived threads, listed by name under it; each added by name, from the
 * list ("Add channel") or the space's header, nowhere else; every space
 * starts with "general", which stays; opening a space goes back to the
 * channel last open there. Routine runs, side work agents started and chats
 * from before are listed apart, under "Other conversations"; renaming one
 * makes it a channel. Same threads either way (chat's lib/threads.ts): only how
 * they're presented changes.
 *
 * ```ts
 * // the page
 * import { chatChannels } from "pairz/features/chat-channels";
 * import { chatChannelsPtBr } from "pairz/features/chat-channels-pt-br";
 * import { chatWeb } from "pairz/features/chat/web";
 * await web({ root, features: [webShell, chatWeb, spacesWeb, chatChannels] });
 * // in Portuguese, after ptBR: [ptBR, webShell, chatWeb, spacesWeb, chatChannels, chatChannelsPtBr]
 * // the server, so agents start new threads only when asked, and every shared space starts
 * // with "general", made with it
 * chat: { channels: true, starter: "general" }
 * ```
 *
 * Its words are chat's and spaces' (`chat.*`, `spaces.*`), said of channels:
 * an app changes any of them after it, as every word.
 */
import type { Feature } from "../../runtime/mod.ts";

export default {} satisfies Partial<Feature>;
