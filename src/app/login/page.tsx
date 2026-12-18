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
  return params.get('tab') === 'recover' ? <Recover /> : <Login next={safeNextPath(params.get('next'))} google={params.get('google')} />
}

// Motivos com que a volta do Google cai aqui (src/app/api/auth/google/callback).
const GOOGLE_MSG: Record<string, string> = {
  'sem-conta': 'Não há conta no Second Brain com o e-mail dessa conta Google. Entre com e-mail e senha ou crie uma conta.',
  pendente: 'Cadastro aguardando liberação do administrador.',
  desativada: 'Usuário desativado. Fale com o administrador.',
  'sem-verificacao': 'Essa conta Google não tem e-mail verificado.',
  cancelado: 'Login com o Google cancelado.',
  expirou: 'O login com o Google expirou. Tente de novo.',
  indisponivel: 'O login com o Google ainda não está disponível.',
  muitas: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
  erro: 'Não foi possível entrar com o Google agora. Tente de novo.',
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

function Login({ next, google }: { next: string; google: string | null }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [missing, setMissing] = useState<{ email?: string; password?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [registerOpen, setRegisterOpen] = useState<boolean | null>(null)
  const [googleOn, setGoogleOn] = useState(false)

  useEffect(() => {
    fetch('/api/auth/register', { cache: 'no-store' })
      .then((r) => r.ok ? r.json() as Promise<{ open?: boolean }> : null)
      .then((d) => setRegisterOpen(d ? d.open !== false : null))
      .catch(() => setRegisterOpen(null))
    // O botão do Google só aparece se o admin configurou (nunca um botão sem função).
    fetch('/api/auth/google?status=1', { cache: 'no-store' })
      .then((r) => r.ok ? r.json() as Promise<{ available?: boolean }> : null)
      .then((d) => setGoogleOn(d?.available === true))
      .catch(() => setGoogleOn(false))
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
        {!error && google && GOOGLE_MSG[google] && <Alert tone={google === 'cancelado' ? 'info' : 'error'}>{GOOGLE_MSG[google]}</Alert>}
        <Button type="submit" variant="primary" loading={loading} className="w-full">{loading ? 'Entrando…' : <>Entrar <Icon name="arrow" size={18} /></>}</Button>
      </form>
      {googleOn && <>
        <div className="my-5 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />ou<span className="h-px flex-1 bg-line" /></div>
        <a href={`/api/auth/google?next=${encodeURIComponent(next)}`} className="sb-btn sb-btn-secondary w-full"><GoogleMark />Continuar com Google</a>
      </>}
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
