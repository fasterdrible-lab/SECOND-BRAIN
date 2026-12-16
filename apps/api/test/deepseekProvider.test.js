import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../src/config.js";
import { createProviders } from "../src/providerRouter.js";

const messages = [{ role: "user", content: "Hello" }];

function deepseek() {
  return createProviders(loadConfig({ DEEPSEEK_API_KEY: "test-key" })).deepseek;
}

function mockFetch(t, response) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    return response;
  });
  return calls;
}

test("DeepSeek comes first in the default provider order", () => {
  assert.deepEqual(loadConfig({}).providerOrder, ["deepseek", "groq", "openai", "anthropic"]);
});

test("DeepSeek is configured only when its key is set", () => {
  assert.equal(createProviders(loadConfig({})).deepseek.isConfigured(), false);
  assert.equal(deepseek().isConfigured(), true);
});

test("DeepSeek chat calls its own endpoint and normalizes the response", async (t) => {
  const calls = mockFetch(
    t,
    Response.json({ id: "1", model: "deepseek-flash", choices: [{ message: { content: "ok" } }] })
  );

  const result = await deepseek().chat({ messages });

  assert.equal(calls[0].url, "https://api.deepseek.com/chat/completions");
  assert.equal(calls[0].headers.authorization, "Bearer test-key");
  assert.equal(calls[0].body.model, "deepseek-flash");
  assert.equal(result.provider, "deepseek");
  assert.equal(result.content, "ok");
});

test("DeepSeek stream emits only answer text, not reasoning", async (t) => {
  const chunks = [
    { choices: [{ delta: { reasoning_content: "thinking" } }] },
    { choices: [{ delta: { content: "ok" } }] },
    { choices: [], usage: { prompt_tokens: 3, completion_tokens: 2 } }
  ];
  const sse = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n";
  const calls = mockFetch(t, new Response(sse));

  const events = [];
  for await (const event of deepseek().streamChat({ messages })) events.push(event);

  assert.equal(calls[0].url, "https://api.deepseek.com/chat/completions");
  assert.deepEqual(events, [
    { type: "delta", content: "ok" },
    {
      type: "done",
      provider: "deepseek",
      model: "deepseek-flash",
      usage: { inputTokens: 3, outputTokens: 2 }
    }
  ]);
});
