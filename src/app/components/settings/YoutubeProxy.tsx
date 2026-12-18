'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, errorText } from '../api'
import { Badge, Button, ErrorState, Message, PasswordField, SkeletonList, TextField, useFeedback, type Msg } from '../ui'
import { Section } from './Section'

// Admin: login do proxy Webshare, usado para buscar a legenda dos vídeos do YouTube.
type Settings = { encryptionReady: boolean; source: 'admin' | 'env' | null; userHint: string | null; unreadable: boolean }
const URL_ADMIN = '/api/admin/youtube-proxy'
const BADGE = { admin: 'Salvo pelo admin', env: 'Vindo do servidor (.env)' } as const

export function YoutubeProxyPanel() {
  const { confirm } = useFeedback()
  const [s, setS] = useState<Settings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState<'save' | 'test' | null>(null)
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const load = useCallback(() => { setError(null); api<Settings>(URL_ADMIN).then(setS).catch((e) => setError(errorText(e))) }, [])
  useEffect(() => { load() }, [load])

  const save = async (json: unknown, ok: string) => {
    setBusy('save'); setMsg(null)
    try { setS(await api<Settings>(URL_ADMIN, { method: 'PUT', json })); setUser(''); setPass(''); setMsg({ type: 'success', text: ok }) }
    catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setBusy(null)
  }
  const test = async () => {
    setBusy('test'); setMsg(null)
    try {
      await api(URL_ADMIN, { method: 'POST', json: typed ? { user: user.trim(), pass: pass.trim() } : {} })
      setMsg({ type: 'success', text: 'Funcionou: o YouTube respondeu pelo proxy.' })
    } catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setBusy(null)
  }
  const remove = async () => {
    if (await confirm({ title: 'Remover o login do Webshare?', text: 'A importação do YouTube passa a usar o login do servidor (.env), se houver. Sem nenhum, o YouTube costuma bloquear.', confirmLabel: 'Remover', danger: true })) {
      await save({ user: null, pass: null }, 'Login removido.')
    }
  }

  if (!s) return error ? <ErrorState text={error} onRetry={load} /> : <SkeletonList rows={1} label="Carregando proxy" />
  const typed = !!(user.trim() && pass.trim())
  const half = !typed && !!(user.trim() || pass.trim())
  return (
    <Section label="Proxy do YouTube (Webshare)" title="Proxy do YouTube (Webshare)" text="Usuário e senha do proxy Webshare. Sem ele, o YouTube bloqueia o servidor e a importação de vídeos falha.">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={s.source ? 'gold' : 'danger'}>{s.source ? BADGE[s.source] : 'Sem login'}</Badge>
          {s.userHint && <span className="font-mono text-xs text-muted">usuário {s.userHint}</span>}
        </div>
        {s.unreadable && <p className="text-[13px] text-danger-text">Há um login salvo que o servidor não consegue decifrar. Salve de novo.</p>}
        <TextField label={s.source ? 'Novo usuário (substitui o atual)' : 'Usuário do Webshare'} autoComplete="off" spellCheck={false} value={user} onChange={(e) => setUser(e.target.value)} />
        <PasswordField label="Senha do Webshare" autoComplete="new-password" spellCheck={false} value={pass} onChange={(e) => setPass(e.target.value)} />
        <p className="text-[13px] leading-relaxed text-muted">No painel do Webshare: Proxy → Proxy settings. Use o usuário sem o final &quot;-rotate&quot; (se colar com ele, o sistema ajusta).</p>
        {half && <p role="alert" className="text-[13px] text-danger-text">Preencha o usuário e a senha.</p>}
        <div className="flex flex-wrap gap-2">
          <Button small icon="check" loading={busy === 'test'} disabled={busy !== null || half || (!typed && !s.source)} onClick={test}>{typed ? 'Testar login digitado' : 'Testar proxy'}</Button>
          <Button small variant="primary" loading={busy === 'save'} disabled={busy !== null || !typed || !s.encryptionReady}
            onClick={() => save({ user: user.trim(), pass: pass.trim() }, 'Login do Webshare salvo.')}>Salvar login</Button>
          {s.source === 'admin' && <Button small variant="danger" disabled={busy !== null} onClick={remove}>Remover login</Button>}
        </div>
        <Message msg={msg} />
      </div>
    </Section>
  )
}
