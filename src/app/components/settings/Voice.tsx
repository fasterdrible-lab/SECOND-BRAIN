'use client'

import { PRESENTATION } from '@/lib/assistantName'
import { useCallback, useEffect, useState } from 'react'
import { api, errorText } from '../api'
import { Alert, Badge, Button, ErrorState, Message, PasswordField, SkeletonList, TextField, useFeedback, type Msg } from '../ui'
import { getVoiceChoice, retryCloudVoice, setVoiceChoice, useSpeech, type VoiceChoice } from '../useSpeech'
import { Section } from './Section'

// ── Escolha de cada pessoa (Meu assistente SB) ───────────────────────
const OPTIONS: { id: VoiceChoice; title: string; text: string }[] = [
  { id: 'natural', title: 'Aoede (mais natural)', text: 'Precisa de internet. O texto que o SB lê em voz alta é enviado ao Google para virar áudio. O Second Brain não guarda esse áudio.' },
  { id: 'aparelho', title: 'Voz do aparelho', text: 'O texto não é enviado ao Google. A qualidade depende das vozes instaladas no celular ou computador.' },
]

export function VoiceChoicePanel() {
  const speech = useSpeech()
  const [choice, setChoice] = useState<VoiceChoice>('natural')
  const [ready, setReady] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    setChoice(getVoiceChoice())
    api<{ ready: boolean }>('/api/voice/speak').then((d) => setReady(d.ready)).catch((e) => setError(errorText(e)))
  }, [])
  const example = () => {
    if (speech.speaking) { speech.stop(); return }
    retryCloudVoice()
    speech.speak('exemplo', `${PRESENTATION} É assim que eu vou ler as suas respostas.`)
  }
  const pick = (v: VoiceChoice) => { speech.stop(); setChoice(v); setVoiceChoice(v) }

  return (
    <Section label="Voz do SB" title="Voz do SB" text="Como o SB lê as respostas em voz alta. A escolha vale para este aparelho.">
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Voz das respostas</legend>
        {OPTIONS.map((o) => (
          <label key={o.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 ${choice === o.id ? 'border-gold/60 bg-gold/5' : 'border-line'}`}>
            <input type="radio" name="voz" value={o.id} checked={choice === o.id} onChange={() => pick(o.id)} className="mt-1 accent-[#F5B942]" />
            <span><span className="block text-sm font-semibold">{o.title}</span><span className="mt-0.5 block text-[13px] leading-relaxed text-muted">{o.text}</span></span>
          </label>
        ))}
      </fieldset>
      {choice === 'natural' && ready === false && <Alert tone="warning" className="mt-3">A voz natural ainda não foi configurada pelo administrador. Até lá, vale a voz do aparelho.</Alert>}
      {error && <Alert tone="error" className="mt-3">{error}</Alert>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button small icon={speech.speaking ? 'stop' : 'volume'} onClick={example}>{speech.speaking ? 'Parar' : 'Ouvir exemplo'}</Button>
        {speech.speaking && speech.fallback && <span role="status" className="text-[13px] text-muted">Tocando com a voz do aparelho.</span>}
      </div>
    </Section>
  )
}

// ── Chave e limite (administrador) ───────────────────────────────────
type Settings = { encryptionReady: boolean; keyHint: string | null; unreadable: boolean; monthlyLimit: number; maxMonthlyLimit: number; usedThisMonth: number }
const URL_ADMIN = '/api/admin/voice'
const n = (v: number) => v.toLocaleString('pt-BR')

export function CloudVoicePanel() {
  const { confirm } = useFeedback()
  const [s, setS] = useState<Settings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState<'save' | 'test' | null>(null)
  const [key, setKey] = useState('')
  const [limit, setLimit] = useState('')
  const apply = (d: Settings) => { setS(d); setLimit(String(d.monthlyLimit)) }
  const load = useCallback(() => { setError(null); api<Settings>(URL_ADMIN).then(apply).catch((e) => setError(errorText(e))) }, [])
  useEffect(() => { load() }, [load])

  const save = async (json: unknown, ok: string) => {
    setBusy('save'); setMsg(null)
    try { apply(await api<Settings>(URL_ADMIN, { method: 'PUT', json })); setKey(''); retryCloudVoice(); setMsg({ type: 'success', text: ok }) }
    catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setBusy(null)
  }
  const test = async () => {
    setBusy('test'); setMsg(null)
    try {
      const res = await fetch(URL_ADMIN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(key.trim() ? { apiKey: key.trim() } : {}) })
      if (!res.ok) throw new Error((await res.json().catch(() => null) as { error?: string } | null)?.error ?? `O servidor respondeu com erro (${res.status}).`)
      const url = URL.createObjectURL(await res.blob())
      setMsg({ type: 'success', text: 'Chave aceita: o Google gerou a voz.' })
      const a = new Audio(url)
      a.onended = () => URL.revokeObjectURL(url)
      await a.play().catch(() => setMsg({ type: 'success', text: 'Chave aceita, mas o navegador não deixou tocar o áudio.' }))
    } catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setBusy(null)
  }
  const remove = async () => {
    if (await confirm({ title: 'Remover a chave da voz?', text: 'O SB volta a usar a voz do aparelho para todos.', confirmLabel: 'Remover', danger: true })) await save({ apiKey: null }, 'Chave removida.')
  }

  if (!s) return error ? <ErrorState text={error} onRetry={load} /> : <SkeletonList rows={1} label="Carregando voz" />
  const typed = key.trim(), num = Number(limit), limitOk = /^\d+$/.test(limit) && num <= s.maxMonthlyLimit
  const changed = !!typed || (limitOk && num !== s.monthlyLimit)
  return (
    <Section label="Voz natural (Google)" title="Voz natural (Google)" text="Chave de API da Cloud Text-to-Speech, usada para a voz Aoede ler as respostas.">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={s.keyHint ? 'gold' : 'danger'}>{s.keyHint ? 'Chave salva pelo admin' : 'Sem chave'}</Badge>
          {s.keyHint && <span className="font-mono text-xs text-muted">{s.keyHint}</span>}
        </div>
        {s.unreadable && <p className="text-[13px] text-danger-text">Há uma chave salva que o servidor não consegue decifrar. Salve a chave de novo.</p>}
        <PasswordField label={s.keyHint ? 'Nova chave do Google (substitui a atual)' : 'Chave do Google'} autoComplete="off" spellCheck={false} placeholder="Cole a chave aqui" value={key} onChange={(e) => setKey(e.target.value)} />
        <TextField label="Limite de caracteres por mês" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value.trim())} />
        <p className="text-[13px] leading-relaxed text-muted">Usados neste mês: {n(s.usedThisMonth)} de {n(s.monthlyLimit)}. Ao chegar no limite, vale a voz do aparelho até o mês virar. Máximo: {n(s.maxMonthlyLimit)}.</p>
        {!limitOk && <p role="alert" className="text-[13px] text-danger-text">Use um número de 0 a {n(s.maxMonthlyLimit)}.</p>}
        <div className="flex flex-wrap gap-2">
          <Button small icon="volume" loading={busy === 'test'} disabled={busy !== null || (!typed && !s.keyHint)} onClick={test}>{typed ? 'Testar chave digitada' : 'Testar voz'}</Button>
          <Button small variant="primary" loading={busy === 'save'} disabled={busy !== null || !changed || !limitOk || (!!typed && !s.encryptionReady)}
            onClick={() => save({ ...(typed ? { apiKey: typed } : {}), monthlyLimit: num }, 'Voz natural atualizada.')}>Salvar voz</Button>
          {s.keyHint && <Button small variant="danger" disabled={busy !== null} onClick={remove}>Remover chave da voz</Button>}
        </div>
        <Message msg={msg} />
      </div>
    </Section>
  )
}
