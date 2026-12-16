import { createOpenAIProvider } from "./openaiProvider.js";

// DeepSeek speaks the OpenAI Chat Completions protocol; only name and URL differ.
export function createDeepSeekProvider(config) {
  return createOpenAIProvider(config, {
    name: "deepseek",
    url: "https://api.deepseek.com/chat/completions"
  });
}
