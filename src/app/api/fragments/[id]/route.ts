import { NextRequest, NextResponse } from 'next/server'
import { deleteFragment } from '@/lib/knowledge'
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
