/**
 * Spaces' web front end. In the sidebar, the spaces you reach as a tree:
 * each a link to its page, with what other front ends show under it once
 * unfolded (`spaceSidebar`: its latest chats), making a new one, and those
 * archived, apart and folded; over it, invitations to you, to join or
 * decline (and on home, through chat's `home` resource). A space's page
 * (`/space/<id>`): its header, then the tabs front ends add (`spaceTabs`),
 * of which this one adds Members (who's in it, by kind: people, agents as
 * chat shows them, spaces; inviting, and the invitations waiting; requests
 * to join) and Settings (its name, which agent answers its new chats,
 * archiving it, leaving it). Adding to a space is one surface
 * (`space.invite`): People, then the kinds other front ends add
 * (`spaceInvite`: team's Agents). And the side panel beside a chat (the
 * web shell's `panel`): the chat's space, its tabs compact. A message
 * refused for naming agents that don't answer in its space (chat's
 * `refusals`, `not_here`): who, and adding them there to send it.
 *
 * In the command palette (the web shell's `palette`): spaces to go to, what
 * to do with the one you're in, a new one, and invitations; and the space
 * picker every "Move to…" opens (`space.pick`, a step's View). The resource
 * kinds are in contract.ts. Add it beside the web shell.
 *
 * Where the app serves many orgs, two sections of the org's page (the web
 * shell's `orgSettings`): About (its name, renamed by its owners; your role;
 * what its owners and admins can see) and Members (its people and their
 * roles; for its owners and admins, inviting by email, the invitations
 * waiting, changing roles and taking someone out, handing over the spaces
 * only they managed). Owners and admins reach every space; the sidebar
 * lists the ones they're in, and the rest of the org's apart.
 *
 * On the rail, the sidebar folded (the web shell's), the spaces in use are a
 * face each (`spaces.rail`), and invitations one mark (`invitations.rail`).
 */
import type { Feature } from "../../runtime/mod.ts";

export default { requires: ["spaces", "web-shell"] } satisfies Partial<Feature>;
