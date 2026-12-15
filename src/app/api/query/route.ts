import { NextRequest } from 'next/server'
import { requestUserId, unauthenticated } from '@/lib/requestUser'
import { NextResponse } from 'next/server'
import { after } from 'next/server'
import { streamText } from 'ai'
import { embedTextOrNull, getEmbeddingConfig } from '@/lib/embeddings'
import { rankRelevantFragments } from '@/lib/search'
import { readKnowledge } from '@/lib/knowledge'
import { saveConversation } from '@/lib/history'
import { resolveChatProvider } from '@/lib/aiProviders'
import { getAiEnv } from '@/lib/aiSettings'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

export const runtime = 'nodejs'
export const maxDuration = 60

type ClientMessage = { role: string; content: string }

export async function POST(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()

  if (!checkRateLimit(`query:${userId}`, 30, 60_000)) {
    return rateLimitResponse()
  }
  const { messages, provider } = await req.json() as { messages: ClientMessage[]; provider?: string }
  const question = messages?.filter((m) => m.role === 'user').at(-1)?.content ?? ''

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

  const queryEmbedding = await embedTextOrNull(question, embeddingCfg)
  if (!queryEmbedding) {
    console.warn('[api/query] embedding lookup failed, using lexical fallback')
  }
  const relevant = rankRelevantFragments(question, queryEmbedding?.vector ?? null, kb.fragments, 6)

  if (relevant.length === 0) {
    return NextResponse.json(
      { error: 'Não encontrei nada relacionado a essa pergunta na base de conhecimento.' },
      { status: 404 },
    )
  }

  const context = relevant
    .map(
      (f, i) =>
        `[${i + 1}] Fonte: "${f.source}" (${new Date(f.createdAt).toLocaleDateString('pt-BR')})\n${f.text}`,
    )
    .join('\n\n---\n\n')

  const result = streamText({
    model: chatProvider.model,
    system: `Você é o Second Brain do usuário — uma mente artificial pessoal que guarda e conecta conhecimento.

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
    onFinish: ({ text }) => {
      after(saveConversation(question, text, userId).catch(() => {}))
    },
    onError: ({ error }) => {
      console.error('[api/query] streamText error', error)
    },
  })

  return result.toDataStreamResponse({
    getErrorMessage: (error) => {
      console.error('[api/query] stream response error', error)
      return `Falha ao gerar resposta com ${chatProvider.label}. Tente trocar de API.`
    },
  })
}
