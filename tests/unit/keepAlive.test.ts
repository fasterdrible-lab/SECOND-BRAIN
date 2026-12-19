// Importação longa: resposta que não estoura o tempo do nginx (504 visto em produção, 2026-12-19).
import { describe, expect, it } from 'vitest'
import { NextResponse } from 'next/server'
import { withKeepAlive } from '@/lib/keepAlive'

const later = <T,>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms))

describe('withKeepAlive', () => {
  it('trabalho rápido: resposta original, com o código HTTP real', async () => {
    const ok = await withKeepAlive(Promise.resolve(NextResponse.json({ saved: 3 })), { after: 200 })
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ saved: 3 })
    const err = await withKeepAlive(Promise.resolve(NextResponse.json({ error: 'sem legendas' }, { status: 422 })), { after: 200 })
    expect(err.status).toBe(422)
  })

  it('trabalho longo: manda dados enquanto espera e, no fim, o JSON verdadeiro', async () => {
    const res = await withKeepAlive(later(260, NextResponse.json({ saved: 53 })), { after: 50, every: 40 })
    expect(res.status).toBe(200)
    expect(res.headers.get('x-accel-buffering')).toBe('no')
    const reader = res.body!.getReader()
    const first = await reader.read()
    expect(new TextDecoder().decode(first.value)).toBe(' ') // chega antes do fim: o nginx não desiste
    let rest = new TextDecoder().decode(first.value)
    for (let r = await reader.read(); !r.done; r = await reader.read()) rest += new TextDecoder().decode(r.value)
    expect(rest.trim().length).toBeGreaterThan(0)
    expect(rest.match(/^ +/)![0].length).toBeGreaterThan(2) // vários sinais de "ainda trabalhando"
    expect(JSON.parse(rest)).toEqual({ saved: 53 }) // JSON aceita os espaços do começo
  })

  it('trabalho longo que termina em erro: o JSON leva o código real em _status', async () => {
    const res = await withKeepAlive(later(120, NextResponse.json({ error: 'Vídeo indisponível' }, { status: 422 })), { after: 30, every: 20 })
    expect(res.status).toBe(200)
    expect(JSON.parse(await res.text())).toEqual({ error: 'Vídeo indisponível', _status: 422 })
  })

  it('exceção depois de começar a responder vira erro 500 explicado, não sucesso', async () => {
    const res = await withKeepAlive(later(80, null).then(() => { throw new Error('banco caiu') }), { after: 20, every: 20 })
    expect(JSON.parse(await res.text())).toMatchObject({ _status: 500, error: expect.stringMatching(/Erro ao importar/) })
  })
})

describe('api() do navegador com resposta longa', () => {
  it('200 com _status de erro vira erro com a mensagem do servidor; 200 normal é sucesso', async () => {
    const { api } = await import('@/app/components/api')
    const real = globalThis.fetch
    try {
      globalThis.fetch = (async () => new Response(`   ${JSON.stringify({ error: 'Vídeo indisponível', _status: 422 })}`, { status: 200 })) as typeof fetch
      await expect(api('/api/ingest/youtube')).rejects.toMatchObject({ message: 'Vídeo indisponível', status: 422 })
      globalThis.fetch = (async () => new Response(`   ${JSON.stringify({ saved: 53 })}`, { status: 200 })) as typeof fetch
      await expect(api('/api/ingest/youtube')).resolves.toEqual({ saved: 53 })
    } finally { globalThis.fetch = real }
  })
})
