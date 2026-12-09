/**
 * Spaces: who reaches what, for every collection that shares its documents.
 *
 * - **Spaces** hold documents (a document of a shared collection is `in` one)
 *   and have members: people, agents, or other spaces, each with a role.
 *   A space that's a member of another draws on it. Everyone has a Personal
 *   space (`space.personal`); shared spaces are for working with others,
 *   and those who manage one rename it (`space.rename`).
 * - **Invitations:** people join a shared space by accepting an invitation
 *   to the email they sign in with (`invitation.send`, `invitation.accept`,
 *   `invitation.decline`); sending one never says if the address has an
 *   account. A request someone makes to join is granted (`request.grant`).
 * - **Agents are members:** each one on its own (`agent:maya`), a viewer
 *   or an editor. A new space starts with the app's default agents, the
 *   first answering its new chats (`space.agent` changes which); a manager
 *   adds any agent they've met. Chat asks who works in a space through its
 *   `roster` resource (`space.roster`): only they answer there.
 * - **Reach:** an actor reaches the spaces they're a member of, and the
 *   spaces those draw on, with what the roles along the path allow. An agent
 *   acting for someone (`actor.for`) reaches what both reach. A space with
 *   the public as a viewer is read by everyone: the public, and every person,
 *   contact and agent, member or not (it isn't listed among their spaces).
 * - **Until a time:** `member.set` with `until` (ISO 8601) gives a
 *   membership an end: past it, reach ignores it, and a timer removes it
 *   (`member.expire`, the system's). Set again without one, it lasts.
 * - **Rules** (the runtime's guard): reads of a shared collection only see
 *   what's reached; inserts and what writes leave must be in a space you may
 *   write; a document shared on its own is reached through its own members.
 *   A query naming a space it reaches is sent to the store as it is.
 * - **Where an agent's work goes** (labels.ts): it reads only what both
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
 *   (owner, admin, finance, member, guest; see shared/reach.ts), and nobody
 *   is in it until they're let in. With the directory, an org's maker owns
 *   it. An app serving one org names its people in the `orgPeople` resource,
 *   by id or the email they sign in with, each with the role they join with
 *   (`{ "ana@example.com": "owner" }`): they're let in as they're made or
 *   sign in, and keep a role they have (`org.role` changes it).
 *
 * Collections opt in through the `shared` resource:
 *
 * ```ts
 * resources: { shared: { note: {} } }            // documents say where: `in`
 * resources: { shared: { board: { field: "space" } } }
 * resources: { roles: { commenter: ["read"] } }  // more roles, as verbs
 * ```
 */
import { defineFeature, type Feature } from "../../../runtime/mod.ts";
import { agentAction, rosterAction } from "./actions/agents.ts";
import { createAction } from "./actions/create.ts";
import { keepAction } from "./actions/keep.ts";
import { archiveAction } from "./actions/archive.ts";
import { canAction } from "./actions/can.ts";
import { leaveAction } from "./actions/leave.ts";
import {
  acceptInvitationAction,
  declineInvitationAction,
  sendInvitationAction,
} from "./actions/invitation.ts";
import { expireMemberAction, removeMemberAction, setMemberAction } from "./actions/member.ts";
import {
  inviteToOrgAction,
  joinOrgAction,
  orgInvitesAction,
  orgMeAction,
  orgPeopleAction,
  orgRoleAction,
  orgSeatsAction,
  orgSummaryAction,
  removeFromOrgAction,
  renameOrgAction,
  uninviteAction,
} from "./actions/org.ts";
import { personalAction } from "./actions/personal.ts";
import { renameAction } from "./actions/rename.ts";
import { labels } from "./shared/labels.ts";
import { invitation } from "./collections/invitation.ts";
import { member } from "./collections/member.ts";
import { request } from "./collections/request.ts";
import { denyAction, grantAction } from "./actions/request.ts";
import { tools } from "./resources/tools.ts";
import { space } from "./collections/space.ts";
import { rules } from "./shared/rules.ts";
import { agentGoneProcessor } from "./processors/agent-gone.ts";
import { orgPeopleProcessor } from "./processors/org-people.ts";
import { profileProcessor } from "./processors/profile.ts";
import { ORG_ROLES } from "./shared/reach.ts";
import { profile } from "./collections/profile.ts";
import { PROFILE } from "./shared/names.ts";
import { elsewhereView } from "./views/elsewhere.ts";
import { whereView } from "./views/where.ts";

export type { Invitation } from "./collections/invitation.ts";
export type { DirectoryPort } from "./actions/org.ts";
export type { Member } from "./collections/member.ts";
export type { Reached, Space } from "./collections/space.ts";
export type { SpaceAgents, SpaceInvite, SpaceMembers, SpaceSidebar, SpaceTab } from "./contract.ts";
export type { Request } from "./collections/request.ts";
// People by name, wherever an id would show (see shared/names.ts).
export {
  idsIn,
  nameOf,
  namesFor,
  namesIn,
  namesOf,
  type NamesResource,
  type NamesSource,
  picturesIn,
  PROFILE,
  withNames,
} from "./shared/names.ts";
export {
  memberKey,
  ORG,
  ORG_ROLES,
  type OrgRole,
  orgRoleOf,
  type Reach,
  reachOf,
  ROLES,
  type Verb,
} from "./shared/reach.ts";
export type { Shared } from "./shared/rules.ts";
export type { DeclaredSpace } from "./shared/declared.ts";

export const spaces: Feature = defineFeature({
  name: "spaces",
  // Invitations match people by the email they signed in with.
  requires: ["identity"],
  collections: { space, member, request, invitation, profile },
  actions: {
    "space.create": createAction,
    "space.keep": keepAction,
    "space.personal": personalAction,
    "space.rename": renameAction,
    "space.can": canAction,
    "space.leave": leaveAction,
    "space.archive": archiveAction,
    "space.agent": agentAction,
    "space.roster": rosterAction,
    "member.set": setMemberAction,
    "member.remove": removeMemberAction,
    "member.expire": expireMemberAction,
    "org.join": joinOrgAction,
    "org.role": orgRoleAction,
    "org.remove": removeFromOrgAction,
    "org.me": orgMeAction,
    "org.people": orgPeopleAction,
    "org.seats": orgSeatsAction,
    "org.invite": inviteToOrgAction,
    "org.invites": orgInvitesAction,
    "org.uninvite": uninviteAction,
    "org.summary": orgSummaryAction,
    "org.rename": renameOrgAction,
    "invitation.send": sendInvitationAction,
    "invitation.accept": acceptInvitationAction,
    "invitation.decline": declineInvitationAction,
    "request.grant": grantAction,
    "request.deny": denyAction,
  },
  guard: rules,
  labels,
  // Where a conversation is, in agents' prompts (with the chat feature), and
  // each turn, where else they can read for their person.
  views: {
    "context:where": whereView,
    "context:elsewhere": elsewhereView,
  },
  resources: {
    context: { where: { place: "system" }, elsewhere: { place: "turn" } },
    tools,
    // Who works in a space, for chat: its agents.
    roster: { spaces: { action: "space.roster" } },
    // Where people's names are, for whatever shows a person (pages, agents' prompts).
    names: { people: { collection: PROFILE } },
    // Spaces by name on Usage (a Personal space says whose it is).
    usageNames: {
      space: { tag: "tags.space", collection: "space", field: "name", owner: "owner" },
    },
  },
  processors: {
    "spaces.agentGone": agentGoneProcessor,
    "spaces.profile": profileProcessor,
    "spaces.orgPeople": orgPeopleProcessor,
  },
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
});

export default spaces;
