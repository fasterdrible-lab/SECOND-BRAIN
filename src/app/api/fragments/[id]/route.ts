import { NextRequest, NextResponse } from 'next/server'
import { deleteFragment } from '@/lib/knowledge'
import { setFragmentMeta } from '@/lib/fragmentMeta'
import { isFragmentState } from '@/lib/fragmentStates'
import { notFound, requestUserId, unauthenticated } from '@/lib/requestUser'
import { logError } from '@/lib/safeLog'

export const runtime = 'nodejs'

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const { id } = await params
    if (!id) return NextResponse.json({ error: 'ID obrigatório' }, { status: 400 })
    // Fragmento de outro usuário responde igual a um inexistente: não revela que ele existe.
    if (!(await deleteFragment(id, userId))) return notFound('Fragmento')
    return NextResponse.json({ ok: true })
  } catch (err) {
    logError('fragments', err, 'falha ao apagar:')
    return NextResponse.json({ error: 'Erro ao apagar o fragmento' }, { status: 500 })
  }
}

/** Muda o estado (`state`: estudado, testado, validado, hipotese, pendente ou null) e/ou o favorito (`favorite`). */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const { id } = await params
    const body = await req.json().catch(() => null) as { state?: unknown; favorite?: unknown } | null
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Envie o estado ou o favorito.' }, { status: 400 })
    const change: Parameters<typeof setFragmentMeta>[2] = {}
    if ('state' in body) {
      if (body.state !== null && !isFragmentState(body.state)) return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 })
      change.state = body.state
    }
    if ('favorite' in body) {
      if (typeof body.favorite !== 'boolean') return NextResponse.json({ error: 'Favorito deve ser verdadeiro ou falso.' }, { status: 400 })
      change.favorite = body.favorite
    }
    if (!('state' in change) && !('favorite' in change)) return NextResponse.json({ error: 'Envie o estado ou o favorito.' }, { status: 400 })
    const meta = await setFragmentMeta(id, userId, change)
    if (!meta) return notFound('Fragmento')
    return NextResponse.json({ ok: true, ...meta })
  } catch (err) {
    logError('fragments', err, 'falha ao marcar:')
    return NextResponse.json({ error: 'Erro ao salvar a marcação' }, { status: 500 })
  }
}
