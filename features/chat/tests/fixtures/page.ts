/**
 * A page's code, as an app's browser entry writes it: the web host, with chat's front end
 * beside the shell. run-code.test.ts bundles it, to check what a browser gets of chat.
 */
import { web } from "../../../../hosts/web/mod.ts";
import { webShell } from "../../../web-shell/mod.ts";
import { chatWeb } from "../../web.ts";

await web({ root: document.getElementById("app")!, features: [webShell, chatWeb] });
