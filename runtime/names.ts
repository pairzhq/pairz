import type { AppDocuments, AppNames } from "./mod.ts";

declare const notGenerated: unique symbol;

/**
 * A member of each list of names `pairz gen` writes (`pairz-env.d.ts`) that no string is: it
 * stands for the names gen hasn't seen yet, so the type error on a name added since says what to
 * do. `Argument of type '"item"' is not assignable to parameter of type 'RunPairzGenIfNew |
 * "order"'`: when `item` is new, run `pairz gen`; when it isn't, it's not one of the app's names.
 */
export type RunPairzGenIfNew = string & { readonly [notGenerated]: never };

/** A registry name from the app's generated declaration, or any string in a hand-written app. */
export type AppName<K extends "actions" | "collections" | "queries" | "views"> = AppNames extends
  Record<K, infer N extends string> ? N : string;

/** Known View names complete in an editor. A host can supply another View at runtime. */
export type ViewName = AppName<"views"> | (string & {});

/** The local names accepted by a collection's query method, without its collection prefix. */
export type LocalQuery<C extends string = AppName<"collections">> = string extends
  AppName<"queries"> ? string : QuerySuffix<AppName<"queries">, C>;

type QuerySuffix<Q, C extends string> = Q extends `${C}.${infer Name}` ? Name : never;

/** The document behind a collection name, or the open document used without an app declaration. */
export type AppDocument<C extends string, T> = T & (unknown extends T ? NamedDocument<C> : unknown);

type NamedDocument<C extends string> = AppNames extends {
  collectionOwners: Record<C, infer P extends keyof AppDocuments>;
} ? AppDocuments[P] extends Record<C, infer Document> ? Document : Record<string, unknown>
  : Record<string, unknown>;
