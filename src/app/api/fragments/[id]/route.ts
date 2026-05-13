import { NextRequest, NextResponse } from 'next/server'
import { deleteFragment } from '@/lib/knowledge'

export const runtime = 'nodejs'

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = req.headers.get('x-user-id') ?? ''
    const { id } = await params
    if (!id) return NextResponse.json({ error: 'ID obrigatorio' }, { status: 400 })
    await deleteFragment(id, userId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
