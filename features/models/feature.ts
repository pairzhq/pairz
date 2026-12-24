/**
 * Models: talking to models, one way for every kind. `llm` (text and tools),
 * `embeddings` (text to vectors), `transcription` (speech to text) and
 * `image` (pictures from words and pictures) all
 * name a model as `"provider/model"` with the settings to call it with,
 * declare each provider once as a `provider` resource, and let the
 * models.dev catalog fill in what it leaves out (see `lib/choice.ts`).
 *
 * - **llm:** settings `effort`, `maxTokens`, `temperature`, `options`. Other
 *   features call it by name: `llm.stream` (chunks as they come, from a job)
 *   or `llm.generate` (the whole answer). Adapters by protocol: `openai`
 *   (Responses), `openai-compatible` (Chat Completions: DeepSeek, Groq,
 *   OpenRouter, Ollama…), `anthropic`, `gemini`, and `fake` for offline runs
 *   (`"fake/echo"`).
 * - **embeddings:** settings `dimensions`, `options`. `embeddings.embed`, from
 *   jobs, queries and Views. Adapters: `openai`, `openai-compatible`, and
 *   `hash` (offline, word overlap only: `"hash/words"`).
 * - **transcription:** settings `options` (extra form fields).
 *   `transcription.transcribe` (audio as base64). Adapters: `openai`,
 *   `openai-compatible`, and `fake` for offline runs.
 * - **image:** settings `options` (into the request as they are).
 *   `image.generate` { model, prompt, references?, count?, aspectRatio?,
 *   size?, tags? }: images from a prompt and images to work from (one made
 *   here, a file the caller may read, or inline), kept in the `image`
 *   collection and answered by id, media type and size, with what the model
 *   said. It's recorded, so a job run again doesn't pay twice. A model that
 *   refuses (its safety rules) fails `image_refused`, for good; one that
 *   makes nothing fails `no_image`, after the next has tried. Adapters:
 *   `gemini` (generateContent, `gemini-3-pro-image`…), `openai`
 *   (`gpt-image-2`…), and `fake` for offline runs (`"fake/image"`).
 *
 * Other features' startup checks ask `models.check` about the models they're
 * configured with; the usage feature asks `models.price` what the catalog says
 * a model costs. `models.offered` lists what an agent can be given,
 * `models.efforts` the efforts a model takes, and `models.plans` the app's
 * plans, each with the models it pays for.
 *
 * Where another feature keeps orgs' own keys (the `modelKeys` resource), any
 * provider in the catalog with an address of its own and a protocol we speak
 * can be chosen, and an org's key for a provider goes on its calls, over the
 * app's (`lib/choice.ts`). Those uses are tagged `paid: "own-key"`.
 *
 * A list of models is tried in order. Given a person's plans (`harnesses`:
 * providers with `harness`, like `claude-plan` or `chatgpt`), each model runs
 * on theirs that serve it, then on its API, model by model; with
 * `plansFirst`, on every plan before any API, and `planFallbacks` after the
 * list, on plans only (see lib/plans.ts). A `connectedPlans` resource
 * says which they have, and which models those that said so run (`served`).
 *
 * Any feature adds adapters of its own under `adapters.llm`,
 * `adapters.embeddings`, `adapters.transcription` or `adapters.image`.
 *
 * Before every call, of any port, whoever plugs into the `modelUse` resource
 * may refuse it, and so may the `spending` check (an org's limits: it's told
 * the call's `type`, `subject` and `tags`) unless the org's own key pays; after it, they hear what it used, in the job that made it (the
 * usage feature rates it, and keeps it on that job's event).
 */
import type { Feature } from "../../runtime/mod.ts";

// Everything it declares is in its folders: its Actions, the image collection, the offline
// providers and every adapter.
export default {} satisfies Partial<Feature>;
