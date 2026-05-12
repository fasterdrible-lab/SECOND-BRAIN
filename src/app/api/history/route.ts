import { NextResponse } from 'next/server'
import { readHistory, clearHistory } from '@/lib/history'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const conversations = await readHistory()
    return NextResponse.json({ conversations, total: conversations.length })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

export async function DELETE() {
  try {
    await clearHistory()
    return NextResponse.json({ ok: true })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
