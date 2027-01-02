/**
 * Spaces: who reaches what, for every collection that shares its documents.
 *
 * - **Spaces** see what the org has (a document of a shared collection says which
 *   see it, or the one it's in: `in`), and have members: people, or other spaces, each with a role.
 *   A space that's a member of another draws on it. Everyone has a Personal
 *   space (`space.personal`); shared spaces are for working with others,
 *   and those who manage one rename it (`space.rename`).
 * - **Invitations:** people join a shared space by accepting an invitation
 *   to the email they sign in with (`invitation.send`, `invitation.accept`,
 *   `invitation.decline`); sending one never says if the address has an
 *   account. A request someone makes to join is granted (`request.grant`).
 * - **Agents work where their list says** (`in`: lib/agents.ts): one space,
 *   several, or all of them and new ones. Who manages every space on it
 *   changes it (`seen.set`); who manages one takes out, or brings in, an
 *   agent the app declares or all spaces have. The app's default agents work
 *   everywhere until someone says otherwise. Chat asks who works at a place
 *   through its `roster` resource (`space.roster`): only they answer there,
 *   the space's default responder, or the org's, first (`space.agent`).
 * - **Reach:** an actor reaches the spaces they're a member of, and the
 *   spaces those draw on, with what the roles along the path allow. An agent
 *   acting for someone (`actor.for`) reaches what both reach. A space with
 *   the public as a viewer is read by everyone: the public, and every person,
 *   contact and agent, member or not (it isn't listed among their spaces).
 * - **Until a time:** `member.set` with `until` (ISO 8601) gives a
 *   membership an end: past it, reach ignores it, and a timer removes it
 *   (`member.expire`, the system's). Set again without one, it lasts.
 * - **Rules** (the runtime's guard, lib/rules.ts): what the org has is read
 *   where a space you're in sees it, and worked on where you may write in one;
 *   it's made, taken away, and shown to others (`seen.set`) by who may in every
 *   space that sees it: what all spaces see (`*`), by who runs the org. A
 *   document shared on its own is reached through its own members. A query
 *   naming a space it reaches is sent to the store as it is.
 * - **Where an agent's work goes** (lib/labels.ts): it reads only what both
 *   its destination and its asker reach (a space and what it draws on; a
 *   chat shared with a contact, and what its space lets contacts read; its
 *   person's own Personal space, all they reach), so its answer there shows
 *   nobody what they couldn't see. Writing anywhere whose readers don't all
 *   reach that is a share: refused (`needs_approval`) until its person says
 *   yes. In front of a contact, trusted code goes beyond its caller only for
 *   an Action a contact may call: a contact can't steer an agent's tools past
 *   what everyone in the conversation may do (refused, it "goes beyond what
 *   everyone in this conversation may see"). An agent's turn is a Processor,
 *   so its tools run in a Processor's job: what the app's own rules do on
 *   their own when an event comes (moving a contact's chat to people on an
 *   agent's reply) is a Processor that declares a grant (`as`), acting for
 *   nobody, which this doesn't ask about; every other Processor runs as the
 *   event's actor, as the agent's tools do. An agent's messages say which
 *   other spaces its work read (`drew`), on the record, never a gate.
 * - **People by name:** each person's profile (collection `profile`: their
 *   name and picture, as sign-in verified them, kept as it changes), which
 *   anyone in the org reads; wherever an id would show, the name does
 *   (`nameOf`, `withNames` in the contract).
 * - **Where you are:** with the chat feature, agents are told the space a
 *   conversation is in, its members and what it draws on (`where` context),
 *   and each turn, the other spaces they can read for their person
 *   (`elsewhere` context), to look in when what they need isn't here.
 *
 * - **The app's own spaces** (the `spaces` resource, by id: a name and its
 *   agents) are made and kept by the system when something needs them
 *   (`space.keep`), owned by no person; people neither rename them nor take
 *   their agents out.
 * - **The org's people** (`org.*`): everyone in the org has a role there
 *   (owner, admin, finance, member, guest; see lib/reach.ts), and nobody
 *   is in it until they're let in. With the directory, an org's maker owns
 *   it. An app serving one org names its people in the `orgPeople` resource,
 *   by id or the email they sign in with, each with the role they join with
 *   (`{ "ana@example.com": "owner" }`): they're let in as they're made or
 *   sign in, and keep a role they have (`org.role` changes it).
 *
 * Collections opt in through the `shared` resource:
 *
 * ```ts
 * resources: { shared: { note: { list: true } } }  // who sees each: `in`, a list of spaces
 * resources: { shared: { comment: { part: "note" } } }  // part of one: goes with it
 * resources: { shared: { desk: {} } }  // each in one space: `in`, a space's id
 * resources: { roles: { commenter: ["read"] } }  // more roles, as verbs
 * ```
 */
import type { Feature } from "../../runtime/mod.ts";
import { labels } from "./lib/labels.ts";
import { ORG_ROLES } from "./lib/reach.ts";
import { rules } from "./lib/rules.ts";

export default {
  // Invitations match people by the email they signed in with.
  requires: ["identity"],
  guard: rules,
  // Up to rc.134 agents were members of the spaces they worked in.
  upgrades: ["member.upgradeAgents"],
  labels,
  // The people an app names in its org (`orgPeople`) join with an org role, in an app serving one.
  check(merged) {
    const named = Object.entries(merged.resources.orgPeople ?? {});
    for (const [who, role] of named) {
      if (!(ORG_ROLES as readonly unknown[]).includes(role)) {
        throw new Error(
          `orgPeople: ${who} joins as ${role}, not an org role (${ORG_ROLES.join(", ")})`,
        );
      }
    }
    if (named.length && merged.resources.org) {
      throw new Error("orgPeople is for an app serving one org: the directory says who's in each");
    }
  },
} satisfies Partial<Feature>;
