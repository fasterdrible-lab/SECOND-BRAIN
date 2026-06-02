'use client'

import { useState } from 'react'
import Link from 'next/link'

export default function RegisterPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSuccess('')
    if (!name.trim()) { setError('Nome obrigatório'); return }
    if (!email.trim()) { setError('E-mail obrigatório'); return }
    if (password.length < 8) { setError('Senha deve ter ao menos 8 caracteres'); return }
    if (password !== confirm) { setError('As senhas não coincidem'); return }
    setLoading(true)
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      })
      const data = await res.json() as { error?: string; message?: string; pending?: boolean }
      if (!res.ok) {
        setError(data.error ?? 'Erro ao criar conta')
      } else if (data.pending) {
        setSuccess(data.message ?? 'Cadastro enviado. Aguarde liberação do administrador.')
        setName(''); setPassword(''); setConfirm('')
      } else {
        window.location.href = '/'
      }
    } catch {
      setError('Erro de rede. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center px-4 py-10"
      style={{ background: 'linear-gradient(135deg, #080612 0%, #0D0A24 60%, #080612 100%)' }}
    >
      <div className="w-full max-w-sm fade-up">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center mx-auto mb-5">
            <svg width="52" height="52" viewBox="0 0 52 52" fill="none">
              <polygon points="26,3 47,15 47,37 26,49 5,37 5,15"
                stroke="#D9A441" strokeWidth="1.5" fill="rgba(217,164,65,0.08)" />
              <polygon points="26,10 40,18 40,34 26,42 12,34 12,18"
                stroke="rgba(217,164,65,0.30)" strokeWidth="1" fill="rgba(217,164,65,0.04)" />
              <text x="26" y="31" textAnchor="middle" fill="#D9A441"
                fontSize="13" fontWeight="700" fontFamily="inherit" letterSpacing="0.5">SB</text>
            </svg>
          </div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: '#F8F8FC' }}>
            Criar conta
          </h1>
          <p className="text-sm mt-1" style={{ color: 'rgba(248,248,252,0.45)' }}>
            Second Brain · HEXAGON TECNOLOGIA
          </p>
        </div>

        <div className="sb-card p-7 space-y-4">
          {error && <p className="sb-error">{error}</p>}
          {success && <p className="sb-success">{success}</p>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(248,248,252,0.55)' }}>
                Nome completo
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Seu nome"
                required
                autoFocus
                className="sb-input"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(248,248,252,0.55)' }}>
                E-mail
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                required
                className="sb-input"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(248,248,252,0.55)' }}>
                Senha
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  required
                  minLength={8}
                  className="sb-input"
                  style={{ paddingRight: '88px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all hover:bg-[rgba(255,255,255,0.06)]"
                  style={{ color: 'rgba(248,248,252,0.50)', border: '1px solid rgba(255,255,255,0.10)' }}
                >
                  {showPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(248,248,252,0.55)' }}>
                Confirmar senha
              </label>
              <div className="relative">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repita a senha"
                  required
                  className="sb-input"
                  style={{ paddingRight: '88px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all hover:bg-[rgba(255,255,255,0.06)]"
                  style={{ color: 'rgba(248,248,252,0.50)', border: '1px solid rgba(255,255,255,0.10)' }}
                >
                  {showConfirm ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-gold w-full mt-2"
            >
              {loading ? 'Criando conta…' : 'Criar conta'}
            </button>
          </form>

          <p className="text-center text-sm pt-1" style={{ color: 'rgba(248,248,252,0.45)' }}>
            Já tem uma conta?{' '}
            <Link href="/login" className="font-semibold hover:underline" style={{ color: '#D9A441' }}>
              Entrar
            </Link>
          </p>
        </div>

        <p className="text-center text-xs mt-6" style={{ color: 'rgba(248,248,252,0.22)' }}>
          © 2026 HEXAGON TECNOLOGIA
        </p>
      </div>
    </div>
  )
}
