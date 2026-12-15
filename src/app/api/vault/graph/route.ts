import { NextRequest, NextResponse } from 'next/server'
import type mysql from 'mysql2/promise'
import { db } from '@/lib/db'
import { requestUserId, unauthenticated } from '@/lib/requestUser'

export const runtime = 'nodejs'

// Usa o pool compartilhado (lib/db): antes havia um pool próprio com host e usuário de outro
// sistema embutidos como padrão.
export async function GET(req: NextRequest) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const [rows] = await db().query<mysql.RowDataPacket[]>(
      'SELECT topics FROM sb_fragments WHERE topics IS NOT NULL AND user_id = ?',
      [userId]
    )

    // Contagem de cada tópico
    const topicCount: Record<string, number> = {}
    // Contagem de co-ocorrências entre pares de tópicos
    const coCount: Record<string, number> = {}

    for (const row of rows) {
      let topics: string[] = []
      try { topics = JSON.parse(row.topics as string) } catch { continue }
      topics = topics.filter(Boolean)

      for (const t of topics) {
        topicCount[t] = (topicCount[t] ?? 0) + 1
      }

      // Pares
      for (let i = 0; i < topics.length; i++) {
        for (let j = i + 1; j < topics.length; j++) {
          const key = [topics[i], topics[j]].sort().join('|||')
          coCount[key] = (coCount[key] ?? 0) + 1
        }
      }
    }

    // Filtrar tópicos com pelo menos 1 ocorrência
    const nodes = Object.entries(topicCount).map(([id, count]) => ({ id, label: id, count }))

    // Filtrar links com pelo menos 1 co-ocorrência
    const links = Object.entries(coCount)
      .filter(([, v]) => v >= 1)
      .map(([key, value]) => {
        const [source, target] = key.split('|||')
        return { source, target, value }
      })

    return NextResponse.json({ nodes, links })
  } catch (err) {
    console.error('[graph] falha:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Erro ao gerar grafo' }, { status: 500 })
  }
}
