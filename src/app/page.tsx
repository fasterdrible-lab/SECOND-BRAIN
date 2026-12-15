'use client'

import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import dynamic from 'next/dynamic'
import { useChat } from '@ai-sdk/react'

const TopicGraph = dynamic(() => import('./components/TopicGraph'), { ssr: false })
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

type Tab = 'aprender' | 'perguntar' | 'historico' | 'fragmentos' | 'grafo' | 'config'
type IngestStatus = { type: 'success' | 'error'; message: string } | null
type AiProviderId = 'deepseek' | 'openai'
type AiProviderOption = { id: AiProviderId; label: string; model: string; configured: boolean }

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognitionInstance
    webkitSpeechRecognition: new () => SpeechRecognitionInstance
  }
}
interface SpeechRecognitionInstance extends EventTarget {
  lang: string; continuous: boolean; interimResults: boolean
  start(): void; stop(): void
  onstart: (() => void) | null; onend: (() => void) | null
  onresult: ((e: SpeechRecognitionEvent) => void) | null; onerror: (() => void) | null
}
interface SpeechRecognitionEvent {
  results: { [index: number]: { [index: number]: { transcript: string } } }
}

// ── Shared style tokens ──────────────────────────────────────────────
const T = {
  bg:      '#080612',
  bg2:     '#0D0A24',
  bg3:     '#151038',
  gold:    '#D9A441',
  goldL:   '#F2C879',
  purple:  '#B78DFF',
  text:    '#F8F8FC',
  text2:   'rgba(248,248,252,0.72)',
  text3:   'rgba(248,248,252,0.50)',
  text4:   'rgba(248,248,252,0.35)',
  border:  'rgba(255,255,255,0.08)',
  border2: 'rgba(255,255,255,0.12)',
  success: '#3ECF8E',
  danger:  '#F87171',
} as const

const card: React.CSSProperties = {
  background: 'linear-gradient(135deg, rgba(10,8,20,0.96) 0%, rgba(15,12,32,0.85) 100%)',
  backdropFilter: 'blur(20px)',
  WebkitBackdropFilter: 'blur(20px)',
  border: `1px solid rgba(217,164,65,0.12)`,
  borderRadius: 18,
  boxShadow: '0 4px 40px rgba(0,0,0,0.60), inset 0 1px 0 rgba(217,164,65,0.06)',
}

function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      style={{
        width: '100%',
        background: 'rgba(13,10,36,0.70)',
        border: `1px solid ${T.border2}`,
        borderRadius: 12,
        padding: '11px 16px',
        color: T.text,
        fontSize: 14,
        fontFamily: 'inherit',
        outline: 'none',
        transition: 'border-color 0.2s',
        ...props.style,
      }}
      onFocus={(e) => { e.currentTarget.style.borderColor = 'rgba(217,164,65,0.55)'; props.onFocus?.(e) }}
      onBlur={(e)  => { e.currentTarget.style.borderColor = T.border2;              props.onBlur?.(e)  }}
    />
  )
}

function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      style={{
        width: '100%',
        background: 'rgba(13,10,36,0.70)',
        border: `1px solid ${T.border2}`,
        borderRadius: 12,
        padding: '12px 16px',
        color: T.text,
        fontSize: 14,
        fontFamily: 'inherit',
        outline: 'none',
        resize: 'none',
        transition: 'border-color 0.2s',
        ...props.style,
      }}
      onFocus={(e) => { e.currentTarget.style.borderColor = 'rgba(217,164,65,0.55)'; props.onFocus?.(e) }}
      onBlur={(e)  => { e.currentTarget.style.borderColor = T.border2;              props.onBlur?.(e)  }}
    />
  )
}

function BtnGold({ children, style, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      style={{
        background: 'linear-gradient(135deg, #D9A441 0%, #F2C879 100%)',
        color: '#080612',
        fontWeight: 600,
        fontFamily: 'inherit',
        fontSize: 14,
        border: 'none',
        borderRadius: 10,
        padding: '11px 20px',
        cursor: props.disabled ? 'not-allowed' : 'pointer',
        opacity: props.disabled ? 0.40 : 1,
        transition: 'box-shadow 0.2s, transform 0.2s',
        letterSpacing: '0.01em',
        ...style,
      }}
      onMouseEnter={(e) => { if (!props.disabled) { e.currentTarget.style.boxShadow = '0 0 18px rgba(217,164,65,0.38)'; e.currentTarget.style.transform = 'translateY(-1px)' } }}
      onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.transform = 'translateY(0)' }}
    >
      {children}
    </button>
  )
}

function BtnOutline({ children, style, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { gold?: boolean }) {
  const { gold, ...rest } = props as React.ButtonHTMLAttributes<HTMLButtonElement> & { gold?: boolean }
  return (
    <button
      {...rest}
      style={{
        background: 'transparent',
        color: gold ? T.gold : T.text3,
        fontFamily: 'inherit',
        fontSize: 13,
        fontWeight: 500,
        border: `1px solid ${gold ? 'rgba(217,164,65,0.40)' : T.border2}`,
        borderRadius: 10,
        padding: '9px 16px',
        cursor: rest.disabled ? 'not-allowed' : 'pointer',
        opacity: rest.disabled ? 0.35 : 1,
        transition: 'background 0.2s, border-color 0.2s, color 0.2s',
        ...style,
      }}
      onMouseEnter={(e) => { if (!rest.disabled) { e.currentTarget.style.background = gold ? 'rgba(217,164,65,0.08)' : 'rgba(255,255,255,0.05)'; e.currentTarget.style.borderColor = gold ? 'rgba(217,164,65,0.70)' : T.border2 } }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderColor = gold ? 'rgba(217,164,65,0.40)' : T.border2 }}
    >
      {children}
    </button>
  )
}

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ ...card, ...style }}>{children}</div>
}

function Divider({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ flex: 1, height: 1, background: T.border }} />
      <span style={{ color: T.text4, fontSize: 11 }}>{label}</span>
      <div style={{ flex: 1, height: 1, background: T.border }} />
    </div>
  )
}

// ── Admin: chaves de API ─────────────────────────────────────────────
type AdminAiProvider = {
  id: AiProviderId; label: string; source: 'admin' | 'env' | 'none'; keyHint: string | null
  unreadable: boolean; model: string; defaultModel: string
}
type AdminAiSettings = {
  encryptionReady: boolean; defaultProvider: AiProviderId; preferredProvider: AiProviderId | null
  providers: AdminAiProvider[]
}
type Msg = { type: 'success' | 'error'; text: string } | null

const SOURCE_LABEL: Record<AdminAiProvider['source'], { text: string; color: string; bg: string }> = {
  admin: { text: 'Chave salva pelo admin', color: T.gold, bg: 'rgba(217,164,65,0.12)' },
  env:   { text: 'Chave do servidor (.env)', color: T.text2, bg: 'rgba(255,255,255,0.07)' },
  none:  { text: 'Sem chave', color: T.danger, bg: 'rgba(248,113,113,0.10)' },
}

function RegistrationSetting() {
  const [mode, setMode] = useState<'open' | 'closed' | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)

  useEffect(() => {
    fetch('/api/admin/registration', { cache: 'no-store' })
      .then(async r => { const d = await r.json() as { mode?: 'open' | 'closed'; error?: string }; if (r.ok && d.mode) setMode(d.mode); else setMsg({ type: 'error', text: d.error ?? 'Erro ao carregar' }) })
      .catch(() => setMsg({ type: 'error', text: 'Erro de rede' }))
  }, [])

  const change = async (next: 'open' | 'closed') => {
    setBusy(true); setMsg(null)
    try {
      const res = await fetch('/api/admin/registration', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: next }) })
      const d = await res.json() as { mode?: 'open' | 'closed'; error?: string }
      if (!res.ok || !d.mode) { setMsg({ type: 'error', text: d.error ?? 'Erro ao salvar' }); return }
      setMode(d.mode); setMsg({ type: 'success', text: d.mode === 'open' ? 'Cadastro aberto (novas contas aguardam aprovação).' : 'Cadastro fechado.' })
    } catch { setMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setBusy(false) }
  }

  return (
    <div>
      <label htmlFor="registration-mode" style={{ display: 'block', fontSize: 11, fontWeight: 500, color: T.text3, marginBottom: 6 }}>Cadastro público</label>
      <select id="registration-mode" value={mode ?? ''} disabled={mode === null || busy} onChange={e => change(e.target.value as 'open' | 'closed')}
        style={{ background: 'rgba(13,10,36,0.70)', border: `1px solid ${T.border2}`, borderRadius: 10, padding: '9px 12px', color: T.text, fontFamily: 'inherit', fontSize: 13 }}>
        {mode === null && <option value="">Carregando…</option>}
        <option value="open">Aberto — novas contas aguardam sua aprovação</option>
        <option value="closed">Fechado — ninguém novo consegue se cadastrar</option>
      </select>
      {msg && <p role="status" style={{ fontSize: 12, marginTop: 6, color: msg.type === 'success' ? T.success : T.danger }}>{msg.text}</p>}
    </div>
  )
}

type SessionInfo = { id: string; createdAt: string; lastSeenAt: string; userAgent: string | null; ip: string | null; current: boolean }

/** "Chrome no Windows", "Safari no iPhone"… — só para o usuário reconhecer o aparelho. */
function describeDevice(ua: string | null): string {
  if (!ua) return 'Aparelho desconhecido'
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador'
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${browser} no ${os}` : browser
}

function SessionsPanel({ version }: { version: number }) {
  const [sessions, setSessions] = useState<SessionInfo[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/sessions', { cache: 'no-store' })
      const d = await res.json() as { sessions?: SessionInfo[]; error?: string }
      if (res.ok) setSessions(d.sessions ?? [])
      else setMsg({ type: 'error', text: d.error ?? 'Erro ao carregar sessões' })
    } catch { setMsg({ type: 'error', text: 'Erro de rede' }) }
  }, [])
  useEffect(() => { load() }, [load, version])

  const end = async (s: SessionInfo) => {
    if (s.current && !window.confirm('Encerrar esta sessão? Você sairá da conta neste aparelho.')) return
    setBusy(s.id); setMsg(null)
    try {
      const res = await fetch(`/api/auth/sessions/${encodeURIComponent(s.id)}`, { method: 'DELETE' })
      const d = await res.json() as { error?: string; current?: boolean }
      if (!res.ok) { setMsg({ type: 'error', text: d.error ?? 'Não foi possível encerrar' }); return }
      if (d.current) { window.location.href = '/login'; return }
      setMsg({ type: 'success', text: 'Sessão encerrada.' }); await load()
    } catch { setMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setBusy(null) }
  }

  const endOthers = async () => {
    setBusy('others'); setMsg(null)
    try {
      const res = await fetch('/api/auth/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'revoke-others' }) })
      const d = await res.json() as { error?: string; ended?: number }
      if (!res.ok) { setMsg({ type: 'error', text: d.error ?? 'Não foi possível encerrar' }); return }
      setMsg({ type: 'success', text: `${d.ended ?? 0} sessão(ões) encerrada(s).` }); await load()
    } catch { setMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setBusy(null) }
  }

  const fmt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  const others = sessions?.filter(s => !s.current).length ?? 0

  return (
    <Card style={{ padding: 24 }}>
      <section aria-label="Sessões ativas">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 600, color: T.text }}>Sessões ativas</h3>
            <p style={{ fontSize: 12, color: T.text3, marginTop: 4 }}>Aparelhos conectados à sua conta. Encerre os que você não reconhece.</p>
          </div>
          {others > 0 && (
            <BtnOutline onClick={endOthers} disabled={busy !== null} style={{ fontSize: 12, padding: '7px 14px' }}>
              {busy === 'others' ? 'Encerrando…' : 'Encerrar outras sessões'}
            </BtnOutline>
          )}
        </div>
        {!sessions && !msg && <p style={{ fontSize: 13, color: T.text3, marginTop: 12 }}>Carregando…</p>}
        {msg && <p role="status" style={{ fontSize: 13, marginTop: 10, color: msg.type === 'success' ? T.success : T.danger }}>{msg.text}</p>}
        {sessions && (
          <ul style={{ listStyle: 'none', margin: '14px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {sessions.map(s => (
              <li key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 14px', borderRadius: 10, border: `1px solid ${T.border}`, flexWrap: 'wrap' }}>
                <div>
                  <p style={{ fontSize: 13, fontWeight: 600, color: T.text }}>
                    {describeDevice(s.userAgent)}
                    {s.current && <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: 'rgba(62,207,142,0.12)', color: T.success }}>este aparelho</span>}
                  </p>
                  <p style={{ fontSize: 11, color: T.text4, marginTop: 3 }}>Entrou em {fmt(s.createdAt)} · último uso {fmt(s.lastSeenAt)}{s.ip ? ` · IP ${s.ip}` : ''}</p>
                </div>
                <BtnOutline onClick={() => end(s)} disabled={busy !== null} style={{ fontSize: 11, padding: '4px 10px', borderColor: 'rgba(248,113,113,0.25)', color: 'rgba(248,113,113,0.70)' }}>
                  {busy === s.id ? '…' : s.current ? 'Sair deste aparelho' : 'Encerrar'}
                </BtnOutline>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Card>
  )
}

type EmbeddingStatus = { provider: string; model: string; indexable: boolean; total?: number; indexed?: number }

function EmbeddingIndexPanel() {
  const [status, setStatus] = useState<EmbeddingStatus | null>(null)
  const [running, setRunning] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/embeddings', { cache: 'no-store' })
      const d = await res.json() as EmbeddingStatus & { error?: string }
      if (!res.ok) { setMsg({ type: 'error', text: d.error ?? 'Erro ao carregar' }); return }
      setStatus(d)
    } catch { setMsg({ type: 'error', text: 'Erro de rede' }) }
  }, [])
  useEffect(() => { load() }, [load])

  const run = async () => {
    setRunning(true); setMsg(null)
    try {
      for (let guard = 0; guard < 1000; guard++) {
        const res = await fetch('/api/admin/embeddings', { method: 'POST' })
        const d = await res.json() as { error?: string; indexed?: number; total?: number; done?: number; remaining?: number }
        if (!res.ok) { setMsg({ type: 'error', text: d.error ?? 'Falha ao indexar' }); return }
        setStatus(s => s && { ...s, total: d.total, indexed: d.done })
        if (!d.remaining) { setMsg({ type: 'success', text: 'Todos os fragmentos estão indexados.' }); return }
        if (!d.indexed) { setMsg({ type: 'error', text: `${d.remaining} fragmento(s) não puderam ser indexados.` }); return }
      }
    } catch { setMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setRunning(false) }
  }

  const pending = status?.indexable ? (status.total ?? 0) - (status.indexed ?? 0) : 0
  return (
    <Card style={{ padding: 24 }}>
      <section aria-label="Índice de busca semântica">
        <h3 style={{ fontSize: 15, fontWeight: 600, color: T.text }}>Índice de busca</h3>
        {!status && !msg && <p style={{ fontSize: 13, color: T.text3, marginTop: 8 }}>Carregando…</p>}
        {status && (
          <p style={{ fontSize: 12, color: T.text3, marginTop: 6, lineHeight: 1.6 }}>
            Modelo de vetores: <code>{status.model}</code>
            {status.indexable
              ? <> · {status.indexed} de {status.total} fragmentos indexados</>
              : <> · indexação manual só com vetores locais (EMBEDDING_PROVIDER=ollama)</>}
          </p>
        )}
        {status?.indexable && pending > 0 && (
          <BtnGold onClick={run} disabled={running} style={{ padding: '9px 18px', fontSize: 13, marginTop: 12 }}>
            {running ? 'Indexando…' : `Indexar ${pending} pendente(s)`}
          </BtnGold>
        )}
        {msg && <p role="status" style={{ fontSize: 13, marginTop: 10, color: msg.type === 'success' ? T.success : T.danger }}>{msg.text}</p>}
      </section>
    </Card>
  )
}

function AiSettingsPanel({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState<AdminAiSettings | null>(null)
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  const [keyInput, setKeyInput] = useState<Record<string, string>>({})
  const [modelInput, setModelInput] = useState<Record<string, string>>({})
  const [showKey, setShowKey] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<Record<string, Msg>>({})
  const [preferred, setPreferred] = useState<string>('')

  const load = useCallback(async () => {
    setLoading(true); setMsg(null)
    try {
      const res = await fetch('/api/admin/ai-settings', { cache: 'no-store' })
      const d = await res.json() as AdminAiSettings & { error?: string }
      if (!res.ok) { setMsg({ type: 'error', text: d.error ?? 'Erro ao carregar' }); return }
      setSettings(d)
      setModelInput(Object.fromEntries(d.providers.map(p => [p.id, p.model === p.defaultModel ? '' : p.model])))
      setPreferred(d.preferredProvider ?? '')
    } catch { setMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { if (open) load() }, [open, load])

  const save = async (body: Record<string, unknown>, okText: string, id: string) => {
    setBusy(id); setMsg(null)
    try {
      const res = await fetch('/api/admin/ai-settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const d = await res.json() as { error?: string; settings?: AdminAiSettings }
      if (!res.ok) { setMsg({ type: 'error', text: d.error ?? 'Erro ao salvar' }); return false }
      if (d.settings) { setSettings(d.settings); setPreferred(d.settings.preferredProvider ?? '') }
      setMsg({ type: 'success', text: okText }); onSaved(); return true
    } catch { setMsg({ type: 'error', text: 'Erro de rede' }); return false }
    finally { setBusy(null) }
  }

  const saveProvider = async (p: AdminAiProvider) => {
    const entry: Record<string, string | null> = {}
    const key = (keyInput[p.id] ?? '').trim()
    if (key) entry.apiKey = key
    const model = (modelInput[p.id] ?? '').trim()
    const currentCustom = p.model === p.defaultModel ? '' : p.model
    if (model !== currentCustom) entry.model = model || null
    if (Object.keys(entry).length === 0) { setMsg({ type: 'error', text: `Nada para salvar em ${p.label}.` }); return }
    if (await save({ providers: { [p.id]: entry } }, `${p.label} atualizado.`, p.id)) {
      setKeyInput(k => ({ ...k, [p.id]: '' })); setShowKey(s => ({ ...s, [p.id]: false }))
    }
  }

  const removeKey = async (p: AdminAiProvider) => {
    if (!window.confirm(`Remover a chave de ${p.label} salva pelo admin? Se houver chave no .env do servidor, ela volta a valer.`)) return
    await save({ providers: { [p.id]: { apiKey: null } } }, `Chave de ${p.label} removida.`, p.id)
  }

  const testKey = async (p: AdminAiProvider) => {
    const key = (keyInput[p.id] ?? '').trim()
    setBusy(`test-${p.id}`); setTestResult(r => ({ ...r, [p.id]: null }))
    try {
      const res = await fetch('/api/admin/ai-settings/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(key ? { provider: p.id, apiKey: key } : { provider: p.id }) })
      const d = await res.json() as { ok?: boolean; message?: string; error?: string }
      setTestResult(r => ({ ...r, [p.id]: { type: res.ok && d.ok ? 'success' : 'error', text: d.message ?? d.error ?? 'Falha no teste' } }))
    } catch { setTestResult(r => ({ ...r, [p.id]: { type: 'error', text: 'Erro de rede' } })) }
    finally { setBusy(null) }
  }

  const selectStyle: React.CSSProperties = { background: 'rgba(13,10,36,0.70)', border: `1px solid ${T.border2}`, borderRadius: 10, padding: '9px 12px', color: T.text, fontFamily: 'inherit', fontSize: 13 }
  const labelStyle: React.CSSProperties = { display: 'block', fontSize: 11, fontWeight: 500, color: T.text3, marginBottom: 6 }

  return (
    <Card style={{ overflow: 'hidden' }}>
      <button onClick={() => setOpen(v => !v)} aria-expanded={open}
        style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 24, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', borderBottom: open ? `1px solid ${T.border}` : 'none' }}>
        <div>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: T.text }}>Chaves de API (IA)</h3>
          <p style={{ fontSize: 12, color: T.text3, marginTop: 4 }}>Insira, teste e troque as chaves e modelos dos provedores de IA.</p>
        </div>
        <span style={{ color: T.text4, fontSize: 18 }}>{open ? '▾' : '▸'}</span>
      </button>

      {open && (
        <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {loading && !settings && <p style={{ fontSize: 13, color: T.text3 }}>Carregando…</p>}
          {msg && <p role="status" style={{ fontSize: 13, color: msg.type === 'success' ? T.success : T.danger }}>{msg.text}</p>}

          {settings && !settings.encryptionReady && (
            <p style={{ fontSize: 12, lineHeight: 1.6, color: T.goldL, padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(242,200,121,0.25)', background: 'rgba(242,200,121,0.08)' }}>
              O servidor não tem <code>AI_SETTINGS_KEY</code> configurada, então não é possível guardar chaves com segurança.
              Ainda dá para testar chaves e trocar modelo e provedor principal.
            </p>
          )}

          {settings && (
            <>
              <div>
                <label style={labelStyle} htmlFor="ai-preferred">Provedor principal</label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <select id="ai-preferred" value={preferred} onChange={e => setPreferred(e.target.value)} style={selectStyle}>
                    <option value="">Automático (DeepSeek, depois OpenAI, depois Groq)</option>
                    {settings.providers.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                  <BtnGold onClick={() => save({ defaultProvider: preferred || null }, 'Provedor principal atualizado.', 'preferred')} disabled={busy !== null || preferred === (settings.preferredProvider ?? '')} style={{ padding: '9px 18px', fontSize: 13 }}>
                    {busy === 'preferred' ? '…' : 'Salvar'}
                  </BtnGold>
                </div>
                <p style={{ fontSize: 11, color: T.text4, marginTop: 6 }}>Em uso agora: {settings.providers.find(p => p.id === settings.defaultProvider)?.label}. Um provedor sem chave nunca é escolhido.</p>
              </div>

              {settings.providers.map(p => {
                const src = SOURCE_LABEL[p.source]
                const typedKey = (keyInput[p.id] ?? '').trim()
                return (
                  <section key={p.id} aria-label={`Configuração ${p.label}`} style={{ borderTop: `1px solid ${T.border}`, paddingTop: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <h4 style={{ fontSize: 14, fontWeight: 600, color: T.text }}>{p.label}</h4>
                      <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 10px', borderRadius: 20, background: src.bg, color: src.color }}>{src.text}</span>
                      {p.keyHint && <span style={{ fontSize: 12, color: T.text3, fontFamily: 'monospace' }}>{p.keyHint}</span>}
                    </div>
                    {p.unreadable && <p style={{ fontSize: 12, color: T.danger }}>Há uma chave salva que o servidor não consegue decifrar (AI_SETTINGS_KEY mudou). Salve a chave de novo.</p>}

                    <div>
                      <label style={labelStyle} htmlFor={`key-${p.id}`}>{p.source === 'none' ? 'Chave de API' : 'Nova chave de API (substitui a atual)'}</label>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <Input id={`key-${p.id}`} type={showKey[p.id] ? 'text' : 'password'} autoComplete="off" spellCheck={false} placeholder="sk-…" value={keyInput[p.id] ?? ''} onChange={e => setKeyInput(k => ({ ...k, [p.id]: e.target.value }))} style={{ padding: '9px 14px', fontFamily: 'monospace' }} />
                        <BtnOutline onClick={() => setShowKey(s => ({ ...s, [p.id]: !s[p.id] }))} disabled={!typedKey} aria-label={showKey[p.id] ? 'Ocultar chave' : 'Mostrar chave'} style={{ fontSize: 12, padding: '7px 12px' }}>{showKey[p.id] ? 'Ocultar' : 'Mostrar'}</BtnOutline>
                      </div>
                    </div>

                    <div>
                      <label style={labelStyle} htmlFor={`model-${p.id}`}>Modelo</label>
                      <Input id={`model-${p.id}`} type="text" spellCheck={false} placeholder={`${p.defaultModel} (padrão)`} value={modelInput[p.id] ?? ''} onChange={e => setModelInput(m => ({ ...m, [p.id]: e.target.value }))} style={{ padding: '9px 14px' }} />
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <BtnOutline gold onClick={() => testKey(p)} disabled={busy !== null || (!typedKey && p.source === 'none')} style={{ fontSize: 12, padding: '7px 14px' }}>
                        {busy === `test-${p.id}` ? 'Testando…' : typedKey ? 'Testar chave digitada' : 'Testar chave atual'}
                      </BtnOutline>
                      <BtnGold onClick={() => saveProvider(p)} disabled={busy !== null || (!!typedKey && !settings.encryptionReady)} style={{ fontSize: 12, padding: '7px 16px' }}>
                        {busy === p.id ? 'Salvando…' : 'Salvar'}
                      </BtnGold>
                      {p.source === 'admin' && (
                        <BtnOutline onClick={() => removeKey(p)} disabled={busy !== null} style={{ fontSize: 12, padding: '7px 14px', borderColor: 'rgba(248,113,113,0.25)', color: 'rgba(248,113,113,0.70)' }}>Remover chave salva</BtnOutline>
                      )}
                    </div>
                    {testResult[p.id] && <p role="status" style={{ fontSize: 12, color: testResult[p.id]!.type === 'success' ? T.success : T.danger }}>{testResult[p.id]!.text}</p>}
                  </section>
                )
              })}

              <p style={{ fontSize: 11, lineHeight: 1.6, color: T.text4 }}>
                As chaves ficam criptografadas no banco e nunca são mostradas inteiras. A da OpenAI também é usada para buscas (embeddings) e transcrição de áudio.
              </p>
            </>
          )}
        </div>
      )}
    </Card>
  )
}

// ── Main component ───────────────────────────────────────────────────
export default function Home() {
  const [tab, setTab] = useState<Tab>('aprender')
  const [teachText, setTeachText] = useState('')
  const [teachSource, setTeachSource] = useState('')
  const [isIngesting, setIsIngesting] = useState(false)
  const [ingestStatus, setIngestStatus] = useState<IngestStatus>(null)
  const [isListeningTeach, setIsListeningTeach] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isUploadingAudio, setIsUploadingAudio] = useState(false)
  const audioInputRef = useRef<HTMLInputElement>(null)
  const [urlInput, setUrlInput] = useState('')
  const [isIngestingUrl, setIsIngestingUrl] = useState(false)
  const [youtubeInput, setYoutubeInput] = useState('')
  const [isIngestingYoutube, setIsIngestingYoutube] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [fragmentCount, setFragmentCount] = useState<number | null>(null)
  // Limite do plano vindo do servidor (null = sem limite: Pro ou administrador).
  const [fragmentLimit, setFragmentLimit] = useState<number | null>(null)

  const refreshCount = useCallback(async () => {
    try { const res = await fetch('/api/fragments'); const d = await res.json() as { total: number; limit?: number | null }; setFragmentCount(d.total); setFragmentLimit(d.limit ?? null) }
    catch { /* nao bloqueia */ }
  }, [])
  useEffect(() => { refreshCount() }, [refreshCount])

  type CurrentUser = { id: string; name: string; email: string; plan: string; role: string; status: string; createdAt: string }
  type ManagedUser = CurrentUser
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null)
  const [profileName, setProfileName] = useState('')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [sessionsVersion, setSessionsVersion] = useState(0)
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [pwMsg, setPwMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [pwSaving, setPwSaving] = useState(false)
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersMsg, setUsersMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [userActionId, setUserActionId] = useState<string | null>(null)
  const [usersSectionOpen, setUsersSectionOpen] = useState(false)

  const loadCurrentUser = useCallback(async () => {
    try { const res = await fetch('/api/auth/me'); if (!res.ok) return; const d = await res.json() as { user: CurrentUser }; setCurrentUser(d.user); setProfileName(d.user.name) }
    catch { /* nao bloqueia */ }
  }, [])
  useEffect(() => { loadCurrentUser() }, [loadCurrentUser])

  const handleSaveName = async () => {
    if (!profileName.trim() || profileSaving) return
    setProfileSaving(true); setProfileMsg(null)
    try {
      const res = await fetch('/api/auth/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: profileName.trim() }) })
      const d = await res.json() as { error?: string }
      if (res.ok) { setCurrentUser(u => u ? { ...u, name: profileName.trim() } : u); setProfileMsg({ type: 'success', text: 'Nome atualizado!' }) }
      else setProfileMsg({ type: 'error', text: d.error ?? 'Erro ao salvar' })
    } catch { setProfileMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setProfileSaving(false) }
  }

  const handleChangePassword = async () => {
    if (newPw.length < 8) { setPwMsg({ type: 'error', text: 'Nova senha deve ter ao menos 8 caracteres' }); return }
    if (newPw !== confirmPw) { setPwMsg({ type: 'error', text: 'As senhas não coincidem' }); return }
    setPwSaving(true); setPwMsg(null)
    try {
      const res = await fetch('/api/auth/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }) })
      const d = await res.json() as { error?: string; otherSessionsEnded?: number }
      if (res.ok) {
        const n = d.otherSessionsEnded ?? 0
        setPwMsg({ type: 'success', text: n > 0 ? `Senha alterada! ${n} sessão(ões) em outros aparelhos foram encerradas.` : 'Senha alterada!' })
        setCurrentPw(''); setNewPw(''); setConfirmPw(''); setShowPasswordForm(false); setSessionsVersion(v => v + 1)
      }
      else setPwMsg({ type: 'error', text: d.error ?? 'Erro ao alterar senha' })
    } catch { setPwMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setPwSaving(false) }
  }

  const loadManagedUsers = useCallback(async () => {
    if (currentUser?.role !== 'admin') return
    setUsersLoading(true); setUsersMsg(null)
    try {
      const res = await fetch('/api/admin/users')
      const d = await res.json() as { users?: ManagedUser[]; error?: string }
      if (res.ok) setManagedUsers(d.users ?? [])
      else setUsersMsg({ type: 'error', text: d.error ?? 'Erro ao carregar usuarios' })
    } catch { setUsersMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setUsersLoading(false) }
  }, [currentUser?.role])

  useEffect(() => { if (tab === 'config' && currentUser?.role === 'admin' && usersSectionOpen) loadManagedUsers() }, [tab, currentUser?.role, usersSectionOpen, loadManagedUsers])

  const updateManagedUser = async (userId: string, body: Record<string, string | boolean>, successText: string) => {
    setUserActionId(userId); setUsersMsg(null)
    try {
      const res = await fetch(`/api/admin/users/${userId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const d = await res.json() as { error?: string }
      if (res.ok) { setUsersMsg({ type: 'success', text: successText }); await loadManagedUsers() }
      else setUsersMsg({ type: 'error', text: d.error ?? 'Erro ao atualizar' })
    } catch { setUsersMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setUserActionId(null) }
  }

  const resetManagedUserPassword = async (user: ManagedUser) => {
    const password = window.prompt(`Nova senha para ${user.name} (minimo 8 caracteres):`)
    if (password === null) return
    if (password.length < 8) { setUsersMsg({ type: 'error', text: 'A nova senha deve ter pelo menos 8 caracteres' }); return }
    await updateManagedUser(user.id, { password }, 'Senha redefinida.')
  }

  const deleteManagedUser = async (user: ManagedUser) => {
    if (!window.confirm(`Excluir permanentemente ${user.name}?`)) return
    setUserActionId(user.id); setUsersMsg(null)
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { method: 'DELETE' })
      const d = await res.json() as { error?: string }
      if (res.ok) { setUsersMsg({ type: 'success', text: 'Usuario excluido.' }); await loadManagedUsers() }
      else setUsersMsg({ type: 'error', text: d.error ?? 'Nao foi possivel excluir' })
    } catch { setUsersMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setUserActionId(null) }
  }

  const [isListeningQuery, setIsListeningQuery] = useState(false)
  const [queryError, setQueryError] = useState<string | null>(null)
  const [selectedProvider, setSelectedProvider] = useState<AiProviderId>('deepseek')
  const [providerOptions, setProviderOptions] = useState<AiProviderOption[]>([])
  const [lastQueryText, setLastQueryText] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const loadAiProviders = useCallback(async () => {
    try {
      const res = await fetch('/api/ai/providers'); if (!res.ok) return
      const d = await res.json() as { providers?: AiProviderOption[]; selectedProvider?: AiProviderId }
      setProviderOptions(d.providers ?? []); if (d.selectedProvider) setSelectedProvider(d.selectedProvider)
    } catch { /* nao bloqueia */ }
  }, [])
  useEffect(() => { loadAiProviders() }, [loadAiProviders])

  const configuredProviders = useMemo(() => providerOptions.filter(p => p.configured), [providerOptions])
  const activeProvider = providerOptions.find(p => p.id === selectedProvider)
  const activeProviderLabel = activeProvider?.label ?? (selectedProvider === 'openai' ? 'OpenAI' : 'DeepSeek')

  const getNextProviderId = useCallback((cur: AiProviderId) => {
    if (configuredProviders.length < 2) return null
    const i = configuredProviders.findIndex(p => p.id === cur)
    return configuredProviders[(i + 1) % configuredProviders.length].id
  }, [configuredProviders])

  const { messages, input, handleInputChange, handleSubmit, isLoading, setInput, setMessages, append, reload } = useChat({
    api: '/api/query',
    body: { provider: selectedProvider },
    keepLastMessageOnError: true,
    onError: (err) => {
      let msg = `${activeProviderLabel} falhou.`
      try { const p = JSON.parse(err.message) as { error?: string }; msg = p.error ?? msg } catch { /* safe */ }
      setQueryError(msg)
    },
    onFinish: () => setQueryError(null),
  })

  const handleQuerySubmit = (e?: { preventDefault?: () => void }) => {
    if (input.trim()) setLastQueryText(input.trim())
    setQueryError(null)
    handleSubmit(e, { body: { provider: selectedProvider } })
  }

  const handleSwitchProvider = () => {
    const next = getNextProviderId(selectedProvider)
    if (!next) { setQueryError('Nao ha outra API configurada.'); return }
    setSelectedProvider(next); setQueryError(null)
  }

  const handleSwitchAndRetry = async () => {
    const next = getNextProviderId(selectedProvider)
    if (!next) { setQueryError('Nao ha outra API configurada.'); return }
    const lastUser = [...messages].reverse().find(m => m.role === 'user')
    const question = lastUser?.content || lastQueryText
    if (!question.trim()) { setQueryError('Nao encontrei a ultima pergunta.'); return }
    setSelectedProvider(next); setQueryError(null)
    if (messages.at(-1)?.role === 'user') { await reload({ body: { provider: next } }); return }
    await append({ role: 'user', content: question }, { body: { provider: next } })
  }

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, isLoading])

  const startVoice = useCallback((onResult: (t: string) => void, setListening: (v: boolean) => void) => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) { alert('Use o Google Chrome para voz.'); return }
    const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition
    const rec = new SR()
    rec.lang = 'pt-BR'; rec.continuous = false; rec.interimResults = false
    rec.onstart = () => setListening(true); rec.onend = () => setListening(false); rec.onerror = () => setListening(false)
    rec.onresult = e => onResult(e.results[0][0].transcript)
    rec.start()
  }, [])

  const handleIngest = async () => {
    if (!teachText.trim() || isIngesting) return
    setIsIngesting(true); setIngestStatus(null)
    try {
      const res = await fetch('/api/ingest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: teachText, source: teachSource.trim() || 'anotacao manual', sourceType: 'text' }) })
      let d: { saved?: number; topics?: string[]; error?: string } = {}
      try { d = await res.json() } catch { /* non-JSON */ }
      if (res.ok) { setIngestStatus({ type: 'success', message: `Aprendi! ${d.saved} fragmento${d.saved !== 1 ? 's' : ''} criados.${d.topics?.length ? ` Tópicos: ${d.topics.join(', ')}.` : ''}` }); setTeachText(''); setTeachSource(''); refreshCount() }
      else setIngestStatus({ type: 'error', message: d.error ?? `Erro (${res.status})` })
    } catch (err) { setIngestStatus({ type: 'error', message: `Erro de rede: ${err instanceof Error ? err.message : String(err)}` }) }
    finally { setIsIngesting(false) }
  }

  const handleFileUpload = async (file: File) => {
    setIsUploading(true); setIngestStatus(null)
    const fd = new FormData(); fd.append('file', file)
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: fd })
      let d: { saved?: number; fileName?: string; topics?: string[]; error?: string } = {}
      try { d = await res.json() } catch { /* non-JSON */ }
      if (res.ok) { setIngestStatus({ type: 'success', message: `"${d.fileName}" processado! ${d.saved} fragmentos.` }); refreshCount() }
      else setIngestStatus({ type: 'error', message: d.error ?? `Erro (${res.status})` })
    } catch { setIngestStatus({ type: 'error', message: 'Erro ao enviar arquivo.' }) }
    finally { setIsUploading(false); if (fileInputRef.current) fileInputRef.current.value = '' }
  }

  const handleAudioUpload = async (file: File) => {
    setIsUploadingAudio(true); setIngestStatus(null)
    const fd = new FormData(); fd.append('file', file)
    try {
      const res = await fetch('/api/ingest/audio', { method: 'POST', body: fd })
      let d: { saved?: number; fileName?: string; chars?: number; error?: string } = {}
      try { d = await res.json() } catch { /* non-JSON */ }
      if (res.ok) { setIngestStatus({ type: 'success', message: `"${d.fileName}" transcrito! ${d.chars?.toLocaleString('pt-BR')} caracteres → ${d.saved} fragmentos.` }); refreshCount() }
      else setIngestStatus({ type: 'error', message: d.error ?? `Erro (${res.status})` })
    } catch { setIngestStatus({ type: 'error', message: 'Erro ao enviar áudio.' }) }
    finally { setIsUploadingAudio(false) }
  }

  const handleIngestUrl = async () => {
    if (!urlInput.trim() || isIngestingUrl) return
    setIsIngestingUrl(true); setIngestStatus(null)
    try {
      const res = await fetch('/api/ingest/url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: urlInput.trim() }) })
      let d: { saved?: number; title?: string; error?: string } = {}
      try { d = await res.json() } catch { /* non-JSON */ }
      if (res.ok) { setIngestStatus({ type: 'success', message: `"${d.title}" processado! ${d.saved} fragmentos.` }); setUrlInput(''); refreshCount() }
      else setIngestStatus({ type: 'error', message: d.error ?? `Erro (${res.status})` })
    } catch (err) { setIngestStatus({ type: 'error', message: `Erro de rede: ${err instanceof Error ? err.message : String(err)}` }) }
    finally { setIsIngestingUrl(false) }
  }

  const handleIngestYoutube = async () => {
    if (!youtubeInput.trim() || isIngestingYoutube) return
    setIsIngestingYoutube(true); setIngestStatus(null)
    try {
      const res = await fetch('/api/ingest/youtube', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: youtubeInput.trim() }) })
      let d: { saved?: number; error?: string } = {}
      try { d = await res.json() } catch { /* non-JSON */ }
      if (res.ok) { setIngestStatus({ type: 'success', message: `Transcrição processada! ${d.saved} fragmentos.` }); setYoutubeInput(''); refreshCount() }
      else setIngestStatus({ type: 'error', message: d.error ?? `Erro (${res.status})` })
    } catch (err) { setIngestStatus({ type: 'error', message: `Erro de rede: ${err instanceof Error ? err.message : String(err)}` }) }
    finally { setIsIngestingYoutube(false) }
  }

  type Conversation = { id: string; question: string; answer: string; createdAt: string }
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [confirmClearHistory, setConfirmClearHistory] = useState(false)
  const [deletingConvId, setDeletingConvId] = useState<string | null>(null)
  const [expandedConvId, setExpandedConvId] = useState<string | null>(null)
  const [historySearch, setHistorySearch] = useState('')
  const [historyDateFilter, setHistoryDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('all')

  const filteredConversations = useMemo(() => {
    const now = new Date()
    return conversations.filter(c => {
      if (historySearch.trim()) { const q = historySearch.toLowerCase(); if (!c.question.toLowerCase().includes(q) && !c.answer.toLowerCase().includes(q)) return false }
      if (historyDateFilter !== 'all') {
        const d = new Date(c.createdAt)
        if (historyDateFilter === 'today' && d.toDateString() !== now.toDateString()) return false
        if (historyDateFilter === 'week') { const wa = new Date(now); wa.setDate(now.getDate() - 7); if (d < wa) return false }
        if (historyDateFilter === 'month') { const ma = new Date(now); ma.setMonth(now.getMonth() - 1); if (d < ma) return false }
      }
      return true
    })
  }, [conversations, historySearch, historyDateFilter])

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true)
    try { const res = await fetch('/api/history'); const d = await res.json() as { conversations: Conversation[] }; setConversations(d.conversations ?? []) }
    finally { setLoadingHistory(false) }
  }, [])
  useEffect(() => { if (tab === 'historico') loadHistory() }, [tab, loadHistory])

  const handleClearHistory = async () => {
    if (!confirmClearHistory) { setConfirmClearHistory(true); return }
    await fetch('/api/history', { method: 'DELETE' }); setConversations([]); setConfirmClearHistory(false)
  }

  const handleDeleteConversation = async (id: string) => {
    setDeletingConvId(id)
    try { await fetch(`/api/history/${id}`, { method: 'DELETE' }); setConversations(p => p.filter(c => c.id !== id)) }
    finally { setDeletingConvId(null) }
  }

  const handleLogout = async () => { await fetch('/api/auth/logout', { method: 'POST' }); window.location.href = '/login' }

  const [fragments, setFragments] = useState<{ id: string; text: string; source: string; sourceType: string; createdAt: string }[]>([])
  const [loadingFragments, setLoadingFragments] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const loadFragments = useCallback(async () => {
    setLoadingFragments(true)
    try { const res = await fetch('/api/fragments'); const d = await res.json() as { fragments: typeof fragments }; setFragments(d.fragments) }
    finally { setLoadingFragments(false) }
  }, [])
  useEffect(() => { if (tab === 'fragmentos') loadFragments() }, [tab, loadFragments])

  const handleClear = async () => {
    if (!confirmClear) { setConfirmClear(true); return }
    await fetch('/api/fragments', { method: 'DELETE' }); setFragments([]); setFragmentCount(0); setConfirmClear(false)
  }

  const handleDeleteFragment = async (id: string) => {
    setDeletingId(id)
    try { await fetch(`/api/fragments/${id}`, { method: 'DELETE' }); setFragments(p => p.filter(f => f.id !== id)); setFragmentCount(p => p !== null ? p - 1 : null) }
    finally { setDeletingId(null) }
  }

  // ── TABS ─────────────────────────────────────────────────────────────
  const tabs: { id: Tab; label: string }[] = [
    { id: 'aprender',   label: 'Aprender'  },
    { id: 'perguntar',  label: 'Perguntar' },
    { id: 'historico',  label: 'Histórico' },
    { id: 'fragmentos', label: 'Memória'   },
    { id: 'grafo',      label: 'Grafo'     },
    { id: 'config',     label: 'Config'    },
  ]

  // ── RENDER ────────────────────────────────────────────────────────────
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#050408', backgroundAttachment: 'fixed', backgroundImage: 'radial-gradient(ellipse 90% 50% at 50% -5%, rgba(217,164,65,0.07) 0%, transparent 65%)' }}>

      {/* HEADER */}
      <header style={{ background: 'rgba(5,4,8,0.97)', backdropFilter: 'blur(28px)', WebkitBackdropFilter: 'blur(28px)', borderBottom: `1px solid rgba(217,164,65,0.18)`, padding: '12px 32px', flexShrink: 0, boxShadow: '0 1px 48px rgba(0,0,0,0.72), 0 0 80px rgba(217,164,65,0.04)' }}>
        <div style={{ maxWidth: 1040, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 16 }}>
          {/* Logo */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="Second Brain"
            style={{ width: 52, height: 52, borderRadius: '50%', flexShrink: 0, display: 'block', boxShadow: '0 0 24px rgba(217,164,65,0.30), 0 0 48px rgba(217,164,65,0.10)' }}
          />
          <div>
            <h1 style={{ fontSize: 17, fontWeight: 800, color: T.text, lineHeight: 1.15, letterSpacing: '-0.02em' }}>Second Brain</h1>
            <p style={{ fontSize: 10, color: T.gold, marginTop: 3, letterSpacing: '0.18em', fontWeight: 500, textTransform: 'uppercase', opacity: 0.75 }}>Memória · Inteligência · Evolução</p>
          </div>
          {/* Right side */}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
            {fragmentCount !== null && (
              <span style={{ background: 'rgba(217,164,65,0.08)', border: `1px solid rgba(217,164,65,0.22)`, color: T.gold, fontSize: 11, fontWeight: 600, padding: '5px 14px', borderRadius: 20, letterSpacing: '0.02em' }}>
                {fragmentCount} fragmento{fragmentCount !== 1 ? 's' : ''}
              </span>
            )}
            <button
              onClick={handleLogout}
              style={{ fontSize: 12, color: 'rgba(248,248,252,0.38)', border: `1px solid rgba(255,255,255,0.07)`, borderRadius: 8, padding: '7px 16px', background: 'transparent', cursor: 'pointer', transition: 'all 0.2s', letterSpacing: '0.02em' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; e.currentTarget.style.color = 'rgba(248,248,252,0.65)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.14)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(248,248,252,0.38)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.07)' }}
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      {/* TABS */}
      <div style={{ maxWidth: 1040, margin: '32px auto 0', width: '100%', padding: '0 32px', flexShrink: 0 }}>
        <div style={{ display: 'flex', gap: 2, padding: '5px', borderRadius: 16, width: 'fit-content', overflowX: 'auto', background: 'rgba(10,8,20,0.95)', border: `1px solid rgba(217,164,65,0.18)`, backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', boxShadow: '0 4px 32px rgba(0,0,0,0.50), inset 0 1px 0 rgba(217,164,65,0.06)' }}>
          {tabs.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                padding: '10px 22px',
                borderRadius: 12,
                fontSize: 13,
                fontWeight: tab === t.id ? 700 : 400,
                fontFamily: 'inherit',
                border: 'none',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.22s',
                letterSpacing: tab === t.id ? '0.01em' : '0.03em',
                background: tab === t.id ? 'linear-gradient(135deg, #C8922A 0%, #D9A441 40%, #F2C879 100%)' : 'transparent',
                color: tab === t.id ? '#050408' : 'rgba(248,248,252,0.38)',
                boxShadow: tab === t.id ? '0 2px 16px rgba(217,164,65,0.35), 0 0 32px rgba(217,164,65,0.12)' : 'none',
                textShadow: tab === t.id ? '0 1px 2px rgba(0,0,0,0.30)' : 'none',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* CONTENT */}
      <main style={{ maxWidth: 1040, margin: '0 auto', width: '100%', padding: '36px 32px 72px', flex: 1, display: 'flex', flexDirection: 'column' }}>

        {/* ══ APRENDER ═══════════════════════════════════════════════════ */}
        {tab === 'aprender' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 600, color: T.text, letterSpacing: '-0.02em' }}>Ensine algo novo</h2>
              <p style={{ fontSize: 13, color: T.text3, marginTop: 4 }}>Cole texto, fale por voz, cole um link, YouTube ou envie um arquivo.</p>
            </div>

            <div style={{ position: 'relative' }}>
              <Textarea value={teachText} onChange={e => setTeachText(e.target.value)} placeholder="O que você quer ensinar? Cole texto, ideia, resumo, conceito..." rows={7} style={{ paddingRight: 52 }} />
              <button
                type="button"
                onClick={() => startVoice(t => setTeachText(p => p ? p + '\n' + t : t), setIsListeningTeach)}
                style={{ position: 'absolute', bottom: 12, right: 12, width: 36, height: 36, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, cursor: 'pointer', border: `1px solid ${isListeningTeach ? 'rgba(248,113,113,0.40)' : T.border2}`, background: isListeningTeach ? 'rgba(248,113,113,0.18)' : 'rgba(255,255,255,0.06)', transition: 'all 0.2s' }}
                title={isListeningTeach ? 'Gravando...' : 'Falar'}
              >
                🎤
              </button>
            </div>

            <Input value={teachSource} onChange={e => setTeachSource(e.target.value)} placeholder="Fonte (opcional): nome do livro, artigo, reunião..." />

            <div style={{ display: 'flex', gap: 10 }}>
              <BtnGold onClick={handleIngest} disabled={isIngesting || !teachText.trim()} style={{ flex: 1 }}>
                {isIngesting ? 'Aprendendo…' : '🧠 Ensinar ao Second Brain'}
              </BtnGold>
              <BtnOutline onClick={() => { setTeachText(''); setTeachSource(''); setIngestStatus(null) }} style={{ padding: '11px 18px' }}>
                Limpar
              </BtnOutline>
            </div>

            <Divider label="ou cole um link" />
            <div style={{ display: 'flex', gap: 8 }}>
              <Input type="url" value={urlInput} onChange={e => setUrlInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleIngestUrl() }} placeholder="https://exemplo.com/artigo" disabled={isIngestingUrl} />
              <BtnGold onClick={handleIngestUrl} disabled={isIngestingUrl || !urlInput.trim()} style={{ padding: '11px 20px', flexShrink: 0 }}>
                {isIngestingUrl ? '…' : '🌐'}
              </BtnGold>
            </div>

            <Divider label="ou cole um link do YouTube" />
            <div style={{ display: 'flex', gap: 8 }}>
              <Input type="url" value={youtubeInput} onChange={e => setYoutubeInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleIngestYoutube() }} placeholder="https://youtube.com/watch?v=..." disabled={isIngestingYoutube} />
              <BtnOutline onClick={handleIngestYoutube} disabled={isIngestingYoutube || !youtubeInput.trim()} style={{ padding: '9px 18px', flexShrink: 0, borderColor: !isIngestingYoutube && youtubeInput.trim() ? 'rgba(248,113,113,0.40)' : undefined, color: !isIngestingYoutube && youtubeInput.trim() ? '#F87171' : undefined }}>
                {isIngestingYoutube ? '…' : '▶️'}
              </BtnOutline>
            </div>

            <Divider label="ou envie um arquivo" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[
                { loading: isUploading, icon: isUploading ? '⌛' : '📄', label: isUploading ? 'Processando…' : 'Texto / PDF', sub: '.txt · .md · .pdf', ref: fileInputRef, accept: '.txt,.md,.pdf', onChange: (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f) }, hoverColor: T.gold },
                { loading: isUploadingAudio, icon: isUploadingAudio ? '⌛' : '🎙️', label: isUploadingAudio ? 'Transcrevendo…' : 'Áudio / Vídeo', sub: '.mp3 · .m4a · .wav · .mp4', ref: audioInputRef, accept: '.mp3,.mp4,.m4a,.wav,.webm,.ogg,.flac', onChange: (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if (f) handleAudioUpload(f); if (audioInputRef.current) audioInputRef.current.value = '' }, hoverColor: T.gold },
              ].map((item, i) => (
                <div key={i}
                  onClick={() => item.ref.current?.click()}
                  style={{ border: `1.5px dashed ${item.loading ? 'rgba(217,164,65,0.55)' : 'rgba(255,255,255,0.12)'}`, borderRadius: 14, padding: '24px 16px', textAlign: 'center', cursor: 'pointer', background: item.loading ? 'rgba(217,164,65,0.06)' : 'rgba(13,10,36,0.40)', transition: 'all 0.2s' }}
                  onMouseEnter={e => { if (!item.loading) { (e.currentTarget as HTMLDivElement).style.borderColor = 'rgba(217,164,65,0.45)'; (e.currentTarget as HTMLDivElement).style.background = 'rgba(217,164,65,0.04)' } }}
                  onMouseLeave={e => { if (!item.loading) { (e.currentTarget as HTMLDivElement).style.borderColor = 'rgba(255,255,255,0.12)'; (e.currentTarget as HTMLDivElement).style.background = 'rgba(13,10,36,0.40)' } }}
                >
                  <div style={{ fontSize: 24, marginBottom: 8 }}>{item.icon}</div>
                  <p style={{ fontSize: 13, fontWeight: 500, color: 'rgba(248,248,252,0.75)' }}>{item.label}</p>
                  <p style={{ fontSize: 11, color: T.text4, marginTop: 4 }}>{item.sub}</p>
                  <input ref={item.ref} type="file" accept={item.accept} className="hidden" onChange={item.onChange} />
                </div>
              ))}
            </div>

            {ingestStatus && (
              <div style={{ padding: '12px 16px', borderRadius: 12, fontSize: 13, background: ingestStatus.type === 'success' ? 'rgba(62,207,142,0.09)' : 'rgba(248,113,113,0.09)', border: `1px solid ${ingestStatus.type === 'success' ? 'rgba(62,207,142,0.25)' : 'rgba(248,113,113,0.25)'}`, color: ingestStatus.type === 'success' ? T.success : T.danger }}>
                {ingestStatus.message}
              </div>
            )}
          </div>
        )}

        {/* ══ PERGUNTAR ══════════════════════════════════════════════════ */}
        {tab === 'perguntar' && (
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 20 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 600, color: T.text, letterSpacing: '-0.02em' }}>Pergunte ao Second Brain</h2>
                <p style={{ fontSize: 13, color: T.text3, marginTop: 4 }}>Busca semântica — entende significado, não palavras exatas.</p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: 0 }}>
                <span style={{ background: 'rgba(217,164,65,0.12)', border: `1px solid rgba(217,164,65,0.28)`, color: T.gold, fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 20, alignSelf: 'center' }}>{activeProviderLabel}</span>
                <BtnOutline onClick={handleSwitchProvider} disabled={isLoading || configuredProviders.length < 2} style={{ fontSize: 12, padding: '7px 14px' }}>Trocar API</BtnOutline>
                {messages.length > 0 && (
                  <BtnOutline onClick={() => setMessages([])} style={{ fontSize: 12, padding: '7px 14px', borderColor: 'rgba(248,113,113,0.30)', color: 'rgba(248,113,113,0.75)' }}>Limpar</BtnOutline>
                )}
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0, paddingBottom: 8 }}>
              {messages.length === 0 && !queryError && (
                <div style={{ textAlign: 'center', padding: '60px 0' }}>
                  <div style={{ fontSize: 48, opacity: 0.5, marginBottom: 16 }}>🧠</div>
                  <p style={{ fontSize: 14, color: T.text4 }}>Nenhuma pergunta ainda.</p>
                  <p style={{ fontSize: 12, color: 'rgba(248,248,252,0.28)', marginTop: 6 }}>Ex: "Me conta tudo sobre marketing" · "O que aprendi sobre liderança?"</p>
                </div>
              )}

              {queryError && (
                <div style={{ padding: '16px', borderRadius: 14, background: 'rgba(217,164,65,0.09)', border: `1px solid rgba(217,164,65,0.28)`, color: T.goldL }}>
                  <div className="sb-prose"><ReactMarkdown remarkPlugins={[remarkGfm]}>{queryError}</ReactMarkdown></div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                    <BtnGold onClick={handleSwitchAndRetry} disabled={isLoading || configuredProviders.length < 2} style={{ fontSize: 12, padding: '8px 16px' }}>Trocar API e tentar novamente</BtnGold>
                    <BtnOutline gold onClick={handleSwitchProvider} disabled={isLoading || configuredProviders.length < 2} style={{ fontSize: 12, padding: '7px 14px' }}>Apenas trocar API</BtnOutline>
                  </div>
                </div>
              )}

              {messages.map(m => (
                <div key={m.id} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                  {m.role === 'user' ? (
                    <div style={{ maxWidth: '82%', padding: '12px 16px', borderRadius: 16, fontSize: 14, background: 'rgba(217,164,65,0.14)', border: `1px solid rgba(217,164,65,0.22)`, color: T.text }}>
                      {m.content}
                    </div>
                  ) : (
                    <div style={{ maxWidth: '88%', padding: '14px 16px', borderRadius: 16, borderLeft: `2px solid rgba(183,141,255,0.40)`, ...card }}>
                      <div className="sb-prose"><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown></div>
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                  <div style={{ padding: '14px 18px', borderRadius: 16, display: 'flex', gap: 6, alignItems: 'center', ...card }}>
                    {[0, 160, 320].map(d => (
                      <div key={d} className="dot-pulse" style={{ width: 7, height: 7, borderRadius: '50%', background: T.gold, animationDelay: `${d}ms` }} />
                    ))}
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleQuerySubmit} style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Input value={input} onChange={handleInputChange} placeholder="O que quer saber? Pergunte em linguagem natural..." style={{ paddingRight: 44 }} />
                <button type="button" onClick={() => startVoice(t => setInput(t), setIsListeningQuery)}
                  style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 15, background: 'none', border: 'none', cursor: 'pointer', color: isListeningQuery ? T.danger : T.text4, transition: 'color 0.2s' }}>
                  🎤
                </button>
              </div>
              <BtnGold type="submit" disabled={isLoading || !input.trim()}>Perguntar</BtnGold>
            </form>
          </div>
        )}

        {/* ══ HISTÓRICO ══════════════════════════════════════════════════ */}
        {tab === 'historico' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 600, color: T.text, letterSpacing: '-0.02em' }}>Histórico</h2>
                <p style={{ fontSize: 13, color: T.text3, marginTop: 4 }}>
                  {filteredConversations.length !== conversations.length ? `${filteredConversations.length} de ${conversations.length} conversas.` : `${conversations.length} conversa${conversations.length !== 1 ? 's' : ''}.`}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <BtnOutline onClick={loadHistory} style={{ fontSize: 12, padding: '7px 12px' }}>↺</BtnOutline>
                {conversations.length > 0 && (
                  <button onClick={handleClearHistory} style={{ fontSize: 12, padding: '7px 14px', borderRadius: 10, border: `1px solid ${confirmClearHistory ? 'rgba(248,113,113,0.40)' : T.border2}`, background: confirmClearHistory ? 'rgba(248,113,113,0.12)' : 'transparent', color: confirmClearHistory ? T.danger : T.text3, cursor: 'pointer', transition: 'all 0.2s', fontFamily: 'inherit' }}>
                    {confirmClearHistory ? 'Confirmar' : 'Limpar tudo'}
                  </button>
                )}
              </div>
            </div>

            {conversations.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Input value={historySearch} onChange={e => setHistorySearch(e.target.value)} placeholder="Buscar por palavra-chave..." style={{ padding: '9px 14px' }} />
                <div style={{ display: 'flex', gap: 2, padding: 4, borderRadius: 10, background: 'rgba(13,10,36,0.70)', border: `1px solid ${T.border}`, width: 'fit-content' }}>
                  {(['all', 'today', 'week', 'month'] as const).map(f => (
                    <button key={f} onClick={() => setHistoryDateFilter(f)} style={{ padding: '6px 14px', borderRadius: 8, fontSize: 12, fontFamily: 'inherit', border: 'none', cursor: 'pointer', transition: 'all 0.18s', background: historyDateFilter === f ? 'linear-gradient(135deg, #D9A441, #F2C879)' : 'transparent', color: historyDateFilter === f ? '#080612' : T.text3, fontWeight: historyDateFilter === f ? 600 : 400 }}>
                      {f === 'all' ? 'Tudo' : f === 'today' ? 'Hoje' : f === 'week' ? '7 dias' : '30 dias'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loadingHistory && <p style={{ fontSize: 13, color: T.text4 }}>Carregando…</p>}
            {!loadingHistory && conversations.length === 0 && (
              <div style={{ textAlign: 'center', padding: '60px 0', color: T.text4 }}>
                <div style={{ fontSize: 44, marginBottom: 12, opacity: 0.5 }}>📜</div>
                <p style={{ fontSize: 13 }}>Nenhuma conversa ainda. Vá para Perguntar!</p>
              </div>
            )}
            {!loadingHistory && conversations.length > 0 && filteredConversations.length === 0 && (
              <div style={{ textAlign: 'center', padding: '40px 0', color: T.text4 }}>
                <p style={{ fontSize: 13 }}>Nenhuma conversa com esses filtros.</p>
                <button onClick={() => { setHistorySearch(''); setHistoryDateFilter('all') }} style={{ fontSize: 12, color: T.gold, background: 'none', border: 'none', cursor: 'pointer', marginTop: 8, fontFamily: 'inherit', textDecoration: 'underline' }}>Limpar filtros</button>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filteredConversations.map(c => (
                <div key={c.id} style={{ ...card, padding: 16, cursor: 'pointer', transition: 'border-color 0.2s' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                    <button onClick={() => setExpandedConvId(expandedConvId === c.id ? null : c.id)} style={{ flex: 1, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: 500, color: T.gold, lineHeight: 1.4 }}>{c.question}</p>
                      <p style={{ fontSize: 11, color: T.text4, marginTop: 4 }}>{new Date(c.createdAt).toLocaleString('pt-BR')}</p>
                    </button>
                    <button onClick={() => handleDeleteConversation(c.id)} disabled={deletingConvId === c.id} style={{ fontSize: 12, padding: '5px 10px', borderRadius: 8, border: `1px solid rgba(248,113,113,0.25)`, color: 'rgba(248,113,113,0.70)', background: 'transparent', cursor: 'pointer', flexShrink: 0, fontFamily: 'inherit', transition: 'all 0.2s', opacity: deletingConvId === c.id ? 0.4 : 1 }}>
                      {deletingConvId === c.id ? '…' : '🗑'}
                    </button>
                  </div>
                  {expandedConvId === c.id ? (
                    <div className="sb-prose" style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${T.border}` }}>
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{c.answer}</ReactMarkdown>
                    </div>
                  ) : (
                    <p style={{ marginTop: 8, fontSize: 12, color: T.text4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const }}>{c.answer}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ FRAGMENTOS ═════════════════════════════════════════════════ */}
        {tab === 'fragmentos' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 600, color: T.text, letterSpacing: '-0.02em' }}>Memória</h2>
                <p style={{ fontSize: 13, color: T.text3, marginTop: 4 }}>{fragmentCount !== null ? `${fragmentCount} fragmentos armazenados.` : 'Carregando…'}</p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <a href="/api/vault/export?format=json" download style={{ fontSize: 12, padding: '7px 12px', borderRadius: 10, border: `1px solid ${T.border2}`, color: T.text3, textDecoration: 'none', transition: 'all 0.2s' }}>⬇ JSON</a>
                <a href="/api/vault/export?format=markdown" download style={{ fontSize: 12, padding: '7px 12px', borderRadius: 10, border: `1px solid ${T.border2}`, color: T.text3, textDecoration: 'none', transition: 'all 0.2s' }}>⬇ MD</a>
                <button onClick={handleClear} style={{ fontSize: 12, padding: '7px 14px', borderRadius: 10, border: `1px solid ${confirmClear ? 'rgba(248,113,113,0.40)' : T.border2}`, background: confirmClear ? 'rgba(248,113,113,0.12)' : 'transparent', color: confirmClear ? T.danger : T.text3, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.2s' }}>
                  {confirmClear ? 'Confirmar' : 'Limpar tudo'}
                </button>
              </div>
            </div>

            {loadingFragments && <p style={{ fontSize: 13, color: T.text4 }}>Carregando…</p>}
            {!loadingFragments && fragments.length === 0 && (
              <div style={{ textAlign: 'center', padding: '60px 0', color: T.text4 }}>
                <div style={{ fontSize: 44, marginBottom: 12, opacity: 0.5 }}>🧩</div>
                <p style={{ fontSize: 13 }}>Nenhum fragmento ainda. Vá para Aprender!</p>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {fragments.slice(0, 50).map(f => (
                <div key={f.id} style={{ ...card, padding: '14px 16px' }}>
                  <p style={{ fontSize: 13, color: 'rgba(248,248,252,0.82)', lineHeight: 1.6, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' as const }}>{f.text}</p>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 12 }}>
                    <div style={{ display: 'flex', gap: 14, fontSize: 11, color: T.text4 }}>
                      <span style={{ color: T.gold }}>📌 {f.source}</span>
                      <span>{new Date(f.createdAt).toLocaleDateString('pt-BR')}</span>
                      <span style={{ textTransform: 'capitalize' }}>{f.sourceType}</span>
                    </div>
                    <button onClick={() => handleDeleteFragment(f.id)} disabled={deletingId === f.id} style={{ fontSize: 12, padding: '4px 10px', borderRadius: 8, border: `1px solid rgba(248,113,113,0.22)`, color: 'rgba(248,113,113,0.65)', background: 'transparent', cursor: 'pointer', flexShrink: 0, fontFamily: 'inherit', opacity: deletingId === f.id ? 0.4 : 1, transition: 'all 0.2s' }}>
                      {deletingId === f.id ? '…' : '🗑'}
                    </button>
                  </div>
                </div>
              ))}
              {fragments.length > 50 && <p style={{ fontSize: 12, color: T.text4, textAlign: 'center' }}>Mostrando 50 de {fragments.length}.</p>}
            </div>
          </div>
        )}

        {/* ══ GRAFO ══════════════════════════════════════════════════════ */}
        {tab === 'grafo' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 600, color: T.text, letterSpacing: '-0.02em' }}>Grafo de Tópicos</h2>
              <p style={{ fontSize: 12, color: T.text4, marginTop: 4 }}>Cada nó é um tópico. As arestas ligam tópicos que aparecem juntos.</p>
            </div>
            <div style={{ ...card, overflow: 'hidden', minHeight: 480 }}>
              <TopicGraph />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, fontSize: 12, color: T.text4 }}>
              <span>● Tamanho = fragmentos</span>
              <span>● Espessura = força da co-ocorrência</span>
              <span>● Partículas = conexão ativa</span>
            </div>
          </div>
        )}

        {/* ══ CONFIG ═════════════════════════════════════════════════════ */}
        {tab === 'config' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 40 }}>

            {/* Perfil */}
            {currentUser && (
              <Card style={{ padding: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
                  <div style={{ width: 48, height: 48, borderRadius: 14, background: 'linear-gradient(135deg, #D9A441, #F2C879)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 700, color: '#080612', flexShrink: 0 }}>
                    {currentUser.name.charAt(0).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontWeight: 600, fontSize: 14, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{currentUser.name}</p>
                    <p style={{ fontSize: 12, color: T.text3, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{currentUser.email}</p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: currentUser.plan === 'pro' ? 'rgba(217,164,65,0.14)' : 'rgba(255,255,255,0.07)', border: `1px solid ${currentUser.plan === 'pro' ? 'rgba(217,164,65,0.30)' : T.border}`, color: currentUser.plan === 'pro' ? T.gold : T.text3 }}>{currentUser.plan === 'pro' ? 'PRO' : 'FREE'}</span>
                      <span style={{ fontSize: 11, color: T.text4 }}>{fragmentLimit !== null ? `${fragmentCount ?? 0} / ${fragmentLimit} fragmentos` : `${fragmentCount ?? 0} fragmentos (ilimitado)`}</span>
                    </div>
                  </div>
                </div>

                {fragmentLimit !== null && fragmentCount !== null && (
                  <div style={{ height: 4, borderRadius: 4, background: T.border, marginBottom: 20, overflow: 'hidden' }}>
                    <div style={{ height: '100%', borderRadius: 4, width: `${Math.min((fragmentCount / fragmentLimit) * 100, 100)}%`, background: 'linear-gradient(90deg, #D9A441, #F2C879)', transition: 'width 0.5s' }} />
                  </div>
                )}

                <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 500, color: T.text3, marginBottom: 6 }}>Nome de exibição</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Input type="text" value={profileName} onChange={e => setProfileName(e.target.value)} style={{ padding: '9px 14px' }} />
                      <BtnGold onClick={handleSaveName} disabled={profileSaving || profileName === currentUser.name || !profileName.trim()} style={{ padding: '9px 18px', fontSize: 13 }}>
                        {profileSaving ? '…' : 'Salvar'}
                      </BtnGold>
                    </div>
                    {profileMsg && <p style={{ fontSize: 12, marginTop: 6, color: profileMsg.type === 'success' ? T.success : T.danger }}>{profileMsg.text}</p>}
                  </div>

                  <button onClick={() => { setShowPasswordForm(v => !v); setPwMsg(null) }} style={{ textAlign: 'left', fontSize: 13, fontWeight: 500, color: T.gold, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}>
                    {showPasswordForm ? '▲ Fechar' : '🔑 Alterar senha'}
                  </button>

                  {showPasswordForm && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {(['Senha atual', 'Nova senha (mín. 8 caracteres)', 'Confirmar nova senha'] as const).map((lbl, i) => (
                        <Input key={i} type="password" placeholder={lbl} value={i === 0 ? currentPw : i === 1 ? newPw : confirmPw} onChange={e => i === 0 ? setCurrentPw(e.target.value) : i === 1 ? setNewPw(e.target.value) : setConfirmPw(e.target.value)} style={{ padding: '9px 14px' }} />
                      ))}
                      {pwMsg && <p style={{ fontSize: 12, color: pwMsg.type === 'success' ? T.success : T.danger }}>{pwMsg.text}</p>}
                      <BtnGold onClick={handleChangePassword} disabled={pwSaving || !currentPw || !newPw || !confirmPw}>{pwSaving ? 'Salvando…' : 'Alterar senha'}</BtnGold>
                    </div>
                  )}
                </div>

                <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 16, marginTop: 4 }}>
                  <BtnOutline onClick={handleLogout} style={{ width: '100%', textAlign: 'center', borderColor: 'rgba(248,113,113,0.25)', color: 'rgba(248,113,113,0.70)' }}>
                    🔒 Sair da conta
                  </BtnOutline>
                </div>
              </Card>
            )}

            {currentUser && <SessionsPanel version={sessionsVersion} />}

            {/* Usuários */}
            <Card style={{ overflow: 'hidden' }}>
              <button
                onClick={() => setUsersSectionOpen(v => !v)}
                style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 24, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', borderBottom: usersSectionOpen ? `1px solid ${T.border}` : 'none' }}
              >
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 600, color: T.text }}>Gerenciamento de usuários</h3>
                  <p style={{ fontSize: 12, color: T.text3, marginTop: 4 }}>{currentUser?.role === 'admin' ? 'Permita, ajuste perfil e redefina senhas.' : 'Somente administradores têm acesso.'}</p>
                </div>
                <span style={{ color: T.text4, fontSize: 18 }}>{usersSectionOpen ? '▾' : '▸'}</span>
              </button>

              {usersSectionOpen && (
                <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {currentUser?.role !== 'admin' ? (
                    <p style={{ fontSize: 13, color: T.text3 }}>Sua conta não tem permissão de administração.</p>
                  ) : (
                    <>
                      <RegistrationSetting />
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                        <p style={{ fontSize: 12, color: T.text3 }}>Gerencie usuários sem sair desta página.</p>
                        <BtnOutline onClick={loadManagedUsers} disabled={usersLoading} style={{ fontSize: 12, padding: '7px 14px' }}>{usersLoading ? 'Atualizando…' : 'Atualizar'}</BtnOutline>
                      </div>
                      {usersMsg && <p style={{ fontSize: 13, color: usersMsg.type === 'success' ? T.success : T.danger }}>{usersMsg.text}</p>}
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                          <thead>
                            <tr style={{ borderBottom: `1px solid ${T.border}` }}>
                              {['Nome', 'Email', 'Perfil', 'Plano', 'Status', 'Ações'].map(h => (
                                <th key={h} style={{ textAlign: 'left', padding: '10px 12px 10px 0', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: T.text4 }}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {managedUsers.map(user => (
                              <tr key={user.id} style={{ borderBottom: `1px solid rgba(255,255,255,0.05)` }}>
                                <td style={{ padding: '12px 12px 12px 0', fontWeight: 600, color: T.text }}>{user.name}</td>
                                <td style={{ padding: '12px 12px 12px 0', color: T.text3, fontSize: 12 }}>{user.email}</td>
                                <td style={{ padding: '12px 12px 12px 0' }}>
                                  <select value={user.role} onChange={e => updateManagedUser(user.id, { role: e.target.value }, 'Perfil atualizado.')} disabled={userActionId === user.id || user.id === currentUser?.id}
                                    style={{ background: 'rgba(13,10,36,0.70)', border: `1px solid ${T.border2}`, borderRadius: 8, padding: '5px 8px', color: T.text, fontFamily: 'inherit', fontSize: 12, cursor: 'pointer', opacity: (userActionId === user.id || user.id === currentUser?.id) ? 0.5 : 1 }}>
                                    <option value="admin">Admin</option>
                                    <option value="user">Usuário</option>
                                  </select>
                                </td>
                                <td style={{ padding: '12px 12px 12px 0' }}>
                                  <select value={user.plan} onChange={e => updateManagedUser(user.id, { plan: e.target.value }, 'Plano atualizado.')} disabled={userActionId === user.id}
                                    style={{ background: 'rgba(13,10,36,0.70)', border: `1px solid ${T.border2}`, borderRadius: 8, padding: '5px 8px', color: T.text, fontFamily: 'inherit', fontSize: 12, cursor: 'pointer', opacity: userActionId === user.id ? 0.5 : 1 }}>
                                    <option value="free">Free</option>
                                    <option value="pro">Pro</option>
                                  </select>
                                </td>
                                <td style={{ padding: '12px 12px 12px 0' }}>
                                  <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 20, background: user.status === 'active' ? 'rgba(62,207,142,0.12)' : user.status === 'pending' ? 'rgba(242,200,121,0.12)' : 'rgba(255,255,255,0.07)', border: `1px solid ${user.status === 'active' ? 'rgba(62,207,142,0.25)' : user.status === 'pending' ? 'rgba(242,200,121,0.25)' : T.border}`, color: user.status === 'active' ? T.success : user.status === 'pending' ? T.goldL : T.text3 }}>
                                    {user.status === 'active' ? 'Ativo' : user.status === 'pending' ? 'Aguardando' : 'Desativado'}
                                  </span>
                                </td>
                                <td style={{ padding: '12px 0 12px 0' }}>
                                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                    {user.status === 'pending' && <BtnGold onClick={() => updateManagedUser(user.id, { status: 'active' }, 'Usuário permitido.')} disabled={userActionId === user.id} style={{ fontSize: 11, padding: '5px 12px' }}>Permitir</BtnGold>}
                                    {user.status !== 'disabled' && user.id !== currentUser?.id && <BtnOutline onClick={() => updateManagedUser(user.id, { status: 'disabled' }, 'Usuário desativado.')} disabled={userActionId === user.id} style={{ fontSize: 11, padding: '4px 10px', borderColor: 'rgba(248,113,113,0.25)', color: 'rgba(248,113,113,0.70)' }}>Desativar</BtnOutline>}
                                    {user.status === 'disabled' && <BtnOutline onClick={() => updateManagedUser(user.id, { status: 'active' }, 'Usuário reativado.')} disabled={userActionId === user.id} style={{ fontSize: 11, padding: '4px 10px' }}>Reativar</BtnOutline>}
                                    <BtnOutline gold onClick={() => resetManagedUserPassword(user)} disabled={userActionId === user.id} style={{ fontSize: 11, padding: '4px 10px' }}>Senha</BtnOutline>
                                    {user.id !== currentUser?.id && user.status === 'active' && <BtnOutline onClick={() => { if (window.confirm(`Encerrar todas as sessões de ${user.name}? A pessoa precisará entrar de novo.`)) updateManagedUser(user.id, { revokeSessions: true }, 'Sessões encerradas.') }} disabled={userActionId === user.id} style={{ fontSize: 11, padding: '4px 10px' }}>Encerrar sessões</BtnOutline>}
                                    {user.id !== currentUser?.id && <BtnOutline onClick={() => deleteManagedUser(user)} disabled={userActionId === user.id} style={{ fontSize: 11, padding: '4px 10px', borderColor: 'rgba(248,113,113,0.25)', color: 'rgba(248,113,113,0.70)' }}>Excluir</BtnOutline>}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {!usersLoading && managedUsers.length === 0 && <p style={{ padding: '32px 0', textAlign: 'center', fontSize: 13, color: T.text4 }}>Nenhum usuário encontrado.</p>}
                      </div>
                    </>
                  )}
                </div>
              )}
            </Card>

            {/* Chaves de API — só para admin */}
            {currentUser?.role === 'admin' && <AiSettingsPanel onSaved={loadAiProviders} />}
            {currentUser?.role === 'admin' && <EmbeddingIndexPanel />}

            {/* Sobre */}
            <Card style={{ padding: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="Second Brain"
                  style={{ width: 56, height: 56, borderRadius: '50%', flexShrink: 0, display: 'block' }}
                />
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 600, color: T.text }}>Second Brain</h3>
                  <p style={{ fontSize: 12, color: T.text4, marginTop: 2 }}>v1.0.0 · Base de Conhecimento com IA</p>
                </div>
              </div>
              <p style={{ fontSize: 13, lineHeight: 1.7, color: T.text3 }}>
                Uma mente artificial pessoal que aprende o que você ensina e lembra tudo quando você perguntar.
                Ensine com texto, voz, arquivos, URLs, YouTube ou áudios.
                O sistema fragmenta, vetoriza e conecta semanticamente.
              </p>
              <div style={{ borderTop: `1px solid ${T.border}`, marginTop: 16, paddingTop: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 12 }}>
                <div><span style={{ color: T.text4 }}>Versão</span><p style={{ color: T.text2, marginTop: 2 }}>1.0.0</p></div>
                <div><span style={{ color: T.text4 }}>Fragmentos</span><p style={{ color: T.text2, marginTop: 2 }}>{fragmentCount ?? '—'} armazenados</p></div>
              </div>
              <p style={{ textAlign: 'center', fontSize: 11, color: 'rgba(248,248,252,0.25)', marginTop: 16, paddingTop: 16, borderTop: `1px solid ${T.border}` }}>
                © 2026 <span style={{ color: 'rgba(248,248,252,0.40)' }}>HEXAGON TECNOLOGIA</span>. Todos os direitos reservados.
              </p>
            </Card>

          </div>
        )}
      </main>
    </div>
  )
}
