/** Where the providers' APIs are, and how a key goes on a call: those several adapters share. */

/** OpenAI's API: the `openai` and `openai-compatible` protocols, for text, embeddings, speech and images. */
export const OPENAI = {
  name: "OpenAI",
  baseURL: "https://api.openai.com/v1",
  auth: (apiKey: string) => ({ authorization: `Bearer ${apiKey}` }),
};

/** Google's Gemini API: generateContent, for text and images. */
export const GEMINI = {
  name: "Gemini",
  baseURL: "https://generativelanguage.googleapis.com/v1beta",
  auth: (apiKey: string) => ({ "x-goog-api-key": apiKey }),
};
