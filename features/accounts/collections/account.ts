/**
 * Accounts: one per person and provider. Who it is there (a label, a plan),
 * how it stands, when it was signed in and renewed; and its tokens, a
 * private field (sealed, with the app's key): no actor's read and no View
 * gets them, only the feature's own Actions. Its changes record no events,
 * since a lifecycle event copies the whole document: `account.changed` says
 * what happened instead, with nothing secret in it. Each person reads only
 * their own (the feature's rule).
 *
 * Queries, for people: `account.providers`, what can be connected and how.
 */
import { defineCollection, people, type ReadContext } from "../../../runtime/mod.ts";
import type { ProviderShown } from "../contract.ts";
import { providersOf } from "../lib/settings.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface AccountFields {
  person: string;
  provider: string;
  // Status, spelled out: its doc comment would be a description the schema never had.
  status: "connected" | "needs_reconnect" | "revoked";
  label: string;
  plan?: string;
  problem?: string;
  connected: string;
  refreshed?: string;
  expires?: string;
  // How many times its tokens were written: a renewal writes only over what it read.
  /** @integer */
  rev?: number;
  // Open: its tokens are a private field beside these.
  [field: string]: unknown;
}

export default defineCollection<AccountFields>({
  events: false,
  private: ["tokens"],
  indexes: [["person"]],
  queries: {
    /** The providers people can connect, as the page shows them: never their clients' secrets. */
    providers: {
      description: "The providers people can connect, as the page shows them",
      allow: people,
      run: (_, __, ctx: ReadContext): ProviderShown[] =>
        Object.entries(providersOf(ctx)).map(([name, p]) => ({
          name,
          title: p.title,
          allows: p.allows,
          ...(p.note ? { note: p.note } : {}),
          ...(p.icon ? { icon: p.icon } : {}),
          ...(p.oauth.redirect ? { paste: p.oauth.redirect } : {}),
          ...(p.models?.length ? { models: p.models } : {}),
        })),
    },
  },
});

export type AccountDoc = AccountFields & {
  _id: string;
  tokens?: unknown;
};
