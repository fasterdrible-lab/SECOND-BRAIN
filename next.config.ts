import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Cabeçalhos de segurança (Tarefa 1.7). CSP sem nonce, a forma que o guia do Next recomenda para
// páginas estáticas: o app só carrega recursos do próprio domínio. 'unsafe-inline' em script é
// exigido pelo Next sem nonce; 'unsafe-eval' só em desenvolvimento.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Só vale em HTTPS (o navegador ignora em http://localhost). Sem includeSubDomains de propósito:
  // os subdomínios são de outros serviços.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Microfone só para o próprio site (ditado por voz); o resto, desligado.
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // pdf-parse (pdf.js) carrega o pdf.worker.mjs ao lado do próprio arquivo. Empacotado pelo Next,
  // o worker fica para trás ("Setting up fake worker failed") e todo PDF falha. Externo, ele é
  // carregado direto de node_modules.
  serverExternalPackages: ["pdf-parse"],
  // Não anunciar a tecnologia do servidor.
  poweredByHeader: false,
  experimental: {
    // O Proxy guarda o corpo da requisição até este tamanho e corta o resto SEM erro. Igual ao
    // limite do nginx (client_max_body_size 20m), para o áudio de até 19 MB chegar inteiro.
    proxyClientMaxBodySize: "20mb",
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Respostas da API são pessoais: nunca guardar em cache (navegador, Cloudflare).
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
  },
};

export default nextConfig;
