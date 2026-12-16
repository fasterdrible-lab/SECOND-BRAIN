import { loadConfig } from "./config.js";
import { createApp } from "./server.js";

const SHUTDOWN_TIMEOUT_MS = 10000;

const config = loadConfig();
const app = createApp({ config });

app.listen(config.port, config.host || undefined, () => {
  console.log(`Second Brain AI API listening on http://${config.host || "localhost"}:${config.port}`);
  // Tells PM2 (wait_ready: true) that the process is ready to receive traffic.
  if (typeof process.send === "function") process.send("ready");
});

let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, closing server`);

  const forceExit = setTimeout(() => {
    console.error(`Shutdown timed out after ${SHUTDOWN_TIMEOUT_MS} ms, forcing exit`);
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  app.close((error) => {
    if (error) {
      console.error(`Error while closing server: ${error.message}`);
      process.exit(1);
    }
    process.exit(0);
  });
  app.closeIdleConnections?.();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
