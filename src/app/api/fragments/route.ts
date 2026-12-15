import { NextRequest, NextResponse } from 'next/server'
import { readKnowledgeLight, clearKnowledge } from '@/lib/knowledge'
import { requestUserId, unauthenticated } from '@/lib/requestUser'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  const kb = await readKnowledgeLight(userId)
  const fragments = kb.fragments
  return NextResponse.json({
    fragments,
    total: fragments.length,
    lastUpdated: kb.lastUpdated,
  })
}

export async function DELETE(req: NextRequest) {
  const userId = requestUserId(req)
  if (!userId) return unauthenticated()
  await clearKnowledge(userId)
  return NextResponse.json({ ok: true })
}
