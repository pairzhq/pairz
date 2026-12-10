/** Hosts orgs claim (see collections/orgHost.ts), as the `host.*` Actions take them. */

/** A host's name: its first label, on every domain (`shop.*`). */
export const nameOf = (host: string): string => `${host.split(".")[0]}.*`;

// An org and a host it claims, releases, or asks about. Its comments are `//`: a doc comment
// would be a description its schema never had.
export interface Claiming {
  org: string;
  // A host, as claims keep it: lowercase letters, digits, dots and hyphens, and a port maybe; or a
  // name, `<label>.*`.
  /**
   * @pattern ^([a-z0-9.-]+(:[0-9]{1,5})?|[a-z0-9-]+\.\*)$
   * @maxLength 253
   */
  host: string;
}
