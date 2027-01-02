/**
 * The MCP client feature's contract: its settings, what a connection looks like, and why a key
 * can't go in a header (`headerProblem`), for a feature that says one.
 */
import type { Seen } from "../spaces/contract.ts";

export { headerProblem } from "./lib/header.ts";

export type PreregisteredClient = {
  clientId: string;
  clientSecret?: string;
  /**
   * The MCP servers (their origins) this client signs in to. Any server can
   * name any authorization server: without this list, a hostile one could have
   * people sign the app's client in and receive the token.
   */
  servers: string[];
};

export type McpClientSettings = {
  /**
   * The app's public address. Its client metadata document and its OAuth
   * callback live under it. Sign-in needs it.
   */
  url?: string;
  /** What connections' tokens are sealed with at rest (accounts' sealing). */
  key?: string;
  /** What authorization servers see the app called. */
  clientName?: string;
  /** Clients registered by hand, by authorization server (its issuer). */
  clients?: Record<string, PreregisteredClient>;
  /**
   * Development only: also reach MCP and authorization servers on this
   * machine (`localhost`, `127.0.0.1`), over plain http. Never in production.
   */
  loopback?: boolean;
  /** Disable agent tools and invocation, for apps where chat cannot isolate MCP results. */
  settingsOnly?: boolean;
  /** How long one request may take (30 s). */
  timeout?: number;
  /** The most one response may be (1 MB). */
  maxBytes?: number;
  /** The most of a tool's result an agent is given (100 KB). */
  maxResult?: number;
  /** The most tools one connection offers (500). */
  maxTools?: number;
};

/** A tool as a connection's server last listed it. */
export type McpTool = {
  /** What agents call it: `<connection>_<tool>`. */
  as: string;
  /** What its server calls it. */
  name: string;
  description: string;
  input: Record<string, unknown>;
  annotations?: {
    readOnly?: boolean;
    destructive?: boolean;
    idempotent?: boolean;
    openWorld?: boolean;
  };
};

/**
 * Tools a server listed that a connection didn't load: past the most it
 * offers (`limit`: `maxTools`, never read), or `unusable` (no name, a schema
 * or header it can't take, a name already taken).
 */
export type McpNotLoaded = { limit: number; unusable: number };

export type McpStatus = "signing_in" | "connected" | "needs_reconnect";

/**
 * Why a connection needs its person to sign in again (its `reason`, beside
 * `problem`, a sentence to show them): the server ended its sign-in
 * (`revoked`), or it ran out with nothing to renew it with (`expired_no_refresh`).
 */
export type McpReconnectReason = "revoked" | "expired_no_refresh" | "changed" | "signed_out";

/**
 * How an integration (a catalog entry) is used once installed: each person
 * signs in with their own account (`each`, the default); a space's manager
 * signs in once for everyone there (`space`, a service account); or nobody
 * signs in (`none`: a server that answers anyone, like a public search).
 */
export type McpInstallMode = "each" | "space" | "none";

/**
 * Where an integration stands for one person, in one place: `ready` (their
 * agents use it, signed in `as` someone, or as nobody), `needs_you` (they
 * connect it, turn it on, or sign in again), `needs_setup` (it needs a client
 * registered at its sign-in server first, and they may give one), or
 * `waiting` on someone else (`waitingOn`): a space's manager, or the org's
 * owners and admins (their setup, or their yes).
 */
export type McpIntegrationState = "ready" | "needs_you" | "needs_setup" | "waiting";

/**
 * Where a server without a sign-in wants its key: the header's name, and how
 * the key is written in it, `{key}` standing for it (`Token {key}`; the key
 * alone, unless said). Without one, a key goes in as `Authorization: Bearer`.
 */
export type McpHeader = {
  /**
   * @minLength 1
   * @maxLength 100
   */
  name: string;
  /** @maxLength 200 */
  format?: string;
};

/** Whom an integration waits on: a space's manager, or the org's owners and admins. */
export type McpWaitingOn = "manager" | "admin";

/** One integration as `mcp.here` answers it: its catalog entry, and where it stands for the caller. */
export type McpIntegration = {
  /** Its catalog entry (none for a connection from before the catalog). */
  server?: string;
  name: string;
  url: string;
  /** Who sees it: spaces (one's own, their Personal space), or all of them (`*`). */
  in: Seen;
  mode: McpInstallMode;
  state: McpIntegrationState;
  waitingOn?: McpWaitingOn;
  /** Whose sign-in its agents use, when it's ready on one. */
  as?: { id: string; name: string; mine: boolean };
  /** The connection its agents use here, or the caller's own that needs them. */
  connection?: string;
  /** Whether the caller may set it up, change or uninstall it. */
  manage: boolean;
  /** Its own client, for who may change it: never the secret. */
  clientId?: string;
  hasSecret?: boolean;
  /** It takes a key, in this header: whoever connects it pastes theirs. */
  header?: McpHeader;
  /** What the caller lets agents do with it without asking. */
  allowed?: McpAllowed[];
};

/**
 * A tool the caller lets an agent use without asking again: always, in one
 * conversation (`thread`), or whenever a routine of theirs runs (`origin`).
 * Taken back with chat's `chat.forgetGrant`, by its `grant`.
 */
export type McpAllowed = {
  grant: string;
  tool: string;
  /** The agent, and what it's shown as. */
  agent: string;
  name: string;
  for: "always" | "thread" | "origin";
  at: string;
};

/**
 * What an integration's tool uses that its people pay for (an outside
 * service's own meter), and where its answer says how much: each quantity's
 * field in the structured part (`pages`, or `usage.pages`), and its cost's
 * (USD). Each call is then on the record as a use of that `type`. A tool
 * reports; what's charged for it is never the tool's to say.
 *
 *   { tool: "audit_site", type: "audit", quantities: { pages: "pages" }, cost: "cost" }
 */
export type McpUsage = {
  /** @maxLength 500 */
  tool: string;
  /** @maxLength 40 */
  type: string;
  quantities: Record<string, string>;
  /** @maxLength 600 */
  cost?: string;
};

/** A catalog entry's: `pending`, waiting for the org's yes (nothing reaches it), or `approved`. */
export type McpServerStatus = "pending" | "approved";

/**
 * Whether a space's managers install its own servers: freely (`allowed`),
 * once an org owner or admin says yes (`approval`, the default), or not at
 * all (`off`: only the org's own servers). Personal spaces included.
 */
export type McpSpacesPolicy = "allowed" | "approval" | "off";

/** What `mcp.look` answers: a server's tools as it lists them. */
export type McpLook = {
  tools: {
    name: string;
    /** Its server's own words. */
    description: string;
    /** It says it changes nothing. */
    readOnly?: true;
    /** Of one installed, whether its entry lets agents use it. */
    on?: boolean;
  }[];
  /** It tells its tools only to who signs in. */
  signIn?: true;
};

/** What `mcp.connect` answers for a server that waits for the org's yes: nothing reached. */
export type McpPending = { server: string; status: "pending" };

/** What `mcp.connect` and `mcp.authorize` answer. */
export type McpConnected = {
  connection: string;
  /** Its catalog entry. */
  server?: string;
  status: McpStatus;
  /** Where the person signs in, when the server asks them to. */
  authorize?: string;
  /** The protocol version spoken with the server, once connected. */
  version?: string;
  /** How the app got its client id at the authorization server. */
  registration?: "preregistered" | "metadata-document" | "dynamic" | "typed";
  tools?: string[];
  /** Tools the server listed that weren't loaded, when there are any. */
  notLoaded?: McpNotLoaded;
};
