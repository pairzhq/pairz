/** What Billing's pieces pass each other: how they call the app, and of which org. */
export type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;
export type Org = { id: string; name: string; kind: string };

/** Where what's there before paying is kept, to tell what's new on coming back. */
export const LEFT = "billing-left-for-payment";
