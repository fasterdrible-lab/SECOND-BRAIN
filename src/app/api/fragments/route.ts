import { NextRequest, NextResponse } from 'next/server'
import { readKnowledgeLight, clearKnowledge } from '@/lib/knowledge'
import { requestUserId, unauthenticated } from '@/lib/requestUser'
import { logError } from '@/lib/safeLog'
import { checkFragmentRoom } from '@/lib/planLimits'
import { readFragmentMeta } from '@/lib/fragmentMeta'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  try {
    const [kb, room, meta] = await Promise.all([readKnowledgeLight(userId), checkFragmentRoom(userId, 0), readFragmentMeta(userId)])
    const fragments = kb.fragments.map((f) => ({ ...f, state: meta.get(f.id)?.state ?? null, favorite: meta.get(f.id)?.favorite ?? false }))
    return NextResponse.json({
      fragments,
      total: fragments.length,
      limit: room.limit, // null = sem limite (Pro ou administrador)
      lastUpdated: kb.lastUpdated,
    })
  } catch (err) {
    logError('fragments', err, 'falha ao ler:')
    return NextResponse.json({ error: 'Erro ao carregar a memória' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  try {
    await clearKnowledge(userId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    logError('fragments', err, 'falha ao limpar:')
    return NextResponse.json({ error: 'Erro ao limpar a memória' }, { status: 500 })
  }
}
