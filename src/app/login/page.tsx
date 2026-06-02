'use client'

import { useState } from 'react'
import Link from 'next/link'

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'recover'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await fetch(mode === 'login' ? '/api/auth/login' : '/api/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'login' ? { email, password } : { email }),
      })
      const data = await res.json() as { ok?: boolean; error?: string; message?: string }
      if (res.ok && mode === 'login') {
        window.location.href = '/'
      } else if (res.ok) {
        setSuccess(data.message ?? 'Solicitacao recebida.')
        setMode('login')
        setPassword('')
      } else {
        setError(data.error ?? 'Erro ao autenticar')
      }
    } catch {
      setError('Erro de rede')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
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
            Second Brain
          </h1>
          <p className="text-sm mt-1" style={{ color: 'rgba(248,248,252,0.45)' }}>
            sua mente artificial pessoal
          </p>
        </div>

        {/* Card */}
        <div className="sb-card p-7 space-y-5">
          {/* Mode toggle */}
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded-xl"
            style={{ background: 'rgba(8,6,18,0.60)', border: '1px solid rgba(255,255,255,0.07)' }}
          >
            {(['login', 'recover'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => { setMode(m); setError(null); setSuccess(null); setPassword('') }}
                className="rounded-lg py-2 text-sm font-semibold transition-all"
                style={mode === m
                  ? { background: 'linear-gradient(135deg, #D9A441 0%, #F2C879 100%)', color: '#080612' }
                  : { color: 'rgba(248,248,252,0.50)' }
                }
              >
                {m === 'login' ? 'Entrar' : 'Recuperar'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
              autoFocus
              required
              className="sb-input"
            />

            {mode === 'login' && (
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Senha"
                  required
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
            )}

            {error && <p className="sb-error">{error}</p>}
            {success && <p className="sb-success">{success}</p>}

            <button
              type="submit"
              disabled={loading || !email || (mode === 'login' && !password)}
              className="btn-gold w-full"
            >
              {loading ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Solicitar recuperação'}
            </button>
          </form>

          <p className="text-center text-sm" style={{ color: 'rgba(248,248,252,0.45)' }}>
            Não tem uma conta?{' '}
            <Link href="/register" className="font-semibold hover:underline" style={{ color: '#D9A441' }}>
              Cadastrar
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
