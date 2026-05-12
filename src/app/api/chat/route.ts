import { streamText } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { readVaultContext } from "@/lib/vault";

export const runtime = "nodejs";
export const maxDuration = 60;

function getModel(provider: string, modelId: string) {
  switch (provider) {
    case "openai":
      return createOpenAI({ apiKey: process.env.OPENAI_API_KEY })(modelId);
    case "anthropic":
      return createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY })(modelId);
    case "google":
      return createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY })(modelId);
    default:
      throw new Error(`Provider desconhecido: ${provider}`);
  }
}

export async function POST(req: Request) {
  const { messages, provider, modelId, useVault, vaultQuery } = await req.json();

  let systemPrompt =
    "Você é um assistente inteligente integrado ao Second Brain do usuário. " +
    "Responda em português. Seja objetivo, técnico e útil.";

  if (useVault && vaultQuery) {
    const context = await readVaultContext(vaultQuery);
    if (context) {
      systemPrompt +=
        "\n\n## Contexto do vault Obsidian do usuário:\n" + context;
    }
  }

  const model = getModel(provider ?? "anthropic", modelId ?? "claude-sonnet-4-5");

  const result = streamText({
    model,
    system: systemPrompt,
    messages,
  });

  return result.toDataStreamResponse();
}
