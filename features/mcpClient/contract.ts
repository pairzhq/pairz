/** The MCP client feature's contract: its settings and what a connection looks like. */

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

/** A catalog entry's: `pending`, waiting for the org's yes (nothing reaches it), or `approved`. */
export type McpServerStatus = "pending" | "approved";

/**
 * Whether a space's servers may be connected: by anyone who may there
 * (`allowed`), once an org owner or admin says yes (`approval`, the default),
 * or not at all (`off`: only the org's own servers).
 * Personal spaces and personal custom servers included.
 */
export type McpSpacesPolicy = "allowed" | "approval" | "off";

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
