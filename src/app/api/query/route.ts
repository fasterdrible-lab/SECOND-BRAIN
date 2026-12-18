import { NextRequest } from 'next/server'
import { requestUserId, requestUserRole, unauthenticated } from '@/lib/requestUser'
import { NextResponse } from 'next/server'
import { createDataStreamResponse, streamText } from 'ai'
import { embedTextOrNull, getEmbeddingConfig } from '@/lib/embeddings'
import { rankRelevantFragments } from '@/lib/search'
import { readKnowledge } from '@/lib/knowledge'
import { saveConversation } from '@/lib/history'
import { saveAnswerSources, toSource } from '@/lib/answerMeta'
import { resolveChatProvider } from '@/lib/aiProviders'
import { getAiEnv } from '@/lib/aiSettings'
import { withoutCallingName } from '@/lib/assistantName'
import { LIMITS } from '@/lib/limits'
import { limitOrNull } from '@/lib/rateLimit'
import { consumeQuota, quotaExceededResponse } from '@/lib/usageQuota'
import { logError } from '@/lib/safeLog'

export const runtime = 'nodejs'
export const maxDuration = 60

type ClientMessage = { role: string; content: string }

function aiTimeoutMs(): number {
  const n = Number(process.env.QUERY_AI_TIMEOUT_MS)
  return Number.isInteger(n) && n > 0 ? n : 55_000
}

export async function POST(req: NextRequest) {
  try {
    return await answer(req)
  } catch (err) {
    // Falha antes do streaming (banco, provedor): mensagem genérica; detalhe mascarado no log.
    logError('api/query', err)
    return NextResponse.json({ error: 'Não foi possível responder agora. Tente novamente.' }, { status: 500 })
  }
}

async function answer(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()

  const limited = limitOrNull(`query:${userId}`, LIMITS.queryPerUser.max, LIMITS.queryPerUser.windowMs)
  if (limited) return limited
  let body: { messages?: ClientMessage[]; provider?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  }
  const { messages, provider } = body
  const last = Array.isArray(messages) ? messages.filter((m) => m?.role === 'user').at(-1)?.content : ''
  const question = typeof last === 'string' ? last : ''

  if (!question.trim()) {
    return NextResponse.json({ error: 'Pergunta vazia' }, { status: 400 })
  }

  const chatProvider = resolveChatProvider(provider, await getAiEnv())

  if (!chatProvider.ok) {
    return NextResponse.json(
      {
        error: chatProvider.error,
        provider: chatProvider.providerId,
      },
      { status: chatProvider.statusCode },
    )
  }

  const embeddingCfg = getEmbeddingConfig()
  const kb = await readKnowledge(userId, embeddingCfg.model)

  if (kb.fragments.length === 0) {
    return NextResponse.json(
      { error: 'Base de conhecimento vazia. Vá para a aba **Aprender** e ensine algo primeiro!' },
      { status: 422 },
    )
  }

  const subject = withoutCallingName(question)
  const queryEmbedding = await embedTextOrNull(subject, embeddingCfg)
  if (!queryEmbedding) {
    console.warn('[api/query] embedding lookup failed, using lexical fallback')
  }
  const relevant = rankRelevantFragments(subject, queryEmbedding?.vector ?? null, kb.fragments, 6)

  if (relevant.length === 0) {
    return NextResponse.json(
      { error: 'Não encontrei nada relacionado a essa pergunta na base de conhecimento.' },
      { status: 404 },
    )
  }

  // Cota diária: conta só quando a IA vai mesmo ser chamada (pergunta sem resultado não gasta).
  const quota = await consumeQuota(userId, 'query', requestUserRole(req))
  if (!quota.ok) return quotaExceededResponse('query', quota.limit)

  const context = relevant
    .map(
      (f, i) =>
        `[${i + 1}] Fonte: "${f.source}" (${new Date(f.createdAt).toLocaleDateString('pt-BR')})\n${f.text}`,
    )
    .join('\n\n---\n\n')

  // Número da conversa e trechos usados vão ao navegador antes do texto ("Ver fontes", 👍 / 👎).
  const conversationId = crypto.randomUUID()
  const sources = relevant.map(toSource)

  const result = streamText({
    model: chatProvider.model,
    // Sem resposta do provedor, desiste antes do limite da rota (maxDuration 60 s).
    abortSignal: AbortSignal.timeout(aiTimeoutMs()),
    maxRetries: 1,
    system: `Você é o Second Brain do usuário — uma mente artificial pessoal que guarda e conecta conhecimento. Seu nome é SB; escreva sempre "SB".

Você tem acesso a fragmentos do que o usuário ensinou. Sua função é:
1. Sintetizar o que você sabe sobre o assunto perguntado
2. Conectar conceitos relacionados quando relevante
3. Citar as fontes entre colchetes, ex: [fonte: livro X]
4. Ser honesto quando os fragmentos forem insuficientes

Responda em português, de forma clara e organizada. Use markdown para estruturar quando necessário.`,
    messages: [
      {
        role: 'user',
        content: `Pergunta: ${question}\n\nFragmentos relevantes da base de conhecimento:\n\n${context}`,
      },
    ],
    // Grava antes de o stream fechar: quando a resposta termina na tela, já dá para avaliar.
    onFinish: async ({ text }) => {
      try {
        await saveConversation(question, text, userId, conversationId)
        await saveAnswerSources(conversationId, userId, sources)
      } catch (err) { logError('api/query', err, 'falha ao gravar a conversa:') }
    },
    onError: ({ error }) => {
      logError('api/query', error, 'streamText:')
    },
  })

  return createDataStreamResponse({
    execute: (stream) => {
      stream.writeMessageAnnotation({ conversationId, sources })
      result.mergeIntoDataStream(stream)
    },
    onError: (error) => {
      logError('api/query', error, 'stream:')
      return `Falha ao gerar resposta com ${chatProvider.label}. Tente trocar de API.`
    },
  })
}
