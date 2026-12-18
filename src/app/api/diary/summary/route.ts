import { NextRequest, NextResponse } from 'next/server'
import { generateText } from 'ai'
import type mysql from 'mysql2/promise'
import { resolveChatProvider } from '@/lib/aiProviders'
import { getAiEnv } from '@/lib/aiSettings'
import { db } from '@/lib/db'
import { LIMITS } from '@/lib/limits'
import { limitOrNull } from '@/lib/rateLimit'
import { requestUserId, requestUserRole, unauthenticated } from '@/lib/requestUser'
import { logError } from '@/lib/safeLog'
import { consumeQuota, quotaExceededResponse } from '@/lib/usageQuota'

// Resumo do Diário: o SB resume o que a pessoa guardou desde `since`. Os trechos vão para a IA
// escolhida, como numa pergunta (conta na cota de perguntas). Nada é guardado.
export const runtime = 'nodejs'
export const maxDuration = 60

const MAX_DAYS = 31
const MAX_CHARS = 12_000 // ≈ 3 mil tokens de contexto
const TIMEOUT_MS = 50_000

export async function POST(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  const limited = limitOrNull(`query:${userId}`, LIMITS.queryPerUser.max, LIMITS.queryPerUser.windowMs)
  if (limited) return limited

  const body = await req.json().catch(() => null) as { since?: unknown; provider?: unknown } | null
  const since = typeof body?.since === 'string' ? new Date(body.since) : null
  if (!since || Number.isNaN(since.getTime()) || since.getTime() > Date.now() || Date.now() - since.getTime() > MAX_DAYS * 86_400_000) {
    return NextResponse.json({ error: 'Período inválido' }, { status: 400 })
  }

  const chat = resolveChatProvider(body?.provider, await getAiEnv())
  if (!chat.ok) return NextResponse.json({ error: chat.error, provider: chat.providerId }, { status: chat.statusCode })

  try {
    const [rows] = await db().query<mysql.RowDataPacket[]>(
      'SELECT text, source, created_at FROM sb_fragments WHERE user_id = ? AND created_at >= ? ORDER BY created_at ASC',
      [userId, since],
    )
    if (!rows.length) return NextResponse.json({ error: 'Você não guardou nada nesse período.' }, { status: 404 })

    // Divide o espaço entre os trechos para que todos apareçam, mesmo num período cheio.
    const share = Math.max(200, Math.floor(MAX_CHARS / rows.length))
    let used = 0
    const parts: string[] = []
    for (const r of rows) {
      if (used >= MAX_CHARS) break
      const t = String(r.text).replace(/\s+/g, ' ').trim().slice(0, share)
      parts.push(`Fonte: "${r.source ?? 'sem fonte'}"\n${t}`)
      used += t.length
    }

    const quota = await consumeQuota(userId, 'query', requestUserRole(req))
    if (!quota.ok) return quotaExceededResponse('query', quota.limit)

    const { text } = await generateText({
      model: chat.model,
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
      maxRetries: 1,
      maxTokens: 700,
      system: 'Você é o SB, o segundo cérebro do usuário. Escreva sempre "SB". Responda em português do Brasil.',
      prompt: `Resuma o que eu aprendi neste período, com base só nos trechos abaixo. Agrupe por assunto, em tópicos curtos em markdown, e termine com uma frase sobre como os assuntos se ligam (se ligarem). Não invente nada que não esteja nos trechos.\n\n${parts.join('\n\n---\n\n')}`,
    })
    if (!text.trim()) throw new Error('resposta vazia da IA')
    return NextResponse.json({ summary: text.trim(), fragments: rows.length, provider: chat.label }, { headers: { 'cache-control': 'no-store' } })
  } catch (err) {
    logError('diary/summary', err)
    return NextResponse.json({ error: `Não foi possível gerar o resumo com ${chat.label}. Tente de novo ou troque de IA.`, provider: chat.providerId }, { status: 502 })
  }
}
