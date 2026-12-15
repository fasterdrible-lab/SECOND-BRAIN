import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdf-parse (pdf.js) carrega o pdf.worker.mjs ao lado do próprio arquivo. Empacotado pelo Next,
  // o worker fica para trás ("Setting up fake worker failed") e todo PDF falha. Externo, ele é
  // carregado direto de node_modules.
  serverExternalPackages: ["pdf-parse"],
};

export default nextConfig;
