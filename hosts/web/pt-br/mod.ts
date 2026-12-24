/**
 * Brazilian Portuguese for the web, out of the box (`pairz/web/pt-br`): a
 * feature of the page's whose `words` say every word Pairz's web front ends
 * show (chat, spaces, the shell, memory, usage, Your AI and its plans, the palette, skills,
 * routines, the API and WhatsApp, integrations,
 * the toolkit, the host: every key of hosts/web/WORDS.md), and whose `signInPage` says the
 * sign-in page's, with Pairz's pitch beside the form in Portuguese.
 *
 * ```ts
 * import { ptBR } from "pairz/web/pt-br";
 * await web({ root, features: [ptBR, webShell, chatWeb, spacesWeb, brand] });
 * // server: page: { title: "Exemplo", lang: "pt-BR", code }
 * ```
 *
 * Put it before the app's own features: words and the sign-in page merge in
 * order, so what comes after it has the last word (a phrase the app says its
 * own way, its own pitch). The page's `lang` (the server's `page` resource)
 * is what dates, numbers and plurals follow. Not here: the product packages'
 * front ends (`@pairz/directory`, `@pairz/plugins`, `@pairz/team`,
 * `@pairz/work`, each with its WORDS.md) and what the server says (emailSignIn's messages).
 */
import { defineFeature, type Feature } from "../../../runtime/mod.ts";
import { about } from "./about.ts";
import { accounts } from "./accounts.ts";
import { api } from "./api.ts";
import { chat } from "./chat.ts";
import { computers } from "./computers.ts";
import { host } from "./host.ts";
import { mcpClient } from "./mcpClient.ts";
import { memory } from "./memory.ts";
import { palette } from "./palette.ts";
import { push } from "./push.ts";
import { routines } from "./routines.ts";
import { shell } from "./shell.ts";
import { signIn } from "./sign-in.ts";
import { skills } from "./skills.ts";
import { spaces } from "./spaces.ts";
import { toolkit } from "./toolkit.ts";
import { usage } from "./usage.ts";
import { whatsapp } from "./whatsapp.ts";

export const ptBR: Feature = defineFeature({
  name: "words-pt-br",
  resources: {
    words: {
      ...accounts,
      ...api,
      ...chat,
      ...computers,
      ...host,
      ...mcpClient,
      ...memory,
      ...palette,
      ...push,
      ...routines,
      ...shell,
      ...skills,
      ...spaces,
      ...toolkit,
      ...usage,
      ...whatsapp,
    },
    signInPage: { words: signIn, about },
  },
});

export default ptBR;
