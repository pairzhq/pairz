/**
 * The page's code: the web host with the app's front ends, in the default
 * theme, Pairz's. The person works in their Personal space until they pick
 * another. server.ts bundles it with esbuild.
 */
import { type Client, web } from "../../hosts/web/mod.ts";
import { webShell } from "../../features/web-shell/mod.ts";
import { chatWeb } from "../../features/chat/web.ts";
import { memoryWeb } from "../../features/memory/web.ts";
import { teamWeb } from "@pairz/team/web";
import { spacesWeb } from "../../features/spaces/web.ts";
import { directoryWeb } from "@pairz/directory/web";

await web({
  root: document.getElementById("app")!,
  // directoryWeb: where the same app serves many orgs (orgs.ts), the switcher and the org's pages.
  features: [webShell, chatWeb, spacesWeb, directoryWeb, teamWeb, memoryWeb],
  start: async (client: Client) => ({
    space: (await client.call<{ space: string }>("space.personal", {})).space,
  }),
});
