/**
 * The models feature's contract: what other features may import from it (types,
 * and a few helpers they share), and the Actions they call it by, unrecorded
 * but for `image.generate` (inline in a job; read-only from queries, Views
 * and startup checks).
 *
 * - `llm.stream` { model, instructions?, messages, tools?, tags? } → AsyncIterable<LlmChunk>,
 *   from a job in the same process; `llm.generate` (the same, plus `stream`, a channel) →
 *   Completion
 * - `embeddings.embed` { model, input, tags? } → Embedding
 * - `transcription.transcribe` { model, audio (base64), type, filename?, tags? } → Transcript
 * - `image.generate` { model, prompt, references?, count?, aspectRatio?, size?, tags? } → Images:
 *   recorded (a job run again finds it done); each reference `{ id, collection? }` (a document
 *   the caller may read, holding `type` and `data`; an image made here by default) or
 *   `{ data, type? }` (base64, or a data URL)
 * - the `image` collection: the images made (Image), read by id
 * - `models.check` { model, port: "llm" | "embeddings" | "transcription" | "image" }: throws what's
 *   wrong; for `llm`, answers the `"provider/model"`s it would try, in order
 * - `models.efforts` { model } → string[] | null: the efforts the catalog says it takes
 * - `models.price` { catalog } → Price
 * - `models.offered` { provider?, search?, model?, plans? }: what an agent can be given; with
 *   `plans`, as a tier's model: each with the plans that run it and the asker's that does
 * - `models.keyable` { provider } → boolean: whether a key can be brought for it
 * - `models.plans` {} → PlanPays[]: the app's plans, in their order, each with the models it pays
 *   for, as people call them ("Claude", "GPT")
 * - the `modelKeys` resource: where orgs' own keys are kept (ModelKeys)
 * - the `modelUse` resource: UseListener entries, told each call's use in the job that made it
 * - the `connectedPlans` resource: which of a person's plans they've connected (ConnectedPlans),
 *   and the models those that said so run and where each runs (PlansConnected)
 */
import type { Cost } from "./lib/choice.ts";

export type {
  Cost,
  Harness,
  Media,
  ModelKeys,
  ModelRef,
  ModelSettings,
  Prices,
  Provider,
  Resolved,
} from "./lib/choice.ts";
export type { Caller } from "./lib/provider.ts";
export type { OfferedModel, OfferedProvider, PlanPays } from "./lib/offered.ts";
export type { Completion, Generate } from "./lib/generate.ts";
export type { Embedding } from "./lib/embed.ts";
export type { Transcript } from "./lib/transcribe.ts";
export type { ImageMade, ImageReference, Images } from "./lib/image.ts";
export type { Image } from "./collections/image.ts";
export type {
  Effort,
  LlmAdapter,
  LlmChunk,
  LlmFile,
  LlmMessage,
  LlmRequest,
  LlmState,
  LlmTool,
  StopReason,
  ToolCall,
} from "./lib/types.ts";
export type { ModelCall, ModelUse, UseContext, UseListener } from "./lib/use.ts";
/**
 * Metered uses outside models (a web search) ask and tell as a model call does: the listeners
 * (`mayUse`, `used`), and the org's limits (`maySpend`). `unfunded` tells a call the org couldn't
 * spend on from one that failed: what can wait for credit does.
 */
export { maySpend, mayUse, unasked, unfunded, used } from "./lib/use.ts";
export type { ConnectedPlans, PlanOn, PlansConnected } from "./lib/plans.ts";
/**
 * Which plans the person a call is for has connected now (`connectedOf`, each
 * `connectedPlans` source asked as them), and the app's plans in their order
 * (`plansInOrder`): what a model list goes with, wherever it's put together.
 */
export { connectedOf, plansInOrder } from "./lib/plans.ts";

export type { EmbeddingsAdapter } from "./lib/embed.ts";
export type { ImageAdapter, ImageAnswer, ImageData, ImageRequest } from "./lib/image.ts";
export type { Endpoint, Usage } from "./lib/provider.ts";
export { EFFORTS } from "./lib/types.ts";
/** The offline model (`"fake/echo"`), instant; `fake({ delayMs })` types slowly, for demos. */
export { fake } from "./lib/fake.ts";

/** What `models.price` answers: the catalog's cost for a model, and which catalog said it. */
export type Price = { cost?: Cost; source: string };
