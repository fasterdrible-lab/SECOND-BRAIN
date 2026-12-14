import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminGuard'
import { embedTexts, getEmbeddingConfig, LEGACY_EMBEDDING_MODEL } from '@/lib/embeddings'
import { embeddingCoverage, listFragmentsMissingEmbedding, saveEmbeddings } from '@/lib/knowledge'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

export const runtime = 'nodejs'

const BATCH = 32
const NO_STORE = { 'cache-control': 'no-store' }

/** Índice de busca semântica: quantos fragmentos (de todos os usuários) têm vetor do modelo ativo. */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Acesso restrito a administradores' }, { status: 403 })

  const cfg = getEmbeddingConfig()
  if (cfg.model === LEGACY_EMBEDDING_MODEL) {
    return NextResponse.json({ provider: cfg.provider, model: cfg.model, indexable: false }, { headers: NO_STORE })
  }
  const { total, indexed } = await embeddingCoverage(cfg.model)
  return NextResponse.json({ provider: cfg.provider, model: cfg.model, indexable: true, total, indexed }, { headers: NO_STORE })
}

/** Gera vetores para até BATCH fragmentos sem vetor do modelo ativo. Chamar de novo até remaining = 0. */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Acesso restrito a administradores' }, { status: 403 })
  if (!checkRateLimit(`admin-embeddings:${admin.id}`, 120, 60_000)) return rateLimitResponse()

  const cfg = getEmbeddingConfig()
  if (cfg.model === LEGACY_EMBEDDING_MODEL) {
    return NextResponse.json({ error: 'Indexação disponível só com EMBEDDING_PROVIDER=ollama' }, { status: 409 })
  }

  const pending = await listFragmentsMissingEmbedding(cfg.model, BATCH)
  let indexed = 0
  if (pending.length > 0) {
    try {
      const { vectors } = await embedTexts(pending.map((p) => p.text), cfg)
      indexed = await saveEmbeddings(cfg.model, pending.map((p, i) => ({ id: p.id, vector: vectors[i] })))
    } catch (err) {
      console.error('[admin/embeddings] falha ao indexar:', err instanceof Error ? err.message : err)
      return NextResponse.json({ error: 'Provedor de vetores indisponível. Tente de novo em instantes.' }, { status: 502 })
    }
  }
  const { total, indexed: done } = await embeddingCoverage(cfg.model)
  return NextResponse.json({ model: cfg.model, indexed, total, done, remaining: total - done }, { headers: NO_STORE })
}
