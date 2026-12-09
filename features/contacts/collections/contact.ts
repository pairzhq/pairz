/**
 * Contacts: people outside the org who talk to its agents (a WhatsApp
 * customer), one record each, `in` the space of the line they first came
 * by: that space's members read it, as they read the contact's chats there.
 * Its id says nothing about them (`c-…`): it ends up in memberships, in
 * messages' `from`, in events. The contact reads its own record, and so does
 * the agent working for them (it's shared with them on its own, as their
 * chats are), and no one else's.
 */
import { defineCollection, people } from "../../../runtime/mod.ts";
import { namesOf } from "../../access/spaces/contract.ts";
import { CONTACT } from "../contract.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ContactFields {
  // The space of the line it first came by.
  in: string;
  // Where it first came from: `whatsapp`, `voice`, `mcp`, `web`.
  via: string;
  // What it's called: its WhatsApp profile's name.
  name?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ContactFields>({
  queries: {
    /**
     * Names by id (`{ ids }`, each `contact:<id>`), as the asker reads them:
     * the spaces' `names` resource asks here for ids that start so.
     */
    names: {
      description: "Contacts' names by id (`contact:<id>`), as the asker reads them",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (contacts, params) => {
        const asked = (params as { ids?: unknown } | undefined)?.ids;
        const given = Array.isArray(asked) ? asked : [];
        const ids = [
          ...new Set(
            given.filter((id): id is string => typeof id === "string" && id.startsWith(CONTACT))
              .map((id) => id.slice(CONTACT.length)),
          ),
        ].slice(0, 500);
        if (!ids.length) return {};
        const named = namesOf(await contacts.find({ _id: { $in: ids } }) as Contact[]);
        return Object.fromEntries(
          Object.entries(named).map(([id, name]) => [`${CONTACT}${id}`, name]),
        );
      },
    },
  },
});

export type Contact = ContactFields & { _id: string };
