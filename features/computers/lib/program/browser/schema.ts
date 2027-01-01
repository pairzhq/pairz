/**
 * The browser's actions as an agent asks for them (sandbox-lite's agent
 * contract): the first sixteen names are its public ones; the rest were added
 * after. A request is a batch of 1–10, at most 48 KiB, in who's browser,
 * hidden or shown (`window`); who it's for comes from the scope, never from
 * here.
 */

export const BROWSER_ACTIONS = [
  "navigate",
  "click",
  "type",
  "read",
  "screenshot",
  "evaluate",
  "wait",
  "mouseMove",
  "mouseClick",
  "scroll",
  "keyPress",
  "web_search",
  "snapshot",
  "close",
  "download",
  "upload",
  "fill",
  "back",
  "forward",
  "reload",
  "tabs",
  "dialog",
  "control",
] as const;

export type BrowserAction = typeof BROWSER_ACTIONS[number];
