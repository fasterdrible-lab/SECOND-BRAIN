import { NextRequest, NextResponse } from 'next/server'
import { withKeepAlive } from '@/lib/keepAlive'
import { requestUserId, requestUserRole, unauthenticated } from '@/lib/requestUser'
import { LIMITS } from '@/lib/limits'
import { limitOrNull } from '@/lib/rateLimit'
import { consumeQuota, quotaExceededResponse } from '@/lib/usageQuota'
import { logError } from '@/lib/safeLog'
import { fragmentLimitErrorResponse, fragmentRoomOrNull } from '@/lib/planLimits'
import { embedTextsOrEmpty } from '@/lib/embeddings'
import { saveFragments } from '@/lib/knowledge'
import { generateTopics } from '@/lib/tagger'
import { getUploadLimits, prepareUpload, tooLarge, UPLOAD_ERROR_STATUS, UploadError } from '@/lib/uploadExtract'
import type { Fragment } from '@/types/knowledge'

export const runtime = 'nodejs'
export const maxDuration = 60

// Folga para os cabeçalhos do multipart (boundary, nome do campo, tipo).
const MULTIPART_OVERHEAD = 64 * 1024

function fail(err: UploadError) {
  return NextResponse.json({ error: err.message }, { status: UPLOAD_ERROR_STATUS[err.code] })
}

// Importação longa não vira 504 no nginx (ver src/lib/keepAlive.ts).
export function POST(req: NextRequest) {
  return withKeepAlive(importar(req))
}

async function importar(req: NextRequest): Promise<Response> {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  const limited = limitOrNull(`import:${userId}`, LIMITS.importPerUser.max, LIMITS.importPerUser.windowMs)
  if (limited) return limited
  const limits = getUploadLimits()

  // Recusa cedo pelo cabeçalho, antes de ler o corpo para a memória.
  const declared = Number(req.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > limits.maxBytes + MULTIPART_OVERHEAD) {
    return fail(tooLarge(limits))
  }

  try {
    let file: File | null
    try {
      const value = (await req.formData()).get('file')
      file = value instanceof File ? value : null
    } catch {
      return NextResponse.json({ error: 'Envio inválido. Tente novamente.' }, { status: 400 })
    }
    if (!file) {
      return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 400 })
    }
    if (file.size > limits.maxBytes) return fail(tooLarge(limits))

    const upload = await prepareUpload(new Uint8Array(await file.arrayBuffer()), file.name, limits)

    const full = await fragmentRoomOrNull(userId, upload.chunks.length)
    if (full) return full

    const quota = await consumeQuota(userId, 'import', requestUserRole(req))
    if (!quota.ok) return quotaExceededResponse('import', quota.limit)

    const [emb, topics] = await Promise.all([
      embedTextsOrEmpty(upload.chunks),
      generateTopics(upload.chunks[0]),
    ])

    const createdAt = new Date().toISOString()
    const fragments: Fragment[] = upload.chunks.map((chunk, i) => ({
      id: crypto.randomUUID(),
      text: chunk,
      source: upload.fileName,
      sourceType: 'file',
      embedding: emb.vectors[i] ?? [],
      embeddingModel: emb.model,
      createdAt,
      topics,
    }))

    await saveFragments(fragments, userId)

    return NextResponse.json({ saved: fragments.length, fileName: upload.fileName, topics, pages: upload.pages })
  } catch (err) {
    if (err instanceof UploadError) return fail(err)
    const overLimit = fragmentLimitErrorResponse(err)
    if (overLimit) return overLimit
    logError('upload', err, 'falha inesperada:')
    return NextResponse.json({ error: 'Erro ao processar o arquivo.' }, { status: 500 })
  }
}
