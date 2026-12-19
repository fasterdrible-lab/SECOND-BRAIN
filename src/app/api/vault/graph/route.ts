import { NextRequest, NextResponse } from 'next/server'
import type mysql from 'mysql2/promise'
import { db } from '@/lib/db'
import { requestUserId, unauthenticated } from '@/lib/requestUser'
import { logError } from '@/lib/safeLog'
import { buildTopicGraph, GRAPH_PERIODS, isGraphPeriod } from '@/lib/topicGraph'

export const runtime = 'nodejs'

// Usa o pool compartilhado (lib/db): antes havia um pool próprio com host e usuário de outro
// sistema embutidos como padrão.
/** Tópicos e ligações da memória da pessoa. `?period=week|month` conta só o que foi guardado nesse período. */
export async function GET(req: NextRequest) {
  try {
    const userId = requestUserId(req)
    if (!userId) return unauthenticated()
    const period = req.nextUrl.searchParams.get('period') ?? 'all'
    if (!isGraphPeriod(period)) return NextResponse.json({ error: 'Período inválido.' }, { status: 400 })
    const days = GRAPH_PERIODS[period]
    const [rows] = await db().query<mysql.RowDataPacket[]>(
      `SELECT topics FROM sb_fragments WHERE topics IS NOT NULL AND user_id = ?${days ? ' AND created_at >= ?' : ''}`,
      days ? [userId, new Date(Date.now() - days * 86_400_000)] : [userId],
    )
    return NextResponse.json(buildTopicGraph(rows as { topics: unknown }[]))
  } catch (err) {
    logError('graph', err, 'falha:')
    return NextResponse.json({ error: 'Erro ao gerar grafo' }, { status: 500 })
  }
}
