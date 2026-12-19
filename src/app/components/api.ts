/** JSON da API ou erro com a mensagem do servidor (nunca um sucesso falso). */
export async function api<R>(url: string, init?: Omit<RequestInit, 'body'> & { json?: unknown; body?: BodyInit }): Promise<R> {
  const { json, ...rest } = init ?? {}
  let res: Response
  try {
    res = await fetch(url, {
      cache: 'no-store', ...rest,
      ...(json !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) } : {}),
    })
  } catch { throw new Error('Sem conexão com o servidor. Tente de novo.') }
  if (res.status === 401 && !url.startsWith('/api/auth/profile')) {
    // Sessão encerrada (outro aparelho, troca de senha, prazo): volta ao login e depois a esta tela.
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`
  }
  const d = await res.json().catch(() => ({})) as R & { error?: string; _status?: number }
  // `_status`: importação longa que respondeu 200 para não estourar o tempo do nginx, mas terminou em erro.
  const status = typeof d._status === 'number' ? d._status : res.status
  if (!res.ok || status >= 400) throw Object.assign(new Error(d.error ?? `O servidor respondeu com erro (${status}).`), { status })
  return d
}
/** Código HTTP de um erro lançado por `api` (undefined: sem resposta do servidor). */
export const errorStatus = (e: unknown) => (e as { status?: number } | null)?.status
export const errorText = (e: unknown) => e instanceof Error ? e.message : String(e)
