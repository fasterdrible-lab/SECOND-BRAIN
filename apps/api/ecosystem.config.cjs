// PM2 config for production. Used by scripts/deploy-api.sh; not needed locally.
//
// Server layout (see docs/api/DEPLOY.md):
//   <root>/releases/<id>/   — one copy of apps/api per deploy
//   <root>/current          — symlink to the live release
//   <root>/shared/.env      — secrets (never in git)
//   <root>/shared/logs/     — attempts.ndjson, kept across releases
//
// Node resolves symlinks when loading this file, so __dirname is the release
// folder, and <root> is two levels up.
const path = require("node:path");

const root = path.resolve(__dirname, "..", "..");

module.exports = {
  apps: [
    {
      name: process.env.PM2_APP_NAME || "second-brain-api",
      cwd: path.join(root, "current"),
      script: "src/index.js",
      node_args: `--env-file=${path.join(root, "shared", ".env")}`,
      instances: 1,
      exec_mode: "fork",
      wait_ready: true,
      listen_timeout: 10000,
      kill_timeout: 12000,
      max_memory_restart: "300M",
      env: {
        NODE_ENV: "production"
      }
    }
  ]
};
