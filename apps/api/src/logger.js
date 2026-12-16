import { appendFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_LOG_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "logs",
  "attempts.ndjson"
);

export function createLogger({ logFile = DEFAULT_LOG_FILE } = {}) {
  const dir = dirname(logFile);
  let dirReady = false;
  // Writes run one at a time so lines keep the order of the logAttempt calls.
  let queue = Promise.resolve();

  async function ensureDir() {
    if (dirReady) return;
    await mkdir(dir, { recursive: true });
    dirReady = true;
  }

  return {
    logAttempt(entry) {
      const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n";
      queue = queue
        .then(ensureDir)
        .then(() => appendFile(logFile, line))
        .catch(() => {});
    }
  };
}
