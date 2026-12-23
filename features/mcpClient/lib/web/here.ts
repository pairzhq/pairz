/**
 * What the Integrations screens read and share: `mcp.here`'s answer, loaded
 * once per screen (and again after a change), how a sign-in is followed, and
 * a failure said in words. Nothing here sees a token or a secret.
 */
import { useCallback, useEffect, useState } from "react";
import type { McpIntegration, McpReconnectReason, McpStatus } from "../../contract.ts";
import { say } from "./words.ts";

export type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export type HereTool = { as: string; name?: string; title?: string; readOnly?: boolean };

/** A connection behind an integration, with its tools (`mcp.here`'s `connections`). */
export type HereRow = {
  connection: string;
  name: string;
  url: string;
  status: McpStatus;
  reason?: McpReconnectReason;
  problem?: string;
  shared?: boolean;
  mine: boolean;
  owner?: { id: string; name?: string };
  in?: string;
  where?: string;
  tools: HereTool[];
  toolsOff?: string[];
  server?: string;
};

export type Here = {
  integrations: McpIntegration[];
  connections: HereRow[];
  /** With a space: whether the caller manages it (installs there). */
  manage?: boolean;
  /** Whether the caller runs the org (installs for everyone). */
  admin?: boolean;
  /** The redirect URI to register an app's own client with. */
  callback?: string;
};

export type Started = { status: string; authorize?: string; connection?: string };

/** Signs in at the app's page, when it asks: only to an https address. */
export function follow(started: Started): boolean {
  if (!started.authorize) return false;
  const url = new URL(started.authorize);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error(say("unsafeSignIn"));
  }
  globalThis.location.assign(url.href);
  return true;
}

/** A failure's words, when they're the server's sentence for a person; else `fallback`. */
export const problemOf = (error: unknown, fallback: string): string => {
  const said = (error as { message?: string })?.message;
  return said && said.length < 200 && !/^\w+Error\b/.test(said) ? said : fallback;
};

/** Why a connection needs signing in again, in words. */
export const reasonOf = (row: HereRow): string | undefined =>
  row.problem && row.mine ? row.problem : row.reason
    ? say(
      row.reason === "revoked"
        ? "reasonRevoked"
        : row.reason === "expired_no_refresh"
        ? "reasonExpired"
        : row.reason === "changed"
        ? "reasonChanged"
        : "reasonSignedOut",
      { name: row.name },
    )
    : undefined;

/** `mcp.here` for a place (a space, or the person's own), and how to load it again. */
export function useHere(call: Call, space?: string) {
  const [here, setHere] = useState<Here>();
  const [failed, setFailed] = useState<string>();
  const load = useCallback(
    () =>
      call<Here>("mcp.here", space ? { space } : {}).then(
        (found) => (setHere(found), setFailed(undefined)),
        (error) => setFailed(problemOf(error, say("loadFailed"))),
      ),
    [call, space],
  );
  useEffect(() => void load(), [load]);
  return { here, failed, load };
}

/** Back from an app's sign-in (`?mcp=connected|failed`): how it went, said once. */
export function useOutcome(): "connected" | "failed" | undefined {
  const [outcome, setOutcome] = useState<"connected" | "failed">();
  useEffect(() => {
    const url = new URL(globalThis.location?.href ?? "http://x/");
    const mcp = url.searchParams.get("mcp");
    if (mcp !== "connected" && mcp !== "failed") return;
    setOutcome(mcp);
    url.searchParams.delete("mcp");
    globalThis.history?.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);
  return outcome;
}

/** An integration's id in an address: its catalog entry's, or its connection's (from before the catalog). */
export const idOf = (row: McpIntegration): string => row.server ?? `c:${row.connection}`;

/** What one integration's row says of where it stands. */
export function stateOf(row: McpIntegration, reconnect: boolean): {
  text: string;
  tone: "success" | "warning" | "destructive" | "neutral";
} {
  switch (row.state) {
    case "ready":
      return {
        tone: "success",
        text: row.as
          ? row.as.mine ? say("stateReadyAsYou") : say("stateReadyAs", { name: row.as.name })
          : say("stateReady"),
      };
    case "needs_you":
      return {
        tone: reconnect ? "destructive" : "warning",
        text: reconnect ? say("stateSignIn") : say("stateNeedsYou"),
      };
    case "needs_setup":
      return { tone: "warning", text: say("stateNeedsSetup") };
    default:
      return {
        tone: "neutral",
        text: row.waitingOn === "admin" ? say("stateWaitingAdmin") : say("stateWaitingManager"),
      };
  }
}

/** How an integration is used, in words. */
export const modeText = (mode: McpIntegration["mode"]) =>
  mode === "space" ? say("modeSpace") : mode === "none" ? say("modeNone") : say("modeEach");
