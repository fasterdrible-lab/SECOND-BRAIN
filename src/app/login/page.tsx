'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

type Tab = 'login' | 'recover'

export default function LoginPage() {
  const [tab, setTab] = useState<Tab>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const router = useRouter()

  const switchTab = (t: Tab) => {
    setTab(t)
    setError(null)
    setSuccess(null)
    setPassword('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await fetch(tab === 'login' ? '/api/auth/login' : '/api/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tab === 'login' ? { email, password } : { email }),
      })
      const data = await res.json() as { ok?: boolean; error?: string; message?: string }
      if (res.ok && tab === 'login') {
        window.location.href = '/'
      } else if (res.ok) {
        setSuccess(data.message ?? 'Solicitação recebida.')
        switchTab('login')
      } else {
        setError(data.error ?? 'Erro ao autenticar')
      }
    } catch {
      setError('Erro de rede')
    } finally {
      setLoading(false)
    }
  }

  const canSubmit = email.trim() && (tab === 'recover' || password)

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '32px 16px',
      background: '#050408',
      backgroundImage: 'radial-gradient(ellipse 80% 40% at 50% 0%, rgba(217,164,65,0.06) 0%, transparent 65%)',
    }}>

      {/* Logo + separator */}
      <div style={{ textAlign: 'center', marginBottom: 28 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.png"
          alt="Second Brain"
          style={{
            width: 80,
            height: 80,
            objectFit: 'contain',
            display: 'block',
            margin: '0 auto',
            borderRadius: '50%', // emblema circular do logotipo oficial (2.1)
            boxShadow: '0 0 24px rgba(217,164,65,0.35), 0 0 6px rgba(217,164,65,0.20)',
          }}
        />
        <div style={{
          marginTop: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
        }}>
          <div style={{ height: 1, width: 36, background: 'rgba(255,255,255,0.12)' }} />
          <span style={{
            fontSize: 10,
            fontWeight: 600,
            letterSpacing: '0.20em',
            color: 'rgba(248,248,252,0.28)',
            textTransform: 'uppercase',
          }}>BY NEX-ALS</span>
          <div style={{ height: 1, width: 36, background: 'rgba(255,255,255,0.12)' }} />
        </div>
      </div>

      {/* Card */}
      <div
        className="fade-up"
        style={{
          width: '100%',
          maxWidth: 420,
          background: 'rgba(10,8,20,0.96)',
          border: '1px solid rgba(217,164,65,0.14)',
          borderRadius: 20,
          overflow: 'hidden',
          boxShadow: '0 8px 48px rgba(0,0,0,0.65), inset 0 1px 0 rgba(217,164,65,0.06)',
        }}
      >
        {/* Tab bar */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr 1fr',
          borderBottom: '1px solid rgba(217,164,65,0.10)',
        }}>
          {([
            { id: 'login', label: 'Entrar' },
            { id: 'register', label: 'Cadastrar' },
            { id: 'recover', label: 'Recuperar' },
          ] as const).map((t) => {
            const active = t.id === tab
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.id === 'register') { router.push('/register'); return }
                  switchTab(t.id as Tab)
                }}
                style={{
                  padding: '14px 0',
                  fontSize: 13,
                  fontWeight: 600,
                  letterSpacing: '0.03em',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: active ? '2px solid #D9A441' : '2px solid transparent',
                  color: active ? '#F2C879' : 'rgba(248,248,252,0.38)',
                  cursor: 'pointer',
                  transition: 'color 0.18s, border-color 0.18s',
                }}
              >
                {t.label}
              </button>
            )
          })}
        </div>

        {/* Form area */}
        <div style={{ padding: '32px 32px 30px' }}>
          <h2 style={{
            fontSize: 22,
            fontWeight: 700,
            color: '#F8F8FC',
            marginBottom: 6,
            letterSpacing: '-0.01em',
          }}>
            {tab === 'login' ? 'Bem-vindo de volta' : 'Recuperar acesso'}
          </h2>
          <p style={{
            fontSize: 13,
            color: 'rgba(248,248,252,0.48)',
            marginBottom: 28,
            lineHeight: 1.55,
          }}>
            {tab === 'login'
              ? 'Entre com seu e-mail e senha para acessar o sistema.'
              : 'Informe seu e-mail para receber as instruções de recuperação.'}
          </p>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

            {/* Email field */}
            <div>
              <label style={{
                display: 'block',
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.12em',
                color: 'rgba(248,248,252,0.45)',
                marginBottom: 7,
                textTransform: 'uppercase',
              }}>
                E-MAIL
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                autoFocus
                required
                className="sb-input"
              />
            </div>

            {/* Password field */}
            {tab === 'login' && (
              <div>
                <label style={{
                  display: 'block',
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  color: 'rgba(248,248,252,0.45)',
                  marginBottom: 7,
                  textTransform: 'uppercase',
                }}>
                  SENHA
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className="sb-input"
                    style={{ paddingRight: 46 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    style={{
                      position: 'absolute',
                      right: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'rgba(248,248,252,0.35)',
                      padding: 4,
                      display: 'flex',
                      alignItems: 'center',
                      transition: 'color 0.18s',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(217,164,65,0.80)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(248,248,252,0.35)')}
                  >
                    {showPassword ? (
                      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                        <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24M1 1l22 22" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    ) : (
                      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" strokeLinecap="round" strokeLinejoin="round"/>
                        <circle cx="12" cy="12" r="3" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Feedback */}
            {error && <p className="sb-error">{error}</p>}
            {success && <p className="sb-success">{success}</p>}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading || !canSubmit}
              className="btn-gold"
              style={{
                width: '100%',
                padding: '14px',
                fontSize: 15,
                borderRadius: 12,
                letterSpacing: '0.05em',
                marginTop: 4,
                boxShadow: canSubmit && !loading ? '0 4px 20px rgba(217,164,65,0.28)' : 'none',
              }}
            >
              {loading ? 'Aguarde…' : tab === 'login' ? 'Entrar' : 'Solicitar recuperação'}
            </button>

            {/* Forgot password link */}
            {tab === 'login' && (
              <p style={{ textAlign: 'center', fontSize: 13, color: 'rgba(248,248,252,0.40)', marginTop: 2 }}>
                Esqueceu a senha?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('recover')}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#D9A441',
                    fontWeight: 600,
                    fontSize: 13,
                    padding: 0,
                    fontFamily: 'inherit',
                  }}
                >
                  Recuperar acesso
                </button>
              </p>
            )}

            {tab === 'recover' && (
              <p style={{ textAlign: 'center', fontSize: 13, color: 'rgba(248,248,252,0.40)', marginTop: 2 }}>
                Lembrou a senha?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#D9A441',
                    fontWeight: 600,
                    fontSize: 13,
                    padding: 0,
                    fontFamily: 'inherit',
                  }}
                >
                  Voltar ao login
                </button>
              </p>
            )}
          </form>
        </div>
      </div>

      {/* Footer */}
      <p style={{
        marginTop: 28,
        fontSize: 11,
        color: 'rgba(248,248,252,0.18)',
        letterSpacing: '0.06em',
        textAlign: 'center',
      }}>
        © 2026 NEX-ALS · SECOND BRAIN. Todos os direitos reservados.
      </p>
    </div>
  )
}
