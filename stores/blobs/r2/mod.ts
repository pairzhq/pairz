/**
 * Blobs in a Cloudflare R2 bucket, through the Worker's binding
 * (`env.BLOBS`): where a unit on a Durable Object keeps its large values,
 * since the object's SQLite holds 2 MB a row at most. Content-addressed: a
 * blob already there is left as it is. An id is only ever a blob's
 * (`sha256-` and hex), kept under `prefix` ("blobs/").
 */
import type { Blobs } from "../../../runtime/mod.ts";
import { checkBlobId } from "../../../runtime/blobs.ts";

/** What blobs use of an R2 bucket's binding. */
export type R2Bucket = {
  head(key: string): Promise<unknown | null>;
  get(key: string): Promise<
    { arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null
  >;
  put(
    key: string,
    value: Uint8Array,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
};

export function r2Blobs(bucket: R2Bucket, options: { prefix?: string } = {}): Blobs {
  const prefix = options.prefix ?? "blobs/";
  const key = (id: string) => `${prefix}${checkBlobId(id)}`;
  return {
    async put({ id, data, type }) {
      if (await bucket.head(key(id))) return;
      await bucket.put(key(id), data, type ? { httpMetadata: { contentType: type } } : {});
    },
    async get(id) {
      const found = await bucket.get(key(id));
      if (!found) return null;
      const type = found.httpMetadata?.contentType;
      return { data: new Uint8Array(await found.arrayBuffer()), ...(type ? { type } : {}) };
    },
  };
}
