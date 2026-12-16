import { createOpenAICompatibleProvider } from "./openaiCompatibleProvider.js";

// DeepSeek speaks the OpenAI Chat Completions protocol; only name and URL differ.
export function createDeepSeekProvider(config) {
  return createOpenAICompatibleProvider(config, {
    name: "deepseek",
    url: "https://api.deepseek.com/chat/completions"
  });
}
