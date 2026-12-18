'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import { AuthFrame } from '../components/AuthFrame'
import { Icon } from '../components/icons'
import { Alert, Button, PasswordField } from '../components/ui'

// Destino do link do e-mail de recuperação: cria a senha nova. O token vem na URL e vale uma vez, por 30 min.
export default function ResetPage() {
  return <Suspense><Reset /></Suspense>
}

function Reset() {
  const token = useSearchParams().get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const m = { password: password.length < 8 ? 'A senha precisa ter pelo menos 8 caracteres.' : undefined, confirm: confirm !== password ? 'As senhas não são iguais.' : undefined }
    setErrors(m); setError(null)
    if (m.password || m.confirm) return
    setLoading(true)
    try {
      const res = await fetch('/api/auth/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password }) })
      const d = await res.json().catch(() => ({})) as { error?: string }
      if (res.ok) setDone(true)
      else setError(d.error ?? `O servidor respondeu com erro (${res.status}).`)
    } catch { setError('Sem conexão com o servidor. Tente de novo.') }
    setLoading(false)
  }

  if (!token) return (
    <AuthFrame title="Link incompleto" subtitle="Abra o link exatamente como veio no e-mail, ou peça um novo.">
      <Link href="/login?tab=recover" className="sb-btn sb-btn-primary w-full">Pedir novo link</Link>
    </AuthFrame>
  )
  if (done) return (
    <AuthFrame title="Senha alterada" subtitle="Por segurança, todas as sessões abertas da sua conta foram encerradas.">
      <Link href="/login" className="sb-btn sb-btn-primary w-full">Entrar com a nova senha <Icon name="arrow" size={18} /></Link>
    </AuthFrame>
  )
  return (
    <AuthFrame title="Criar nova senha" subtitle="Escolha uma senha com pelo menos 8 caracteres.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <PasswordField label="Nova senha" hideLabel icon="lock" name="password" autoComplete="new-password" autoFocus placeholder="Nova senha" value={password} error={errors.password} onChange={(e) => setPassword(e.target.value)} />
        <PasswordField label="Confirmar nova senha" hideLabel icon="lock" name="confirm" autoComplete="new-password" placeholder="Confirmar nova senha" value={confirm} error={errors.confirm} onChange={(e) => setConfirm(e.target.value)} />
        {error && <Alert tone="error">{error}{/vencido/.test(error) && <> <Link href="/login?tab=recover" className="sb-link">Pedir novo link</Link></>}</Alert>}
        <Button type="submit" variant="primary" loading={loading} className="w-full">Salvar nova senha</Button>
      </form>
      <p className="mt-6 text-center"><Link href="/login" className="sb-link text-sm">Voltar para o login</Link></p>
    </AuthFrame>
  )
}
