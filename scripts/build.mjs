// Next 16 compila com o Turbopack, que não tem versão para Android (Termux, celular): lá o build
// usa o Webpack. Nos outros sistemas (PC, VPS) nada muda.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { join } from "node:path";

const next = createRequire(join(process.cwd(), "package.json")).resolve("next/dist/bin/next");
const args = ["build", ...(process.platform === "android" ? ["--webpack"] : []), ...process.argv.slice(2)];
const result = spawnSync(process.execPath, [next, ...args], { stdio: "inherit" });
process.exit(result.status ?? 1);
