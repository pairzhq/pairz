/**
 * Chat's limits, as its inputs' types say them: a schema made from a type can't name a constant,
 * so each type writes its value out. These keep the two alike: a media type, a file's content, a
 * title, how many files a message sends, the fields every ask has, and how much of a cut tool
 * result one read gives.
 */
import { assertEquals } from "@std/assert";
import { test } from "../../../testing/mod.ts";
import { chat } from "../mod.ts";
import { BASE64, FILE_DATA, MEDIA_TYPE, MEDIA_TYPE_LENGTH, MOST_FILES } from "../lib/file.ts";
import { LONGEST_TITLE } from "../lib/types.ts";
import { ASKED } from "../collections/approval.ts";
import { READ } from "../lib/kept.ts";

type Schema = {
  properties?: Record<string, Schema>;
  items?: Schema;
  maxLength?: number;
  maxItems?: number;
  pattern?: string;
  [keyword: string]: unknown;
};

/** An Action's input, as chat declares it. */
const input = (action: string) => chat.actions?.[action]?.input as Schema;

const mediaType: Schema = {
  type: "string",
  maxLength: MEDIA_TYPE_LENGTH,
  pattern: MEDIA_TYPE.source,
};

test("chat: a media type is the same everywhere a file is given", () => {
  assertEquals(input("chat.attach").properties?.type, mediaType);
  assertEquals(input("chat.say").properties?.files.items?.properties?.type, mediaType);
  assertEquals(
    input("chat.import").properties?.messages.items?.properties?.files.items?.properties?.type,
    mediaType,
  );
});

test("chat: a file's content, a title and a message's files are as long as their constants", () => {
  const attached = input("chat.attach").properties?.data;
  assertEquals([attached?.maxLength, attached?.pattern], [FILE_DATA, BASE64]);
  assertEquals(input("chat.say").properties?.files.items?.properties?.data.maxLength, FILE_DATA);
  assertEquals(
    input("chat.import").properties?.messages.items?.properties?.files.items?.properties?.data
      .maxLength,
    FILE_DATA,
  );
  assertEquals(
    (chat.collections?.file as { schema?: Schema }).schema?.properties?.data.pattern,
    BASE64,
  );
  assertEquals(input("chat.rename").properties?.title.maxLength, LONGEST_TITLE);
  const tools = chat.resources?.tools as Record<string, { input?: Schema }>;
  assertEquals(tools.rename_conversation.input?.properties?.title.maxLength, LONGEST_TITLE);
  assertEquals(input("chat.send").properties?.files.maxItems, MOST_FILES);
});

test("chat: the fields every ask has are the approval collection's", () => {
  const schema = (chat.collections?.approval as { schema?: Schema }).schema;
  assertEquals(
    [...ASKED].sort(),
    ["_id", ...Object.keys(schema?.properties ?? {})].sort(),
  );
});

test("chat: read_tool_result reads at most what its constant says", () => {
  const tools = chat.resources?.tools as Record<string, { input?: Schema }>;
  const limit = tools.read_tool_result.input?.properties?.limit;
  assertEquals([limit?.maximum, limit?.description], [
    READ.most,
    `How much (characters; ${READ.most} at most).`,
  ]);
});
