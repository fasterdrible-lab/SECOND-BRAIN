import { NextRequest, NextResponse } from 'next/server'
import { readKnowledgeLight, clearKnowledge } from '@/lib/knowledge'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const userId = req.headers.get('x-user-id') ?? ''
  const kb = await readKnowledgeLight(userId)
  const fragments = kb.fragments
  return NextResponse.json({
    fragments,
    total: fragments.length,
    lastUpdated: kb.lastUpdated,
  })
}

export async function DELETE(req: NextRequest) {
  const userId = req.headers.get('x-user-id') ?? ''
  await clearKnowledge(userId)
  return NextResponse.json({ ok: true })
}
