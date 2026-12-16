import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../src/config.js";
import { createProviderRouter, createProviders } from "../src/providerRouter.js";

const messages = [{ role: "user", content: "Hello" }];
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

function setup(t, groqResponse) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    return url === GROQ_URL ? groqResponse : new Response("{}", { status: 503 });
  });

  const config = loadConfig({ DEEPSEEK_API_KEY: "deepseek-key", GROQ_API_KEY: "groq-key" });
  const router = createProviderRouter({
    providers: createProviders(config),
    providerOrder: config.providerOrder,
    timeoutMs: 1000
  });
  return { calls, router };
}

test("chat falls back to Groq when DeepSeek is unavailable", async (t) => {
  const { calls, router } = setup(
    t,
    Response.json({ model: "openai/gpt-oss-120b", choices: [{ message: { content: "ok" } }] })
  );

  const result = await router.chat({ messages });

  assert.equal(result.provider, "groq");
  assert.equal(result.content, "ok");
  assert.deepEqual(result.attempts.map((a) => [a.provider, a.status]), [
    ["deepseek", "failed"],
    ["groq", "success"]
  ]);
  assert.equal(calls[1].headers.authorization, "Bearer groq-key");
  assert.equal(calls[1].body.model, "openai/gpt-oss-120b");
});

test("stream falls back to Groq when DeepSeek is unavailable", async (t) => {
  const { router } = setup(
    t,
    new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n')
  );

  const { provider, stream } = await router.streamChat({ messages });
  const events = [];
  for await (const event of stream) events.push(event);

  assert.equal(provider, "groq");
  assert.deepEqual(events.map((e) => e.content ?? e.provider), ["ok", "groq"]);
});
