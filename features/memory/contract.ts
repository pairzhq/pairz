/**
 * The memory feature's contract: the shape of a memory and of its settings
 * (the `memory` resource), and what `memoryExtraction` keeps memories with:
 * the settings as an app set them (`memorySettings`), whom a conversation's
 * messages are about (`memoryPeopleIn`, and with the person its agents work
 * for, `memoryPeopleFor`), and writing one as an agent's `remember` does
 * (`keepMemory`: it updates the one it repeats). Features reach the rest by
 * name: its collections (`memory`, and its `core`, `list` and `relevant`
 * queries; `memoryProgress`), its Actions (`memory.move`, `memory.import`)
 * and its tools (`remember`, `recall`, `forget`).
 */
export type { Memory } from "./collections/memory.ts";
export type { MemorySettings } from "./lib/settings.ts";
export { settingsOf as memorySettings } from "./lib/settings.ts";
export { keep as keepMemory } from "./lib/search.ts";
export { peopleFor as memoryPeopleFor, peopleIn as memoryPeopleIn } from "./lib/scope.ts";
