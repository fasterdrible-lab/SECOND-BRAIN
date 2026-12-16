import { createOpenAIProvider } from "./openaiProvider.js";

// Groq speaks the OpenAI Chat Completions protocol; only name and URL differ.
export function createGroqProvider(config) {
  return createOpenAIProvider(config, {
    name: "groq",
    url: "https://api.groq.com/openai/v1/chat/completions"
  });
}
