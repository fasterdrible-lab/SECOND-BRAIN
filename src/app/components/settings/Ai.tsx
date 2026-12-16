'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, errorText } from '../api'
import type { AiProviderId } from '../types'
import { Alert, Badge, Button, ErrorState, Message, PasswordField, SkeletonList, TextField, useFeedback, type Msg } from '../ui'
import { Section } from './Section'

// ── Índice de busca ──────────────────────────────────────────────────
type EmbeddingStatus = { provider: string; model: string; indexable: boolean; total?: number; indexed?: number }

export function EmbeddingIndexPanel() {
  const [status, setStatus] = useState<EmbeddingStatus | null>(null)
  const [running, setRunning] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  useEffect(() => { api<EmbeddingStatus>('/api/admin/embeddings').then(setStatus).catch((e) => setMsg({ type: 'error', text: errorText(e) })) }, [])

  const run = async () => {
    setRunning(true); setMsg(null)
    try {
      for (let guard = 0; guard < 1000; guard++) {
        const d = await api<{ indexed?: number; total?: number; done?: number; remaining?: number }>('/api/admin/embeddings', { method: 'POST' })
        setStatus((s) => s && { ...s, total: d.total, indexed: d.done })
        if (!d.remaining) { setMsg({ type: 'success', text: 'Todos os fragmentos estão indexados.' }); break }
        if (!d.indexed) { setMsg({ type: 'error', text: `${d.remaining} fragmento(s) não puderam ser indexados.` }); break }
      }
    } catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setRunning(false)
  }
  const pending = status?.indexable ? (status.total ?? 0) - (status.indexed ?? 0) : 0

  return (
    <Section title="Índice de busca" label="Índice de busca semântica">
      {!status && !msg && <div role="status" aria-label="Carregando índice" className="sb-skeleton h-6" />}
      {status && (
        <p className="break-words text-[13px] leading-relaxed text-muted">
          Modelo de vetores: <code className="text-soft">{status.model}</code>
          {status.indexable
            ? <> · {status.indexed} de {status.total} fragmentos indexados</>
            : <> · indexação manual só com vetores locais (EMBEDDING_PROVIDER=ollama)</>}
        </p>
      )}
      {pending > 0 && <Button small variant="primary" className="mt-3" loading={running} onClick={run}>{running ? 'Indexando…' : `Indexar ${pending} pendente(s)`}</Button>}
      <Message msg={msg} className="mt-3" />
    </Section>
  )
}

// ── Chaves de API ────────────────────────────────────────────────────
type Provider = { id: AiProviderId; label: string; source: 'admin' | 'env' | 'none'; keyHint: string | null; unreadable: boolean; model: string; defaultModel: string }
type Settings = { encryptionReady: boolean; defaultProvider: AiProviderId; preferredProvider: AiProviderId | null; providers: Provider[] }
const SOURCE = { admin: ['gold', 'Chave salva pelo admin'], env: ['info', 'Chave do servidor (.env)'], none: ['danger', 'Sem chave'] } as const
const URL = '/api/admin/ai-settings'

export function AiSettingsPanel({ onSaved }: { onSaved: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [preferred, setPreferred] = useState('')

  const apply = (d: Settings) => { setSettings(d); setPreferred(d.preferredProvider ?? '') }
  const load = useCallback(() => { setError(null); api<Settings>(URL).then(apply).catch((e) => setError(errorText(e))) }, [])
  useEffect(() => { load() }, [load])

  const save = async (json: unknown, ok: string, id: string) => {
    setBusy(id); setMsg(null)
    try {
      const d = await api<{ settings?: Settings }>(URL, { method: 'PUT', json })
      if (d.settings) apply(d.settings)
      setMsg({ type: 'success', text: ok }); onSaved(); return true
    } catch (e) { setMsg({ type: 'error', text: errorText(e) }); return false }
    finally { setBusy(null) }
  }

  if (!settings) return error ? <ErrorState text={error} onRetry={load} /> : <SkeletonList rows={3} label="Carregando provedores" />
  return (
    <div className="flex flex-col gap-5">
      <Message msg={msg} />
      {!settings.encryptionReady && (
        <Alert tone="warning">
          O servidor não tem <code>AI_SETTINGS_KEY</code> configurada, então não é possível guardar chaves com segurança.
          Ainda dá para testar chaves e trocar modelo e provedor principal.
        </Alert>
      )}
      <div>
        <label className="mb-1.5 block text-[13px] font-medium text-soft" htmlFor="ai-preferred">Provedor principal</label>
        <div className="flex gap-2">
          <select id="ai-preferred" className="sb-field min-w-0" value={preferred} onChange={(e) => setPreferred(e.target.value)}>
            <option value="">Automático (DeepSeek, depois OpenAI, depois Groq)</option>
            {settings.providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <Button variant="primary" loading={busy === 'preferred'} disabled={busy !== null || preferred === (settings.preferredProvider ?? '')} onClick={() => save({ defaultProvider: preferred || null }, 'Provedor principal atualizado.', 'preferred')}>Salvar</Button>
        </div>
        <p className="mt-2 text-[13px] text-muted">Em uso agora: {settings.providers.find((p) => p.id === settings.defaultProvider)?.label}. Um provedor sem chave nunca é escolhido.</p>
      </div>
      {settings.providers.map((p) => <ProviderForm key={p.id} p={p} busy={busy} encryptionReady={settings.encryptionReady} save={save} onMessage={setMsg} />)}
      <p className="text-[13px] leading-relaxed text-muted">As chaves ficam criptografadas no banco e nunca são mostradas inteiras. As do Groq e da OpenAI também servem para transcrever áudio; a da OpenAI, para a busca por significado.</p>
    </div>
  )
}

function ProviderForm({ p, busy, encryptionReady, save, onMessage }: {
  p: Provider; busy: string | null; encryptionReady: boolean
  save: (json: unknown, ok: string, id: string) => Promise<boolean>; onMessage: (m: Msg) => void
}) {
  const { confirm } = useFeedback()
  const custom = p.model === p.defaultModel ? '' : p.model
  const [key, setKey] = useState('')
  const [model, setModel] = useState(custom)
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<Msg>(null)
  const typed = key.trim()
  const [tone, label] = SOURCE[p.source]

  const submit = async () => {
    const entry: Record<string, string | null> = {}
    if (typed) entry.apiKey = typed
    if (model.trim() !== custom) entry.model = model.trim() || null
    if (!Object.keys(entry).length) { onMessage({ type: 'error', text: `Nada para salvar em ${p.label}.` }); return }
    if (await save({ providers: { [p.id]: entry } }, `${p.label} atualizado.`, p.id)) setKey('')
  }
  const remove = async () => {
    if (!await confirm({ title: `Remover a chave de ${p.label}?`, text: 'A chave salva pelo admin é apagada. Se houver uma no .env do servidor, ela volta a valer.', confirmLabel: 'Remover', danger: true })) return
    await save({ providers: { [p.id]: { apiKey: null } } }, `Chave de ${p.label} removida.`, p.id)
  }
  const test = async () => {
    setTesting(true); setResult(null)
    try {
      const d = await api<{ ok?: boolean; message?: string }>(`${URL}/test`, { method: 'POST', json: typed ? { provider: p.id, apiKey: typed } : { provider: p.id } })
      setResult({ type: d.ok ? 'success' : 'error', text: d.message ?? (d.ok ? 'Chave válida.' : 'Falha no teste') })
    } catch (e) { setResult({ type: 'error', text: errorText(e) }) }
    setTesting(false)
  }

  const off = busy !== null || testing
  return (
    <section aria-label={`Configuração ${p.label}`} className="flex flex-col gap-3 border-t border-line pt-5">
      <div className="flex flex-wrap items-center gap-2.5">
        <h3 className="text-sm font-semibold">{p.label}</h3>
        <Badge tone={tone}>{label}</Badge>
        {p.keyHint && <span className="font-mono text-xs text-muted">{p.keyHint}</span>}
      </div>
      {p.unreadable && <p className="text-[13px] text-danger-text">Há uma chave salva que o servidor não consegue decifrar (AI_SETTINGS_KEY mudou). Salve a chave de novo.</p>}
      <PasswordField label={p.source === 'none' ? 'Chave de API' : 'Nova chave de API (substitui a atual)'} autoComplete="off" spellCheck={false} placeholder="sk-…" value={key} onChange={(e) => setKey(e.target.value)} />
      <TextField label="Modelo" spellCheck={false} placeholder={`${p.defaultModel} (padrão)`} value={model} onChange={(e) => setModel(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <Button small loading={testing} disabled={off || (!typed && p.source === 'none')} onClick={test}>{testing ? 'Testando…' : typed ? 'Testar chave digitada' : 'Testar chave atual'}</Button>
        <Button small variant="primary" loading={busy === p.id} disabled={off || (!!typed && !encryptionReady)} onClick={submit}>Salvar</Button>
        {p.source === 'admin' && <Button small variant="danger" disabled={off} onClick={remove}>Remover chave salva</Button>}
      </div>
      <Message msg={result} />
    </section>
  )
}
