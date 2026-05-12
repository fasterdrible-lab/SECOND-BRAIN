import { NextResponse } from 'next/server'
import { readKnowledgeLight, clearKnowledge } from '@/lib/knowledge'

export const runtime = 'nodejs'

export async function GET() {
  const kb = await readKnowledgeLight()
  const fragments = kb.fragments
  return NextResponse.json({
    fragments,
    total: fragments.length,
    lastUpdated: kb.lastUpdated,
  })
}

export async function DELETE() {
  await clearKnowledge()
  return NextResponse.json({ ok: true })
}
