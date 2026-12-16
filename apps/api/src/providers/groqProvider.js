import { createOpenAICompatibleProvider } from "./openaiCompatibleProvider.js";

// Groq speaks the OpenAI Chat Completions protocol; only name and URL differ.
export function createGroqProvider(config) {
  return createOpenAICompatibleProvider(config, {
    name: "groq",
    url: "https://api.groq.com/openai/v1/chat/completions"
  });
}
