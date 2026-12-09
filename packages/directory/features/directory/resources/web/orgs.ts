// The web shell's `orgs` slot: the switcher, on the rail, beside every page, and its hook.
import { useShellOrgs } from "../../lib/web/switcher.tsx";

export default {
  switcher: "orgs.switcher",
  rail: "orgs.rail",
  overlay: "orgs.overlay",
  use: useShellOrgs,
};
