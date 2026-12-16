'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, errorText } from '../api'
import { useApp } from '../AppContext'
import type { CurrentUser } from '../types'
import { Badge, Button, ErrorState, Message, Modal, PasswordField, SkeletonList, useFeedback, type Msg } from '../ui'

type Mode = 'open' | 'closed'
function RegistrationSetting() {
  const [mode, setMode] = useState<Mode | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  useEffect(() => {
    api<{ mode: Mode }>('/api/admin/registration').then((d) => setMode(d.mode)).catch((e) => setMsg({ type: 'error', text: errorText(e) }))
  }, [])
  const change = async (next: Mode) => {
    setBusy(true); setMsg(null)
    try {
      const d = await api<{ mode: Mode }>('/api/admin/registration', { method: 'PUT', json: { mode: next } })
      setMode(d.mode)
      setMsg({ type: 'success', text: d.mode === 'open' ? 'Cadastro aberto (novas contas aguardam aprovação).' : 'Cadastro fechado.' })
    } catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setBusy(false)
  }
  return (
    <div>
      <label htmlFor="registration-mode" className="mb-1.5 block text-[13px] font-medium text-soft">Cadastro público</label>
      <select id="registration-mode" className="sb-field" value={mode ?? ''} disabled={mode === null || busy} onChange={(e) => change(e.target.value as Mode)}>
        {mode === null && <option value="">Carregando…</option>}
        <option value="open">Aberto: novas contas aguardam sua aprovação</option>
        <option value="closed">Fechado: ninguém novo consegue se cadastrar</option>
      </select>
      <Message msg={msg} className="mt-2" />
    </div>
  )
}

const STATUS = { active: ['success', 'Ativo'], pending: ['warning', 'Aguardando'], disabled: [undefined, 'Desativado'] } as const

export function UsersPanel() {
  const { user } = useApp()
  if (user.data?.role !== 'admin') return <p className="text-sm text-muted">Sua conta não tem permissão de administração.</p>
  return <div className="flex flex-col gap-6"><RegistrationSetting /><UserList meId={user.data.id} /></div>
}

function UserList({ meId }: { meId: string }) {
  const { confirm } = useFeedback()
  const [users, setUsers] = useState<CurrentUser[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [resetting, setResetting] = useState<CurrentUser | null>(null)

  const load = useCallback(async () => {
    try { setUsers((await api<{ users: CurrentUser[] }>('/api/admin/users')).users); setError(null) }
    catch (e) { setError(errorText(e)) }
  }, [])
  useEffect(() => { void load() }, [load])

  const run = async (id: string, init: { method: string; json?: unknown }, ok: string) => {
    setBusy(id); setMsg(null)
    try { await api(`/api/admin/users/${encodeURIComponent(id)}`, init); setMsg({ type: 'success', text: ok }); await load() }
    catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setBusy(null)
  }
  const patch = (id: string, json: Record<string, string | boolean>, ok: string) => run(id, { method: 'PATCH', json }, ok)

  if (!users) return error ? <ErrorState text={error} onRetry={load} /> : <SkeletonList rows={3} label="Carregando usuários" />
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{users.length} {users.length === 1 ? 'usuário' : 'usuários'}</h3>
        <Button small icon="refresh" onClick={load}>Atualizar</Button>
      </div>
      <Message msg={msg ?? (error ? { type: 'error', text: error } : null)} className="mb-3" />
      <ul className="flex flex-col gap-3">
        {users.map((u) => {
          const me = u.id === meId
          const off = busy === u.id
          const [tone, label] = STATUS[u.status as keyof typeof STATUS] ?? [undefined, u.status]
          return (
            <li key={u.id} aria-label={u.name} className="rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">{u.name}{me && <Badge>você</Badge>}<Badge tone={tone}>{label}</Badge></p>
                  <p className="mt-1 break-all text-[13px] text-muted">{u.email}</p>
                </div>
                <div className="flex gap-2">
                  <select aria-label={`Perfil de ${u.name}`} className="sb-field !min-h-9 !w-auto !py-1 !text-[13px]" value={u.role} disabled={off || me} onChange={(e) => patch(u.id, { role: e.target.value }, 'Perfil atualizado.')}>
                    <option value="admin">Admin</option><option value="user">Usuário</option>
                  </select>
                  <select aria-label={`Plano de ${u.name}`} className="sb-field !min-h-9 !w-auto !py-1 !text-[13px]" value={u.plan} disabled={off} onChange={(e) => patch(u.id, { plan: e.target.value }, 'Plano atualizado.')}>
                    <option value="free">Free</option><option value="pro">Pro</option>
                  </select>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {u.status === 'pending' && <Button small variant="primary" disabled={off} onClick={() => patch(u.id, { status: 'active' }, 'Usuário permitido.')}>Permitir</Button>}
                {u.status === 'disabled' && <Button small disabled={off} onClick={() => patch(u.id, { status: 'active' }, 'Usuário reativado.')}>Reativar</Button>}
                <Button small disabled={off} onClick={() => setResetting(u)}>Redefinir senha</Button>
                {!me && u.status === 'active' && <Button small disabled={off} onClick={async () => { if (await confirm({ title: 'Encerrar sessões?', text: `${u.name} precisará entrar de novo em todos os aparelhos.`, confirmLabel: 'Encerrar' })) void patch(u.id, { revokeSessions: true }, 'Sessões encerradas.') }}>Encerrar sessões</Button>}
                {!me && u.status !== 'disabled' && <Button small variant="danger" disabled={off} onClick={() => patch(u.id, { status: 'disabled' }, 'Usuário desativado.')}>Desativar</Button>}
                {!me && <Button small variant="danger" disabled={off} onClick={async () => { if (await confirm({ title: `Excluir ${u.name}?`, text: 'A conta é excluída de forma permanente e não dá para desfazer.', confirmLabel: 'Excluir', danger: true })) void run(u.id, { method: 'DELETE' }, 'Usuário excluído.') }}>Excluir</Button>}
              </div>
            </li>
          )
        })}
      </ul>
      {resetting && <ResetPassword user={resetting} onClose={() => setResetting(null)} onSave={(password) => { void patch(resetting.id, { password }, 'Senha redefinida.'); setResetting(null) }} />}
    </div>
  )
}

function ResetPassword({ user, onClose, onSave }: { user: CurrentUser; onClose: () => void; onSave: (password: string) => void }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  return (
    <Modal title="Redefinir senha" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (password.length < 8) setError('Use ao menos 8 caracteres.'); else onSave(password) }}>
        <PasswordField label={`Nova senha de ${user.name}`} autoComplete="new-password" data-foco value={password} error={error} hint="Ao menos 8 caracteres. As sessões abertas da pessoa são encerradas." onChange={(e) => setPassword(e.target.value)} />
        <div className="mt-5 flex justify-end gap-2"><Button onClick={onClose}>Cancelar</Button><Button type="submit" variant="primary" disabled={!password}>Redefinir</Button></div>
      </form>
    </Modal>
  )
}
