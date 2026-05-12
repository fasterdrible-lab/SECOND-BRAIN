import { NextResponse } from 'next/server'
import { readKnowledge, clearKnowledge } from '@/lib/knowledge'

export const runtime = 'nodejs'

export async function GET() {
  const kb = readKnowledge()
  // Remove embeddings para não sobrecarregar a resposta
  const fragments = kb.fragments.map(({ embedding: _e, ...rest }) => rest)
  return NextResponse.json({
    fragments,
    total: fragments.length,
    lastUpdated: kb.lastUpdated,
  })
}

export async function DELETE() {
  clearKnowledge()
  return NextResponse.json({ ok: true })
}
