import { NextRequest, NextResponse } from 'next/server'
import mysql from 'mysql2/promise'

function getPool() {
  return mysql.createPool({
    host:     process.env.MYSQL_HOST     || '177.104.186.227',
    port:     Number(process.env.MYSQL_PORT || 3306),
    user:     process.env.MYSQL_USER     || 'fast5342_AV3D',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'fast5342_AV3D',
    waitForConnections: true,
    connectionLimit: 5,
    charset: 'utf8mb4',
  })
}

let pool: mysql.Pool | null = null
function db(): mysql.Pool {
  if (!pool) pool = getPool()
  return pool
}

export async function GET(req: NextRequest) {
  try {
    const userId = req.headers.get('x-user-id') ?? ''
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
    console.error('graph error', err)
    return NextResponse.json({ error: 'Erro ao gerar grafo' }, { status: 500 })
  }
}
