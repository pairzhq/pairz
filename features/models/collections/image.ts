import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ImageFields {
  // Its media type: `image/png`…
  type: string;
  /** @integer */
  size: number;
  // The content, base64.
  data: string;
  // The model that made it (`"provider/model"`).
  model: string;
  tags?: Record<string, string>;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ImageFields>({ events: false });

export type Image = ImageFields & { _id: string };
