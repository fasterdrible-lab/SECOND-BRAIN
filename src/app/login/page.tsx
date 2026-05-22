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
    <div className="min-h-screen bg-gray-950 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-14 h-14 bg-violet-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg">
            <span className="text-white text-xl font-bold">SB</span>
          </div>
          <h1 className="text-2xl font-bold text-white">Second Brain</h1>
          <p className="text-gray-500 text-sm mt-1">Acesse sua conta</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 rounded-xl border border-gray-800 bg-gray-900 p-1">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null); setSuccess(null) }}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${mode === 'login' ? 'bg-violet-600 text-white' : 'text-gray-400 hover:text-gray-200'}`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => { setMode('recover'); setError(null); setSuccess(null); setPassword('') }}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${mode === 'recover' ? 'bg-violet-600 text-white' : 'text-gray-400 hover:text-gray-200'}`}
            >
              Recuperar
            </button>
          </div>

          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seu@email.com"
            autoFocus
            required
            className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-gray-100 placeholder-gray-600 focus:outline-none focus:border-violet-500 transition-colors"
          />

          {mode === 'login' && (
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Senha"
                required
                className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 pr-24 text-gray-100 placeholder-gray-600 focus:outline-none focus:border-violet-500 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg border border-gray-700 px-3 py-1.5 text-xs font-semibold text-gray-300 hover:border-violet-500 hover:text-white"
              >
                {showPassword ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          )}

          {error && (
            <p className="text-red-400 text-sm text-center">{error}</p>
          )}
          {success && (
            <p className="text-green-400 text-sm text-center">{success}</p>
          )}

          <button
            type="submit"
            disabled={loading || !email || (mode === 'login' && !password)}
            className="w-full py-3 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all"
          >
            {loading ? 'Aguarde...' : mode === 'login' ? 'Entrar' : 'Solicitar recuperacao'}
          </button>

          <p className="text-center text-sm text-gray-400">
            Não tem uma conta?{' '}
            <Link href="/register" className="text-violet-400 hover:text-violet-300 font-medium">
              Cadastrar
            </Link>
          </p>
        </form>
      </div>
    </div>
  )
}
