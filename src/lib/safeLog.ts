// Logs seguros (Tarefa 1.7): nunca gravar o objeto de erro inteiro. Erros do mysql2 trazem a
// consulta SQL (com e-mails e valores), erros do AI SDK trazem o corpo da requisição (o texto do
// usuário) e às vezes cabeçalhos. Aqui só passam tipo, código, status e a mensagem, já mascarada.

const PATTERNS: [RegExp, string][] = [
  [/\b(sk|gsk|pk|rk)[-_][A-Za-z0-9_-]{8,}/g, '[chave]'],                    // chaves de API (OpenAI, Groq…)
  [/\bAIza[0-9A-Za-z_-]{20,}/g, '[chave]'],                                  // chaves Google
  [/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [token]'],
  [/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[jwt]'],         // JWT
  [/\b(password|senha|secret|token|api[_-]?key|authorization)(["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;&]+)/gi, '$1$2[oculto]'],
  [/(mysql|postgres(?:ql)?|redis|mongodb(?:\+srv)?):\/\/[^\s@/]+@/gi, '$1://[credenciais]@'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[e-mail]'],
]

export function redact(text: string): string {
  let out = text
  for (const [re, rep] of PATTERNS) out = out.replace(re, rep)
  return out
}

export interface SafeErrorSummary { name: string; code?: string; status?: number; message: string }

export function summarizeError(err: unknown): SafeErrorSummary {
  if (err && typeof err === 'object') {
    const e = err as { name?: unknown; code?: unknown; status?: unknown; statusCode?: unknown; message?: unknown }
    const status = typeof e.status === 'number' ? e.status : typeof e.statusCode === 'number' ? e.statusCode : undefined
    return {
      name: typeof e.name === 'string' ? e.name : 'Error',
      ...(typeof e.code === 'string' || typeof e.code === 'number' ? { code: String(e.code) } : {}),
      ...(status !== undefined ? { status } : {}),
      message: redact(String(e.message ?? '')).slice(0, 300),
    }
  }
  return { name: typeof err, message: redact(String(err)).slice(0, 300) }
}

function line(scope: string, err: unknown, extra?: string): string {
  const s = summarizeError(err)
  const parts = [`[${scope}]`, extra ? redact(extra) : '', `${s.name}${s.code ? ` (${s.code})` : ''}${s.status ? ` HTTP ${s.status}` : ''}:`, s.message]
  return parts.filter(Boolean).join(' ')
}

export function logError(scope: string, err: unknown, extra?: string): void {
  console.error(line(scope, err, extra))
}

export function logWarn(scope: string, err: unknown, extra?: string): void {
  console.warn(line(scope, err, extra))
}
