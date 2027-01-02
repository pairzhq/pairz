/**
 * The person's standing in the org they're in (spaces' `org.me`: their role,
 * whether they're platform staff, and which org, where there are many),
 * asked once per page and shared by whatever shows it: the spaces in the
 * sidebar, the switcher, the org's page, a composer's note. Asked again
 * (`restand`) once it may have changed: they changed their own role. With
 * the org itself, by the name it has now (`useOrg`).
 */
import { useEffect, useSyncExternalStore } from "react";
import { appName } from "./app.ts";
import { type OrgHere, type OrgsShown, orgsSlotOf, type Standing } from "./orgs.ts";

/** A call of `org.me`: any `call` fits, a View's with the app's checked Action names too. */
type Call = <R = unknown>(action: "org.me", input?: unknown) => Promise<R>;

/** The org's own id as a place (spaces' `ORG`): an app of one org has no other. */
const ORG = "*";

let standing: Standing | undefined;
let asked: Promise<Standing | undefined> | undefined;
const listeners = new Set<() => void>();

const ask = (call: Call) =>
  asked ??= call<Standing>("org.me", {}).then(
    (found) => {
      standing = found;
      for (const listener of listeners) listener();
      return found;
    },
    // An app without org roles (one org): no standing to show.
    () => undefined,
  );

/** The person's standing, once known; asked for when first wanted (only where `enabled`). */
export function useStanding(call: Call, enabled = true): Standing | undefined {
  const now = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => standing,
    () => undefined,
  );
  useEffect(() => {
    if (enabled) void ask(call);
  }, [enabled]);
  return now;
}

/** Asks again: after the person's own role changed. */
export function restand(call: Call): Promise<Standing | undefined> {
  asked = undefined;
  return ask(call);
}

/** Where no front end knows orgs: nothing of them. */
const none = (): OrgsShown | undefined => undefined;

/**
 * The org the person is in and their standing there, once known. Where the app serves many, the
 * front end that fills the `orgs` resource (`given`) says what it's called now; where it serves
 * one, the org is the app.
 */
export function useOrg(
  given: unknown,
  call: <R = unknown>(action: string, input?: unknown) => Promise<R>,
): { org: OrgHere; standing: Standing } | undefined {
  const standing = useStanding(call);
  const shown = (orgsSlotOf(given)?.use ?? none)(call);
  if (!standing) return undefined;
  const org = shown?.org ?? standing.org as OrgHere | undefined;
  return { standing, org: org ?? { id: ORG, name: appName, kind: "app" } };
}
