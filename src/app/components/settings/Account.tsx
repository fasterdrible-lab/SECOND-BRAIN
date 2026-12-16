'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, errorText } from '../api'
import { logout, useApp } from '../AppContext'
import { Badge, Button, ErrorState, Message, PasswordField, SkeletonList, TextField, useFeedback, type Msg } from '../ui'
import { Section } from './Section'

// ── Perfil e senha ───────────────────────────────────────────────────
export function ProfilePanel({ onPasswordChanged }: { onPasswordChanged: () => void }) {
  const { user, refreshUser } = useApp()
  if (!user.data) return user.error ? <ErrorState text={user.error} onRetry={refreshUser} /> : <SkeletonList rows={1} label="Carregando perfil" />
  return <Profile key={user.data.id} onPasswordChanged={onPasswordChanged} />
}

function Profile({ onPasswordChanged }: { onPasswordChanged: () => void }) {
  const { user, setUser, memory } = useApp()
  const me = user.data!
  const [name, setName] = useState(me.name)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  const [pwOpen, setPwOpen] = useState(false)
  const used = memory.data?.fragments.length
  const limit = memory.data?.limit ?? null

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      await api('/api/auth/profile', { method: 'PATCH', json: { name: name.trim() } })
      setUser((u) => u.data ? { ...u, data: { ...u.data, name: name.trim() } } : u)
      setMsg({ type: 'success', text: 'Nome atualizado!' })
    } catch (err) { setMsg({ type: 'error', text: errorText(err) }) }
    setBusy(false)
  }

  return (
    <Section label="Perfil e conta">
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gold text-lg font-bold text-bg" aria-hidden="true">{me.name.charAt(0).toUpperCase()}</span>
        <div className="min-w-0">
          <p className="truncate font-medium">{me.name}</p>
          <p className="truncate text-sm text-muted">{me.email}</p>
        </div>
        <span className="ml-auto"><Badge tone={me.plan === 'pro' ? 'gold' : undefined}>{me.plan === 'pro' ? 'PRO' : 'FREE'}</Badge></span>
      </div>
      {used !== undefined && (
        <div className="mt-4 text-[13px] text-muted">
          {limit === null ? `${used.toLocaleString('pt-BR')} fragmentos (sem limite)` : `${used.toLocaleString('pt-BR')} de ${limit.toLocaleString('pt-BR')} fragmentos do plano`}
          {limit !== null && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(used / limit * 100, 100)}%` }} /></div>}
        </div>
      )}
      <form onSubmit={save} className="mt-5 flex items-end gap-2 border-t border-line pt-5">
        <TextField label="Nome de exibição" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="primary" loading={busy} disabled={!name.trim() || name.trim() === me.name}>Salvar</Button>
      </form>
      <Message msg={msg} className="mt-2" />
      <div className="mt-5 flex flex-wrap gap-2">
        <Button aria-expanded={pwOpen} onClick={() => setPwOpen((v) => !v)}>{pwOpen ? 'Cancelar troca de senha' : 'Alterar senha'}</Button>
        <Button variant="danger" icon="logout" onClick={logout}>Sair da conta</Button>
      </div>
      {pwOpen && <PasswordForm onDone={() => { setPwOpen(false); onPasswordChanged() }} />}
    </Section>
  )
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const { toast } = useFeedback()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (next.length < 8) { setError('A nova senha deve ter ao menos 8 caracteres.'); return }
    if (next !== confirm) { setError('As senhas não coincidem.'); return }
    setBusy(true); setError(null)
    try {
      const d = await api<{ otherSessionsEnded?: number }>('/api/auth/profile', { method: 'PATCH', json: { currentPassword: current, newPassword: next } })
      const n = d.otherSessionsEnded ?? 0
      toast('success', n > 0 ? `Senha alterada! ${n} sessão(ões) em outros aparelhos foram encerradas.` : 'Senha alterada!')
      onDone(); return
    } catch (err) { setError(errorText(err)) }
    setBusy(false)
  }
  return (
    <form onSubmit={save} className="mt-4 flex flex-col gap-3">
      <PasswordField label="Senha atual" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      <PasswordField label="Nova senha" autoComplete="new-password" hint="Ao menos 8 caracteres." value={next} onChange={(e) => setNext(e.target.value)} />
      <PasswordField label="Confirmar nova senha" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      <Message msg={error ? { type: 'error', text: error } : null} />
      <Button type="submit" variant="primary" loading={busy} disabled={!current || !next || !confirm} className="self-start">Salvar nova senha</Button>
    </form>
  )
}

// ── Sessões ──────────────────────────────────────────────────────────
type SessionInfo = { id: string; createdAt: string; lastSeenAt: string; userAgent: string | null; ip: string | null; current: boolean }

/** "Chrome no Windows", "Safari no iPhone"… — só para o usuário reconhecer o aparelho. */
function describeDevice(ua: string | null): string {
  if (!ua) return 'Aparelho desconhecido'
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador'
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${browser} no ${os}` : browser
}
const fmt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function SessionsPanel({ version }: { version: number }) {
  const { confirm } = useFeedback()
  const [sessions, setSessions] = useState<SessionInfo[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)

  const load = useCallback(async () => {
    try { setSessions((await api<{ sessions: SessionInfo[] }>('/api/auth/sessions')).sessions) }
    catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
  }, [])
  useEffect(() => { void load() }, [load, version])

  const end = async (s: SessionInfo) => {
    if (s.current && !await confirm({ title: 'Sair deste aparelho?', text: 'Você precisará entrar de novo para usar o Second Brain aqui.', confirmLabel: 'Sair' })) return
    setBusy(s.id); setMsg(null)
    try {
      const d = await api<{ current?: boolean }>(`/api/auth/sessions/${encodeURIComponent(s.id)}`, { method: 'DELETE' })
      if (d.current) { window.location.href = '/login'; return }
      setMsg({ type: 'success', text: 'Sessão encerrada.' }); await load()
    } catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setBusy(null)
  }
  const endOthers = async () => {
    setBusy('others'); setMsg(null)
    try {
      const d = await api<{ ended?: number }>('/api/auth/sessions', { method: 'POST', json: { action: 'revoke-others' } })
      setMsg({ type: 'success', text: `${d.ended ?? 0} sessão(ões) encerrada(s).` }); await load()
    } catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setBusy(null)
  }

  return (
    <Section label="Sessões ativas" title="Sessões ativas" text="Aparelhos conectados à sua conta. Encerre os que você não reconhece.">
      {!sessions && !msg && <div role="status" aria-label="Carregando sessões" className="sb-skeleton h-16" />}
      <Message msg={msg} className="mb-3" />
      {sessions && (
        <ul className="flex flex-col gap-2.5">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3.5">
              <div>
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">{describeDevice(s.userAgent)}{s.current && <Badge tone="success">este aparelho</Badge>}</p>
                <p className="mt-1 text-xs text-muted">Entrou em {fmt(s.createdAt)} · último uso {fmt(s.lastSeenAt)}{s.ip ? ` · IP ${s.ip}` : ''}</p>
              </div>
              <Button small variant="danger" loading={busy === s.id} disabled={busy !== null} onClick={() => end(s)}>{s.current ? 'Sair deste aparelho' : 'Encerrar'}</Button>
            </li>
          ))}
        </ul>
      )}
      {!!sessions?.some((s) => !s.current) && <Button small className="mt-3" loading={busy === 'others'} disabled={busy !== null} onClick={endOthers}>Encerrar outras sessões</Button>}
    </Section>
  )
}
