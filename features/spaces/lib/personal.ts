/**
 * A Personal space is its person's alone: their keys join it, agents work
 * there for them, and nobody else does. Working with others is what
 * shared spaces are for.
 */
export const PERSONAL = "personal";

/** A person's Personal space, by its id: there from when it's first asked for (`space.personal`). */
export const personalOf = (person: string): string => `${PERSONAL}:${person}`;

const alone = () =>
  Object.assign(
    new Error("A Personal space is its person's alone: make a shared space to work with others."),
    { code: "forbidden" },
  );

/** Throws unless `member` (`person:bob`) may join `space`: a personal one, only keys. */
export function joinable(space: Record<string, unknown> | null | undefined, member: string) {
  if (space?.kind === PERSONAL && !member.startsWith("key:")) {
    throw alone();
  }
}
