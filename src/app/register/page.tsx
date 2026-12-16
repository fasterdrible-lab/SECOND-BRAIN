'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AuthFrame } from '../components/AuthFrame'
import { Icon } from '../components/icons'
import { Alert, Button, PasswordField, TextField } from '../components/ui'

type Errors = { name?: string; email?: string; password?: string; confirm?: string }

export default function RegisterPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [closed, setClosed] = useState(false)

  useEffect(() => {
    fetch('/api/auth/register', { cache: 'no-store' })
      .then((r) => r.ok ? r.json() as Promise<{ open?: boolean }> : null)
      .then((d) => { if (d && d.open === false) setClosed(true) })
      .catch(() => { /* sem resposta: o servidor decide no envio */ })
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(''); setSuccess('')
    const found: Errors = {
      name: name.trim() ? undefined : 'Informe seu nome.',
      email: email.trim() ? undefined : 'Informe seu e-mail.',
      password: password.length >= 8 ? undefined : 'Use ao menos 8 caracteres.',
      confirm: password === confirm ? undefined : 'As senhas não coincidem.',
    }
    setErrors(found)
    if (Object.values(found).some(Boolean)) return
    setLoading(true)
    try {
      const res = await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, password }) })
      const d = await res.json() as { error?: string; message?: string; pending?: boolean }
      if (!res.ok) setError(d.error ?? 'Erro ao criar conta')
      else if (d.pending) { setSuccess(d.message ?? 'Cadastro enviado. Aguarde a liberação do administrador.'); setName(''); setPassword(''); setConfirm('') }
      else { window.location.href = '/'; return }
    } catch { setError('Sem conexão com o servidor. Tente de novo.') }
    setLoading(false)
  }

  return (
    <AuthFrame title="Crie sua conta no Second Brain">
      {closed
        ? <Alert tone="warning">O cadastro de novos usuários está fechado. Fale com o administrador.</Alert>
        : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <TextField label="Nome" hideLabel icon="user" name="name" autoComplete="name" autoFocus placeholder="Nome" value={name} error={errors.name} onChange={(e) => setName(e.target.value)} />
            <TextField label="E-mail" hideLabel icon="mail" type="email" name="email" autoComplete="username" placeholder="E-mail" value={email} error={errors.email} onChange={(e) => setEmail(e.target.value)} />
            <PasswordField label="Senha" hideLabel icon="lock" name="password" autoComplete="new-password" placeholder="Senha (mínimo 8 caracteres)" value={password} error={errors.password} onChange={(e) => setPassword(e.target.value)} />
            <PasswordField label="Confirmar senha" hideLabel icon="lock" name="confirm" autoComplete="new-password" placeholder="Confirmar senha" value={confirm} error={errors.confirm} onChange={(e) => setConfirm(e.target.value)} />
            {error && <Alert tone="error">{error}</Alert>}
            {success && <Alert tone="success">{success}</Alert>}
            <Button type="submit" variant="primary" loading={loading} className="w-full">{loading ? 'Criando conta…' : <>Criar conta <Icon name="arrow" size={18} /></>}</Button>
          </form>
        )}
      <p className="mt-6 text-center text-sm text-muted">Já tem uma conta? <Link href="/login" className="sb-link">Entrar</Link></p>
    </AuthFrame>
  )
}
