import { NextRequest, NextResponse } from 'next/server'
import { readHistory, clearHistory } from '@/lib/history'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  try {
    const userId = req.headers.get('x-user-id') ?? ''
    const conversations = await readHistory(userId)
    return NextResponse.json({ conversations, total: conversations.length })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const userId = req.headers.get('x-user-id') ?? ''
    await clearHistory(userId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
