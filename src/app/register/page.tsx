'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24M1 1l22 22" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ) : (
    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="12" cy="12" r="3" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

const eyeBtnStyle: React.CSSProperties = {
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
}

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
  const [closed, setClosed] = useState(false)

  useEffect(() => {
    fetch('/api/auth/register', { cache: 'no-store' })
      .then(r => r.ok ? r.json() as Promise<{ open?: boolean }> : null)
      .then(d => { if (d && d.open === false) setClosed(true) })
      .catch(() => { /* sem resposta: o servidor decide no envio */ })
  }, [])
  const router = useRouter()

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

  const canSubmit = name.trim() && email.trim() && password && confirm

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
        {/* Tab bar — "Cadastrar" active */}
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
            const active = t.id === 'register'
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.id === 'login') router.push('/login')
                  if (t.id === 'recover') router.push('/login?tab=recover')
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
                  cursor: t.id === 'register' ? 'default' : 'pointer',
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
            Criar conta
          </h2>
          <p style={{
            fontSize: 13,
            color: 'rgba(248,248,252,0.48)',
            marginBottom: 28,
            lineHeight: 1.55,
          }}>
            Preencha os campos abaixo para criar seu acesso.
          </p>

          {error && <p className="sb-error" style={{ marginBottom: 20 }}>{error}</p>}
          {success && <p className="sb-success" style={{ marginBottom: 20 }}>{success}</p>}
          {closed && <p className="sb-error" role="status" style={{ marginBottom: 20 }}>O cadastro de novos usuários está fechado. Fale com o administrador.</p>}

          {!closed && <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

            {/* Nome */}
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
                NOME COMPLETO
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

            {/* E-mail */}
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
                required
                className="sb-input"
              />
            </div>

            {/* Senha */}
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
                  placeholder="Mínimo 8 caracteres"
                  required
                  minLength={8}
                  className="sb-input"
                  style={{ paddingRight: 46 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  style={eyeBtnStyle}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(217,164,65,0.80)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(248,248,252,0.35)')}
                >
                  <EyeIcon open={showPassword} />
                </button>
              </div>
            </div>

            {/* Confirmar senha */}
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
                CONFIRMAR SENHA
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repita a senha"
                  required
                  className="sb-input"
                  style={{ paddingRight: 46 }}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  style={eyeBtnStyle}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(217,164,65,0.80)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(248,248,252,0.35)')}
                >
                  <EyeIcon open={showConfirm} />
                </button>
              </div>
            </div>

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
              {loading ? 'Criando conta…' : 'Criar conta'}
            </button>

            <p style={{ textAlign: 'center', fontSize: 13, color: 'rgba(248,248,252,0.40)', marginTop: 2 }}>
              Já tem uma conta?{' '}
              <button
                type="button"
                onClick={() => router.push('/login')}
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
                Entrar
              </button>
            </p>
          </form>}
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
