// Importações longas (vídeo grande, documento grande): o nginx de produção desiste depois de 60 s sem
// receber nada e devolve 504, mesmo com a importação dando certo logo depois (defeito visto em 2026-12-19).
//
// Se o trabalho acaba rápido, a resposta sai como sempre (mesmo código HTTP). Se passa de `after`,
// a resposta começa com 200 e manda um espaço a cada `every` (o nginx e o Cloudflare veem dados chegando)
// e, no fim, o JSON verdadeiro. JSON aceita espaços no começo, então `res.json()` continua funcionando.
// Erro no fim leva `_status` com o código real; o `api()` do navegador trata como erro.
import { NextResponse } from 'next/server'
import { logError } from '@/lib/safeLog'

export async function withKeepAlive(work: Promise<Response>, op: { after?: number; every?: number } = {}): Promise<Response> {
  const env = (k: string) => { const n = Number(process.env[k]); return Number.isInteger(n) && n > 0 ? n : undefined }
  const after = op.after ?? env('KEEPALIVE_AFTER_MS') ?? 20_000
  const every = op.every ?? env('KEEPALIVE_EVERY_MS') ?? 10_000
  let wait: ReturnType<typeof setTimeout> | undefined
  const early = await Promise.race([work, new Promise<null>((r) => { wait = setTimeout(() => r(null), after) })])
  clearTimeout(wait)
  if (early) return early

  const enc = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      let open = true
      const send = (s: string) => { if (open) { try { c.enqueue(enc.encode(s)) } catch { open = false } } }
      send(' ')
      const timer = setInterval(() => send(' '), every)
      let res: Response
      try { res = await work }
      catch (err) {
        logError('keepAlive', err)
        res = NextResponse.json({ error: 'Erro ao importar. Tente novamente.' }, { status: 500 })
      }
      clearInterval(timer)
      const body = await res.json().catch(() => ({})) as Record<string, unknown>
      send(JSON.stringify(res.ok ? body : { ...body, _status: res.status }))
      if (open) c.close()
    },
  })
  return new Response(stream, {
    status: 200,
    // X-Accel-Buffering: o nginx repassa na hora, sem guardar a resposta inteira antes.
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' },
  })
}
