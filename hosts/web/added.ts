/**
 * What front ends add to another's page: Views, each under its key, in a resource the page draws
 * (`routinePanels`, `overview`…).
 */

/** Those a resource has, lowest `order` first (by key when they tie), leaving out what's taken away (`null`). */
export const addedOf = <T extends { view: string; order?: number }>(
  given: unknown,
): (T & { key: string })[] =>
  Object.entries((given ?? {}) as Record<string, T | null>)
    .flatMap(([key, one]) => one?.view ? [{ ...one, key }] : [])
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.key.localeCompare(b.key));
