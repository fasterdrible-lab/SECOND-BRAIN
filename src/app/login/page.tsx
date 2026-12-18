'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import { safeNextPath } from '@/lib/nextPath'
import { AuthFrame } from '../components/AuthFrame'
import { Icon } from '../components/icons'
import { Alert, Button, Checkbox, PasswordField, TextField } from '../components/ui'

export default function LoginPage() {
  // useSearchParams exige Suspense em página estática.
  return <Suspense><LoginScreen /></Suspense>
}

function LoginScreen() {
  const params = useSearchParams()
  return params.get('tab') === 'recover' ? <Recover /> : <Login next={safeNextPath(params.get('next'))} />
}

function Login({ next }: { next: string }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [missing, setMissing] = useState<{ email?: string; password?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [registerOpen, setRegisterOpen] = useState<boolean | null>(null)

  useEffect(() => {
    fetch('/api/auth/register', { cache: 'no-store' })
      .then((r) => r.ok ? r.json() as Promise<{ open?: boolean }> : null)
      .then((d) => setRegisterOpen(d ? d.open !== false : null))
      .catch(() => setRegisterOpen(null))
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const m = { email: email.trim() ? undefined : 'Informe seu e-mail.', password: password ? undefined : 'Informe sua senha.' }
    setMissing(m); setError(null)
    if (m.email || m.password) return
    setLoading(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, remember }),
      })
      const d = await res.json() as { error?: string }
      if (res.ok) { window.location.href = next; return } // recarrega tudo: nada da sessão anterior fica na memória
      setError(d.error ?? 'Erro ao autenticar')
    } catch { setError('Sem conexão com o servidor. Tente de novo.') }
    setLoading(false)
  }

  return (
    <AuthFrame title="Acesse seu Second Brain">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextField label="E-mail" hideLabel icon="mail" type="email" name="email" autoComplete="username" autoFocus placeholder="E-mail" value={email} error={missing.email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField label="Senha" hideLabel icon="lock" name="password" autoComplete="current-password" placeholder="Senha" value={password} error={missing.password} onChange={(e) => setPassword(e.target.value)} />
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <Checkbox label="Manter conectado" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <Link href="/login?tab=recover" className="sb-link text-sm">Esqueci minha senha</Link>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" variant="primary" loading={loading} className="w-full">{loading ? 'Entrando…' : <>Entrar <Icon name="arrow" size={18} /></>}</Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {registerOpen === false
          ? 'O cadastro de novas contas está fechado.'
          : <>Não tem uma conta? <Link href="/register" className="sb-link">Criar conta</Link></>}
      </p>
    </AuthFrame>
  )
}

// Recuperar senha (mockup 3): com o Resend configurado, manda o link por e-mail; sem ele, orienta a falar
// com o administrador em vez de mostrar um formulário que não levaria a nada.
function Recover() {
  const [available, setAvailable] = useState<boolean | null>(null)
  const [email, setEmail] = useState('')
  const [missing, setMissing] = useState<string | undefined>()
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    fetch('/api/auth/recover', { cache: 'no-store' }).then((r) => r.json() as Promise<{ available?: boolean }>).then((d) => setAvailable(d.available === true)).catch(() => setAvailable(false))
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg(null)
    if (!email.trim()) { setMissing('Informe seu e-mail.'); return }
    setMissing(undefined); setLoading(true)
    try {
      const res = await fetch('/api/auth/recover', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }) })
      const d = await res.json().catch(() => ({})) as { message?: string; error?: string }
      setMsg(res.ok ? { tone: 'success', text: d.message ?? 'Pedido enviado.' } : { tone: 'error', text: d.error ?? `O servidor respondeu com erro (${res.status}).` })
    } catch { setMsg({ tone: 'error', text: 'Sem conexão com o servidor. Tente de novo.' }) }
    setLoading(false)
  }

  if (available === false) return (
    <AuthFrame title="Recuperar acesso" subtitle="Por segurança, a senha é redefinida pelo administrador.">
      <ol className="flex flex-col gap-3 text-sm leading-relaxed text-soft">
        {['Fale com o administrador do seu Second Brain e informe o e-mail da sua conta.', 'Ele define uma nova senha e passa para você.', 'Entre com ela e troque por uma senha só sua em Configurações.'].map((t, i) => (
          <li key={t} className="sb-card flex items-start gap-3 p-4">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold text-xs font-bold text-bg">{i + 1}</span>{t}
          </li>
        ))}
      </ol>
      <p className="mt-6 text-center"><Link href="/login" className="sb-link text-sm">Voltar para o login</Link></p>
    </AuthFrame>
  )
  return (
    <AuthFrame title="Recuperar senha" subtitle="Informe seu e-mail e enviaremos um link para redefinir sua senha.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextField label="E-mail" hideLabel icon="mail" type="email" name="email" autoComplete="username" autoFocus placeholder="E-mail" value={email} error={missing} onChange={(e) => setEmail(e.target.value)} />
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Button type="submit" variant="primary" loading={loading} disabled={available === null} className="w-full">Enviar link de recuperação <Icon name="arrow" size={18} /></Button>
      </form>
      <p className="mt-6 text-center"><Link href="/login" className="sb-link text-sm">Voltar para o login</Link></p>
    </AuthFrame>
  )
}
