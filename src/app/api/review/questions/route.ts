import { NextRequest, NextResponse } from 'next/server'
import { generateText } from 'ai'
import { resolveChatProvider } from '@/lib/aiProviders'
import { getAiEnv } from '@/lib/aiSettings'
import { LIMITS } from '@/lib/limits'
import { limitOrNull } from '@/lib/rateLimit'
import { requestUserId, requestUserRole, unauthenticated } from '@/lib/requestUser'
import { fragmentsForTopic, parseQuestions, topicKey } from '@/lib/review'
import { logError } from '@/lib/safeLog'
import { consumeQuota, quotaExceededResponse } from '@/lib/usageQuota'

// Perguntas de revisão: a IA escolhida cria 3 perguntas e respostas SÓ com os trechos da pessoa sobre o tema.
// Os trechos vão para a IA como numa pergunta (conta na cota de perguntas). Nada é guardado.
export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  const limited = limitOrNull(`query:${userId}`, LIMITS.queryPerUser.max, LIMITS.queryPerUser.windowMs)
  if (limited) return limited
  const body = await req.json().catch(() => null) as { topic?: unknown; provider?: unknown } | null
  if (typeof body?.topic !== 'string' || !body.topic.trim()) return NextResponse.json({ error: 'Informe o tema' }, { status: 400 })
  const topic = topicKey(body.topic)

  const chat = resolveChatProvider(body.provider, await getAiEnv())
  if (!chat.ok) return NextResponse.json({ error: chat.error, provider: chat.providerId }, { status: chat.statusCode })

  try {
    const parts = await fragmentsForTopic(userId, topic)
    if (!parts.length) return NextResponse.json({ error: 'Esse tema não está na sua memória' }, { status: 404 })
    const quota = await consumeQuota(userId, 'query', requestUserRole(req))
    if (!quota.ok) return quotaExceededResponse('query', quota.limit)

    const { text } = await generateText({
      model: chat.model,
      abortSignal: AbortSignal.timeout(50_000),
      maxRetries: 1,
      maxTokens: 900,
      system: 'Você é o SB, o segundo cérebro do usuário. Escreva sempre "SB". Responda em português do Brasil.',
      prompt: `Crie 3 perguntas de revisão sobre "${topic}" para eu testar se lembro do que guardei. Use SÓ as informações dos trechos abaixo; não invente nada. Cada resposta deve ter no máximo 3 frases.
Retorne SOMENTE uma lista JSON, sem markdown: [{"pergunta":"...","resposta":"..."}]

${parts.map((p) => `Fonte: "${p.source}"\n${p.text}`).join('\n\n---\n\n')}`,
    })
    const questions = parseQuestions(text)
    if (!questions.length) throw new Error('a IA não devolveu perguntas no formato pedido')
    return NextResponse.json({ topic, questions, provider: chat.label }, { headers: { 'cache-control': 'no-store' } })
  } catch (err) {
    logError('review/questions', err)
    return NextResponse.json({ error: `Não foi possível criar as perguntas com ${chat.label}. Tente de novo ou troque de IA.`, provider: chat.providerId }, { status: 502 })
  }
}
