import assert from "node:assert/strict";
import { writeFile, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { readLogStats } from "../src/logReader.js";

function entry(override = {}) {
  return JSON.stringify({
    ts: new Date().toISOString(),
    requestId: "req-1",
    provider: "deepseek",
    model: "deepseek-flash",
    status: "success",
    latencyMs: 1000,
    inputTokens: 100,
    outputTokens: 50,
    ...override
  });
}

async function withTempLog(fn) {
  const dir = await mkdtemp(join(tmpdir(), "logreader-test-"));
  const logFile = join(dir, "attempts.ndjson");
  try {
    await fn(logFile);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("returns empty stats when log file does not exist", async () => {
  const stats = await readLogStats({ logFile: "/nonexistent/attempts.ndjson", window: "24h" });
  assert.deepEqual(stats.providers, {});
  assert.deepEqual(stats.models, {});
  assert.deepEqual(stats.totals, { requests: 0, successes: 0, errors: 0, inputTokens: 0, outputTokens: 0 });
  assert.equal(stats.window, "24h");
});

test("aggregates provider stats from multiple entries", async () => {
  await withTempLog(async (logFile) => {
    const lines = [
      entry({ provider: "deepseek", model: "deepseek-flash", status: "success", latencyMs: 800, inputTokens: 100, outputTokens: 50 }),
      entry({ provider: "deepseek", model: "deepseek-flash", status: "success", latencyMs: 1200, inputTokens: 200, outputTokens: 100 }),
      entry({ provider: "groq", model: "openai/gpt-oss-120b", status: "failed", latencyMs: 500, inputTokens: 50, outputTokens: 0 })
    ].join("\n") + "\n";
    await writeFile(logFile, lines);

    const stats = await readLogStats({ logFile, window: "all" });

    assert.equal(stats.providers.deepseek.requests, 2);
    assert.equal(stats.providers.deepseek.successes, 2);
    assert.equal(stats.providers.deepseek.errors, 0);
    assert.equal(stats.providers.deepseek.inputTokens, 300);
    assert.equal(stats.providers.deepseek.outputTokens, 150);
    assert.equal(stats.providers.deepseek.avgLatencyMs, 1000);

    assert.equal(stats.providers.groq.requests, 1);
    assert.equal(stats.providers.groq.successes, 0);
    assert.equal(stats.providers.groq.errors, 1);

    assert.equal(stats.totals.requests, 3);
    assert.equal(stats.totals.successes, 2);
    assert.equal(stats.totals.errors, 1);
    assert.equal(stats.totals.inputTokens, 350);
    assert.equal(stats.totals.outputTokens, 150);

    assert.equal(stats.models["deepseek-flash"].requests, 2);
    assert.equal(stats.models["openai/gpt-oss-120b"].requests, 1);
  });
});

test("filters entries outside the time window", async () => {
  await withTempLog(async (logFile) => {
    const now = Date.now();
    const twoHoursAgo = new Date(now - 2 * 60 * 60 * 1000).toISOString();
    const thirtyMinutesAgo = new Date(now - 30 * 60 * 1000).toISOString();

    const lines = [
      entry({ ts: twoHoursAgo, provider: "deepseek", status: "success" }),
      entry({ ts: thirtyMinutesAgo, provider: "groq", status: "success" })
    ].join("\n") + "\n";
    await writeFile(logFile, lines);

    const stats = await readLogStats({ logFile, window: "1h", now });

    assert.equal(stats.totals.requests, 1);
    assert.ok(stats.providers.groq, "groq should be present");
    assert.ok(!stats.providers.deepseek, "deepseek should be filtered out");
  });
});

test("window=all includes entries with old timestamps", async () => {
  await withTempLog(async (logFile) => {
    const oldTs = new Date("2020-01-01T00:00:00.000Z").toISOString();
    await writeFile(logFile, entry({ ts: oldTs, provider: "groq", status: "success" }) + "\n");

    const stats = await readLogStats({ logFile, window: "all" });
    assert.equal(stats.totals.requests, 1);
    assert.ok(stats.providers.groq);
    assert.equal(stats.since, null);
  });
});

test("skipped entries do not increment errors or successes", async () => {
  await withTempLog(async (logFile) => {
    await writeFile(logFile, entry({ provider: "deepseek", status: "skipped", inputTokens: null, outputTokens: null }) + "\n");

    const stats = await readLogStats({ logFile, window: "all" });
    assert.equal(stats.providers.deepseek.skipped, 1);
    assert.equal(stats.providers.deepseek.successes, 0);
    assert.equal(stats.providers.deepseek.errors, 0);
    assert.equal(stats.totals.errors, 0);
    assert.equal(stats.totals.successes, 0);
  });
});

test("stream_start status counts as success", async () => {
  await withTempLog(async (logFile) => {
    await writeFile(logFile, entry({ provider: "deepseek", status: "stream_start" }) + "\n");

    const stats = await readLogStats({ logFile, window: "all" });
    assert.equal(stats.providers.deepseek.successes, 1);
    assert.equal(stats.providers.deepseek.errors, 0);
  });
});

test("stream_end adds tokens without counting another request", async () => {
  await withTempLog(async (logFile) => {
    const lines = [
      entry({ provider: "deepseek", model: "m", status: "stream_start", latencyMs: 100, inputTokens: undefined, outputTokens: undefined }),
      entry({ provider: "deepseek", model: "m", status: "stream_end", latencyMs: undefined, inputTokens: 7, outputTokens: 3 })
    ].join("\n") + "\n";
    await writeFile(logFile, lines);

    const stats = await readLogStats({ logFile, window: "all" });
    assert.deepEqual(stats.totals, { requests: 1, successes: 1, errors: 0, inputTokens: 7, outputTokens: 3 });
    assert.equal(stats.providers.deepseek.avgLatencyMs, 100);
    assert.equal(stats.models.m.requests, 1);
  });
});

test("success_slow status counts as success", async () => {
  await withTempLog(async (logFile) => {
    await writeFile(logFile, entry({ provider: "groq", status: "success_slow" }) + "\n");

    const stats = await readLogStats({ logFile, window: "all" });
    assert.equal(stats.providers.groq.successes, 1);
  });
});

test("avgLatencyMs is computed from all logged entries (not only successes)", async () => {
  await withTempLog(async (logFile) => {
    const lines = [
      entry({ provider: "deepseek", status: "success", latencyMs: 1000 }),
      entry({ provider: "deepseek", status: "failed", latencyMs: 2000 })
    ].join("\n") + "\n";
    await writeFile(logFile, lines);

    const stats = await readLogStats({ logFile, window: "all" });
    // (1000 + 2000) / 2 = 1500
    assert.equal(stats.providers.deepseek.avgLatencyMs, 1500);
  });
});
