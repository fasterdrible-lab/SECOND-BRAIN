// Vetores (embeddings) para busca semântica.
//
// O provedor é escolhido por EMBEDDING_PROVIDER:
//   openai (padrão, legado) → text-embedding-3-small via OpenAI (precisa de OPENAI_API_KEY)
//   ollama                  → modelo local (padrão embeddinggemma) via OLLAMA_BASE_URL;
//                             o texto não sai da infraestrutura própria.
//
// Cada vetor carrega o id do modelo que o gerou (ex.: "ollama:embeddinggemma"). Vetores de
// modelos diferentes não são comparáveis — a busca só compara vetores do mesmo modelo.
// Portado de SALEIA services/embeddings/ollama_provider.py (/api/embed + truncate, retentativa, cache).
import { embedMany } from 'ai'
import { createOpenAI } from '@ai-sdk/openai'
import { getAiEnv } from './aiSettings'

type Env = Record<string, string | undefined>

export const LEGACY_EMBEDDING_MODEL = 'openai:text-embedding-3-small'
const OPENAI_EMBEDDING_MODEL_ID = 'text-embedding-3-small'
const TRANSIENT_STATUS = new Set([408, 425, 429, 500, 502, 503, 504])
const MAX_RETRIES = 2
const CACHE_MAX = 256
const OLLAMA_BATCH = 16

export type EmbeddingConfig =
  | { provider: 'openai'; model: string }
  | { provider: 'ollama'; model: string; baseUrl: string; ollamaModel: string; timeoutMs: number }

export type EmbeddingBatch = { model: string; vectors: number[][] }

export function getEmbeddingConfig(env: Env = process.env): EmbeddingConfig {
  const provider = (env.EMBEDDING_PROVIDER ?? '').trim().toLowerCase()
  if (provider === 'ollama') {
    const ollamaModel = (env.OLLAMA_EMBEDDING_MODEL ?? '').trim() || 'embeddinggemma'
    const timeout = Number(env.EMBEDDING_TIMEOUT_MS)
    return {
      provider: 'ollama',
      model: `ollama:${ollamaModel}`,
      baseUrl: ((env.OLLAMA_BASE_URL ?? '').trim() || 'http://127.0.0.1:11434').replace(/\/+$/, ''),
      ollamaModel,
      timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : 30_000,
    }
  }
  return { provider: 'openai', model: LEGACY_EMBEDDING_MODEL }
}

// ─── Cache LRU por (modelo, texto exato) ───────────────────────────────────

const cache = new Map<string, number[]>()

function cacheKey(model: string, text: string) {
  return `${model}\u0000${text}`
}

function fromCache(model: string, text: string): number[] | undefined {
  const key = cacheKey(model, text)
  const vec = cache.get(key)
  if (vec) {
    cache.delete(key)
    cache.set(key, vec)
  }
  return vec
}

function toCache(model: string, text: string, vec: number[]) {
  cache.set(cacheKey(model, text), vec)
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string)
}

export function clearEmbeddingCache() {
  cache.clear()
}

// ─── Provedores ────────────────────────────────────────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function ollamaEmbed(
  cfg: Extract<EmbeddingConfig, { provider: 'ollama' }>,
  texts: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<number[][]> {
  let lastError: unknown
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetchImpl(`${cfg.baseUrl}/api/embed`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: cfg.ollamaModel, input: texts, truncate: true }),
        signal: AbortSignal.timeout(cfg.timeoutMs),
      })
      if (TRANSIENT_STATUS.has(res.status) && attempt < MAX_RETRIES) {
        await sleep(500 * (attempt + 1))
        continue
      }
      if (res.status === 404) throw new Error(`modelo '${cfg.ollamaModel}' não encontrado no Ollama (ollama pull ${cfg.ollamaModel})`)
      if (!res.ok) throw new Error(`Ollama respondeu HTTP ${res.status}`)
      const data = (await res.json()) as { embeddings?: unknown }
      const vecs = data.embeddings
      if (
        !Array.isArray(vecs) ||
        vecs.length !== texts.length ||
        !vecs.every((v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'number'))
      ) {
        throw new Error('resposta do Ollama sem "embeddings" válido')
      }
      return vecs as number[][]
    } catch (err) {
      lastError = err
      const transient = err instanceof TypeError || (err instanceof Error && err.name === 'TimeoutError')
      if (transient && attempt < MAX_RETRIES) {
        await sleep(500 * (attempt + 1))
        continue
      }
      break
    }
  }
  throw new Error(`Ollama inacessível em ${cfg.baseUrl}: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
}

async function openAiEmbed(texts: string[]): Promise<number[][]> {
  const { OPENAI_API_KEY } = await getAiEnv()
  const model = createOpenAI({ apiKey: OPENAI_API_KEY, compatibility: 'strict' }).embedding(OPENAI_EMBEDDING_MODEL_ID)
  const { embeddings } = await embedMany({ model, values: texts })
  return embeddings
}

// ─── API pública ───────────────────────────────────────────────────────────

export type EmbeddingKind = 'query' | 'document'

/**
 * Prefixos de tarefa do EmbeddingGemma (model card): separam bem pergunta de trecho.
 * Medido em português (14/12/2026): relevantes 0,38–0,52 e irrelevantes ≤ 0,25 com prefixo,
 * contra irrelevantes até 0,37 sem prefixo (acima do corte 0,3 da busca).
 */
export function embeddingInput(cfg: EmbeddingConfig, kind: EmbeddingKind, text: string): string {
  if (cfg.provider !== 'ollama' || !cfg.ollamaModel.startsWith('embeddinggemma')) return text
  return kind === 'query' ? `task: search result | query: ${text}` : `title: none | text: ${text}`
}

export async function embedTexts(
  rawTexts: string[],
  cfg: EmbeddingConfig = getEmbeddingConfig(),
  kind: EmbeddingKind = 'document',
): Promise<EmbeddingBatch> {
  if (rawTexts.length === 0) return { model: cfg.model, vectors: [] }
  const texts = rawTexts.map((t) => embeddingInput(cfg, kind, t))

  const vectors: (number[] | undefined)[] = texts.map((t) => fromCache(cfg.model, t))
  const missing = texts.map((t, i) => (vectors[i] ? -1 : i)).filter((i) => i >= 0)

  if (missing.length > 0) {
    const pending = missing.map((i) => texts[i])
    let fresh: number[][]
    if (cfg.provider === 'ollama') {
      // Lotes pequenos: na CPU um documento grande inteiro estouraria o timeout de uma chamada.
      fresh = []
      for (let i = 0; i < pending.length; i += OLLAMA_BATCH) {
        fresh.push(...(await ollamaEmbed(cfg, pending.slice(i, i + OLLAMA_BATCH))))
      }
    } else {
      fresh = await openAiEmbed(pending)
    }
    missing.forEach((idx, j) => {
      vectors[idx] = fresh[j]
      toCache(cfg.model, texts[idx], fresh[j])
    })
  }
  return { model: cfg.model, vectors: vectors as number[][] }
}

/** Vetor da pergunta, ou null se o provedor falhar (a busca cai para a lexical). */
export async function embedTextOrNull(
  text: string,
  cfg: EmbeddingConfig = getEmbeddingConfig(),
): Promise<{ model: string; vector: number[] } | null> {
  try {
    const { model, vectors } = await embedTexts([text], cfg, 'query')
    return { model, vector: vectors[0] }
  } catch (err) {
    console.warn(`[embeddings] falha em ${cfg.model}:`, err instanceof Error ? err.message : err)
    return null
  }
}

/** Vetores dos trechos; em falha devolve vetores vazios (o fragmento é salvo e indexado depois). */
export async function embedTextsOrEmpty(texts: string[], cfg: EmbeddingConfig = getEmbeddingConfig()): Promise<EmbeddingBatch> {
  try {
    return await embedTexts(texts, cfg)
  } catch (err) {
    console.warn(`[embeddings] falha em ${cfg.model}:`, err instanceof Error ? err.message : err)
    return { model: cfg.model, vectors: texts.map(() => []) }
  }
}
