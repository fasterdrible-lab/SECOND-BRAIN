import { NextResponse, type NextRequest } from 'next/server'

// Identidade da requisição (Tarefa 1.6). O Proxy valida a sessão no banco e injeta x-user-id;
// o que o cliente mandar nesses cabeçalhos é descartado lá. Aqui as rotas só leem o valor
// e, se ele faltar, recusam: nunca consultam ou gravam como usuário "vazio".
export const IDENTITY_HEADERS = ['x-user-id', 'x-session-id', 'x-user-role', 'x-user-plan'] as const

export function requestUserId(req: NextRequest): string | null {
  const id = req.headers.get('x-user-id')?.trim()
  return id ? id : null
}

/** Papel do usuário, lido do banco pelo Proxy a cada requisição. */
export function requestUserRole(req: NextRequest): string | null {
  return req.headers.get('x-user-role')
}

export function unauthenticated() {
  return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
}

export function notFound(what = 'Registro') {
  return NextResponse.json({ error: `${what} não encontrado` }, { status: 404 })
}
