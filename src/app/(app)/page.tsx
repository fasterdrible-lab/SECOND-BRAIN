'use client'

import { DOCUMENT_ACCEPT } from '@/lib/uploadFormats'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { recentActivity, suggestions, summarizeMemory, timeAgo, type Activity } from '@/lib/memorySummary'
import { useApp, useConversation, useLearn } from '../components/AppContext'
import { Emblem, Mascot, SbAvatar, SbName } from '../components/Brand'
import { Icon, type IconName } from '../components/icons'
import { NeuralLines } from '../components/NeuralLines'
import { Philosophy } from '../components/Philosophy'
import { api, errorText } from '../components/api'
import type { AnswerSource } from '../components/types'
import { Alert, Button, Card, IconButton, Thinking, useFeedback } from '../components/ui'
import { useSpeech } from '../components/useSpeech'
import { BROWSER_NOTE, useVoiceCapture } from '../components/useVoiceCapture'
import { VoiceMode, type VoiceStage } from '../components/VoiceMode'

type Speech = ReturnType<typeof useSpeech>

export default function AskPage() {
  const chat = useConversation()
  const voice = useVoice()
  const talking = chat.messages.length > 0
  return (
    <div className="grid flex-1 gap-8 xl:grid-cols-[minmax(0,1fr)_280px]">
      <section className="flex min-w-0 flex-col" aria-label="Perguntar ao SB">
        {talking ? <Thread speech={voice.speech} /> : <Welcome />}
        <AskBox onVoice={voice.open} speech={voice.speech} />
        {voice.dialog}
        {!talking && <Suggestions />}
      </section>
      <aside className="flex flex-col gap-4" aria-label="Resumo"><MemoryCard /><ActivityCard /></aside>
    </div>
  )
}

/**
 * Conversa por voz (Tarefa 12.3): fala → transcrição (Groq) → conferência de 3 s → pergunta →
 * resposta lida em voz alta. `/?voz=1` já abre escutando (atalho "Falar com o SB" do aplicativo).
 */
function useVoice() {
  const chat = useConversation()
  const { user, providers } = useApp()
  const { toast } = useFeedback()
  const speech = useSpeech()
  const { stop: stopSpeaking, speak, prime } = speech
  const [stage, setStage] = useState<VoiceStage | null>(null)
  const [heard, setHeard] = useState('')
  const capture = useVoiceCapture({
    onText: useCallback((t: string) => { setHeard(t); setStage('review') }, []),
    onError: useCallback((m: string) => { setStage(null); toast('error', m) }, [toast]),
  })
  const { start, finish, cancel } = capture
  // Se a transcrição falhar e o navegador assumir, a tela volta a "Ouvindo…".
  useEffect(() => { if (capture.phase !== 'idle') setStage((s) => s && (capture.phase === 'transcribing' ? 'transcribing' : 'listening')) }, [capture.phase])

  const noAi = !!providers.data && !providers.data.some((p) => p.configured)
  const open = useCallback(() => {
    if (noAi) { toast('info', 'Nenhuma IA configurada: ainda não é possível perguntar.'); return }
    stopSpeaking(); prime(); setHeard(''); setStage('listening'); void start()
  }, [noAi, stopSpeaking, prime, start, toast])

  // Pergunta feita por voz: quando a resposta termina, a tela fecha e o SB lê a resposta.
  const waiting = useRef(false)
  const { ask } = chat
  const send = useCallback((text: string) => { setStage('answering'); waiting.current = true; ask(text) }, [ask])
  const wasBusy = useRef(false)
  useEffect(() => {
    const was = wasBusy.current
    wasBusy.current = chat.busy
    if (!waiting.current || chat.busy || !was) return
    waiting.current = false
    setStage(null)
    const last = chat.messages.at(-1)
    if (!chat.failure && !chat.stopped && last?.role === 'assistant' && last.content.trim()) speak(last.id, last.content)
  }, [chat.busy, chat.messages, chat.failure, chat.stopped, speak])

  const close = useCallback(() => { cancel(); waiting.current = false; setStage(null) }, [cancel])

  // Atalho: /?voz=1 abre escutando assim que se sabe se há IA configurada.
  const auto = useRef(false)
  useEffect(() => {
    if (auto.current || (!providers.data && !providers.error)) return
    if (new URLSearchParams(window.location.search).get('voz') !== '1') return
    auto.current = true
    window.history.replaceState(null, '', window.location.pathname)
    open()
  }, [providers.data, providers.error, open])

  const name = user.data?.name.trim().split(/\s+/)[0]
  const dialog = stage && <VoiceMode stage={stage} level={capture.level} name={name} note={capture.viaBrowser ? BROWSER_NOTE : undefined} transcript={heard} generating={chat.streaming} onFinish={finish} onSend={send} onClose={close} />
  return { open, speech, dialog }
}

function Welcome() {
  const { user } = useApp()
  const first = user.data?.name.trim().split(/\s+/)[0]
  return (
    <div className="relative flex flex-col items-center pb-6 text-center">
      <NeuralLines className="pointer-events-none absolute right-0 top-0 h-40 w-full opacity-90 [mask-image:linear-gradient(90deg,transparent_15%,black_60%,transparent)]" />
      <div className="relative hidden items-center gap-4 md:flex">
        <Mascot className="h-[104px] w-[104px] drop-shadow-[0_0_22px_rgb(56_189_248/0.25)] md:h-32 md:w-32" />
        <SbName />
      </div>
      <h1 className="relative mt-2 text-[23px] md:mt-3 font-bold leading-snug md:text-[30px]">
        {first ? `Olá, ${first}! ` : 'Olá! '}<span className="font-normal italic">Eu sou SB, seu segundo cérebro.</span>
      </h1>
      <p className="relative mt-1 text-[17px] text-soft md:text-xl">O que vamos aprender ou recordar hoje?</p>
      {/* No celular, o mockup 5 traz o logo grande no lugar do robô. */}
      <Emblem size={170} className="relative mt-5 md:hidden" />
      <div className="relative mt-7 w-full max-w-2xl px-6 py-5 md:px-10">
        <GoldArc className="absolute inset-x-0 top-0 h-5 w-full" />
        <Philosophy className="text-[17px] !text-ink md:text-xl" />
        <GoldArc className="absolute inset-x-0 bottom-0 h-5 w-full rotate-180" />
      </div>
    </div>
  )
}

/** Filete dourado curvo que emoldura a frase. */
function GoldArc({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 600 20" preserveAspectRatio="none" aria-hidden="true" className={className}>
      <defs><linearGradient id="arco" x1="0" x2="1"><stop offset="0" stopColor="#F5B942" stopOpacity="0" /><stop offset=".08" stopColor="#F5B942" /><stop offset=".5" stopColor="#FFD778" stopOpacity=".55" /><stop offset=".92" stopColor="#F5B942" /><stop offset="1" stopColor="#F5B942" stopOpacity="0" /></linearGradient></defs>
      <path d="M0 18C20 6 40 4 80 4H520C560 4 580 6 600 18" fill="none" stroke="url(#arco)" strokeWidth="1.600" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Thread({ speech }: { speech: Speech }) {
  const chat = useConversation()
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [chat.messages, chat.busy, chat.failure])
  return (
    <div className="flex flex-1 flex-col gap-4 pb-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Conversa com o SB</h1>
        <Button small icon="plus" onClick={chat.clear}>Nova conversa</Button>
      </div>
      {chat.messages.map((m) => m.role === 'user'
        ? <div key={m.id} className="max-w-[85%] self-end"><div className="sb-bubble whitespace-pre-wrap break-words px-4 py-3 text-[15px]">{m.content}</div><Time at={m.createdAt} /></div>
        : <div key={m.id} className="flex max-w-full items-start gap-3 self-start md:max-w-[92%]"><SbAvatar /><div className="min-w-0"><Card className="px-4 py-3.5"><div className="sb-prose"><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown></div></Card>
            <Answer id={m.id} text={m.content} annotations={m.annotations} done={!(chat.busy && m === chat.messages.at(-1))} speech={speech} at={m.createdAt} />
            </div></div>)}
      {chat.busy && !chat.streaming && <div className="flex items-center gap-3"><SbAvatar /><Thinking label="Buscando na sua memória…" /></div>}
      {chat.stopped && !chat.busy && <p role="status" className="text-sm text-muted">Resposta interrompida.</p>}
      <Failure />
      <div ref={end} className="scroll-mb-40" />
    </div>
  )
}

const SOURCE_ICON: Record<string, IconName> = { text: 'text', file: 'file', url: 'link', voice: 'audio' }
type Meta = { conversationId: string; sources: AnswerSource[] }
const metaOf = (annotations: unknown[] | undefined): Meta | null => {
  const a = annotations?.find((x): x is Meta => !!x && typeof x === 'object' && 'conversationId' in x)
  return a && Array.isArray(a.sources) ? a : null
}

/** Ações da resposta (mockup mobile_06): ouvir, 👍 / 👎, compartilhar e "Ver fontes". */
function Answer({ id, text, annotations, done, speech, at }: { id: string; text: string; annotations?: unknown[]; done: boolean; speech: Speech; at?: Date }) {
  const { toast } = useFeedback()
  const meta = metaOf(annotations)
  const [rating, setRating] = useState<1 | -1 | null>(null)
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState(false)
  if (!done) return null

  const rate = async (r: 1 | -1) => {
    if (!meta) return
    const next = rating === r ? null : r
    setSaving(true)
    try {
      const d = await api<{ rating: 1 | -1 | null }>(`/api/history/${encodeURIComponent(meta.conversationId)}`, { method: 'PATCH', json: { rating: next } })
      setRating(d.rating)
      if (d.rating) toast('success', d.rating === 1 ? 'Obrigado! Resposta marcada como útil.' : 'Obrigado! Resposta marcada como não útil.')
    } catch (e) { toast('error', errorText(e)) }
    setSaving(false)
  }
  const share = async () => {
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'Resposta do SB', text }); return }
      catch (e) { if ((e as Error).name === 'AbortError') return }
    }
    try { await navigator.clipboard.writeText(text); toast('success', 'Resposta copiada. É só colar onde quiser.') }
    catch { toast('error', 'Não foi possível copiar a resposta neste navegador.') }
  }

  return <>
    {!!meta?.sources.length && (
      <div className="mt-2">
        <Button small icon="file" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'Ocultar fontes' : `Ver fontes (${meta.sources.length})`}</Button>
        {open && (
          <Card className="mt-2 p-3">
            <p className="text-xs text-muted">Trechos da sua memória que o SB usou nesta resposta.</p>
            <ol className="mt-2 flex flex-col gap-2.5" aria-label="Fontes da resposta">
              {meta.sources.map((s, i) => (
                <li key={s.id} className="flex gap-2.5 text-sm">
                  <span className="mt-0.5 text-xs font-semibold text-gold">[{i + 1}]</span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-semibold"><Icon name={SOURCE_ICON[s.sourceType] ?? 'text'} size={15} className="text-soft" /><span className="break-words">{s.source}</span></p>
                    <p className="text-xs text-muted">{new Date(s.createdAt).toLocaleDateString('pt-BR')}</p>
                    <p className="mt-0.5 break-words text-soft">{s.excerpt}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>
    )}
    <div className="mt-1 flex items-center justify-end gap-1">
      {speech.supported && (
        <IconButton small tip={false} label={speech.speaking === id ? 'Parar de ouvir' : 'Ouvir resposta'} icon={speech.speaking === id ? 'stop' : 'volume'}
          aria-pressed={speech.speaking === id} onClick={() => speech.speaking === id ? speech.stop() : speech.speak(id, text)} />
      )}
      {meta && <>
        <IconButton small tip={false} label="Resposta útil" icon="thumbUp" aria-pressed={rating === 1} disabled={saving} className={rating === 1 ? '!text-gold' : ''} onClick={() => rate(1)} />
        <IconButton small tip={false} label="Resposta não ajudou" icon="thumbDown" aria-pressed={rating === -1} disabled={saving} className={rating === -1 ? '!text-gold' : ''} onClick={() => rate(-1)} />
      </>}
      <IconButton small tip={false} label="Compartilhar resposta" icon="share" onClick={share} />
      <Time at={at} inline />
    </div>
  </>
}

function Time({ at, inline }: { at?: Date; inline?: boolean }) {
  return at ? <p className={`${inline ? '' : 'mt-1 '}text-right text-xs text-muted`}>{new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p> : null
}

function Failure() {
  const chat = useConversation()
  const { providers, provider } = useApp()
  if (!chat.failure || chat.busy) return null
  const others = (providers.data ?? []).filter((p) => p.configured && p.id !== provider)
  return (
    <Alert tone="error">
      <div className="sb-prose !text-inherit"><ReactMarkdown>{chat.failure.text}</ReactMarkdown></div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button small icon="refresh" onClick={() => chat.retry()}>Tentar de novo</Button>
        {chat.failure.provider && others.map((p) => <Button key={p.id} small onClick={() => chat.retry(p.id)}>Tentar com {p.label}</Button>)}
      </div>
    </Alert>
  )
}

function AskBox({ onVoice, speech }: { onVoice: () => void; speech: Speech }) {
  const chat = useConversation()
  const learn = useLearn()
  const { toast } = useFeedback()
  const { providers } = useApp()
  const { setInput } = chat
  const field = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const noAi = !!providers.data && !providers.data.some((p) => p.configured)

  // Cresce com o texto, até o limite do CSS.
  useEffect(() => { const t = field.current; if (t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px` } }, [chat.input])

  const send = () => {
    const q = chat.input.trim()
    if (!q || chat.busy || noAi) return
    setInput(''); chat.ask(q)
  }
  const attach = async (f: File) => {
    const r = await learn.sendFile(f)
    if (r) toast(r.tone, r.text)
  }

  return (
    <div className="sticky bottom-[calc(66px+env(safe-area-inset-bottom))] z-20 pb-2 pt-1 md:bottom-2">
      {speech.speaking && (
        <div role="status" className="mb-2 flex items-center justify-between gap-3 rounded-full border border-gold/40 bg-raised px-4 py-1.5 text-sm text-soft">
          <span className="flex items-center gap-2"><Icon name="volume" size={18} className="text-gold" />SB está falando{speech.fallback ? ' com a voz do aparelho' : ''}…</span>
          <Button small variant="ghost" icon="stop" onClick={speech.stop}>Parar</Button>
        </div>
      )}
      <form className="sb-ask" onSubmit={(e) => { e.preventDefault(); send() }}>
        <IconButton label="Falar com o SB" icon="mic" disabled={noAi} onClick={onVoice} />
        <label htmlFor="pergunta" className="sr-only">Sua pergunta</label>
        <textarea id="pergunta" ref={field} rows={1} value={chat.input} placeholder="Pergunte ao SB…"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
        <IconButton label="Guardar arquivo na memória" icon="clip" loading={learn.busy.file} onClick={() => file.current?.click()} />
        <input ref={file} type="file" accept={DOCUMENT_ACCEPT} className="hidden" aria-label="Arquivo para guardar na memória" onChange={(e) => { const f = e.target.files?.[0]; if (f) void attach(f); e.target.value = '' }} />
        {chat.busy
          ? <IconButton label="Interromper resposta" icon="stop" variant="secondary" onClick={chat.stop} />
          : <IconButton type="submit" label="Enviar pergunta" icon="arrow" variant="primary" disabled={!chat.input.trim() || noAi} />}
      </form>
      <AiState />
    </div>
  )
}

/** Provedor em uso e situação. "Configurada" não afirma que funciona: isso só se sabe depois de uma resposta. */
function AiState() {
  const chat = useConversation()
  const { providers, provider, setProvider, user } = useApp()
  if (!providers.data) return <p className="mt-2 min-h-7 px-3 text-xs text-muted">{providers.error && 'Não foi possível consultar a situação da IA.'}</p>
  const ready = providers.data.filter((p) => p.configured)
  if (ready.length === 0) {
    return (
      <p role="status" className="mt-2 px-3 text-[13px] text-gold-light">
        Nenhuma IA configurada: ainda não é possível perguntar.{' '}
        {user.data?.role === 'admin' ? <Link href="/configuracoes" className="sb-link">Configurar agora</Link> : 'Avise o administrador.'}
      </p>
    )
  }
  const [dot, text] = chat.busy ? ['bg-cyan', 'respondendo']
    : chat.failure?.provider ? ['bg-danger', 'falhou na última pergunta']
    : chat.answered ? ['bg-success', 'disponível'] : ['bg-muted', 'configurada']
  return (
    <div className="mt-2 flex min-h-7 flex-wrap items-center gap-2 px-3 text-xs text-muted">
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
      <span>IA:</span>
      {ready.length > 1
        ? <select aria-label="Provedor de IA" value={provider} disabled={chat.busy} onChange={(e) => setProvider(e.target.value as typeof provider)} className="rounded-md border border-line bg-surface px-2 py-1 text-xs text-soft">
            {ready.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        : <span className="text-soft">{ready[0].label}</span>}
      <span role="status">{text}</span>
    </div>
  )
}

function Suggestions() {
  const chat = useConversation()
  const { memory, providers } = useApp()
  const list = useMemo(() => memory.data ? suggestions(memory.data.fragments) : [], [memory.data])
  if (!memory.data) return null
  if (memory.data.fragments.length === 0) {
    return (
      <Card className="mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="text-sm text-soft">Sua memória ainda está vazia. Ensine algo para o SB poder responder.</p>
        <Link href="/aprender" className="sb-btn sb-btn-primary sb-btn-sm">Ensinar algo</Link>
      </Card>
    )
  }
  const noAi = !!providers.data && !providers.data.some((p) => p.configured)
  return (
    <div className="mt-4">
      <h2 className="mb-2.5 text-sm font-medium text-gold">Sugestões para você:</h2>
      <div className="flex flex-wrap gap-2">
        {list.map((s) => (
          <button key={s.text} type="button" className="sb-chip" disabled={noAi}
            onClick={() => { if (s.mode === 'send') chat.ask(s.text); else { chat.setInput(s.text); document.getElementById('pergunta')?.focus() } }}>{s.text}</button>
        ))}
      </div>
    </div>
  )
}

function MemoryCard() {
  const { memory, refreshMemory } = useApp()
  const sum = useMemo(() => memory.data ? summarizeMemory(memory.data.fragments) : null, [memory.data])
  const rows: [IconName, number, string][] = sum ? [
    ['memory', sum.fragments, sum.fragments === 1 ? 'fragmento' : 'fragmentos'],
    ['link', sum.sources, sum.sources === 1 ? 'fonte' : 'fontes'],
    ['topic', sum.topics.length, sum.topics.length === 1 ? 'tópico' : 'tópicos'],
  ] : []
  return (
    <Card className="p-4">
      <h2 className="mb-3 font-semibold">Minha memória</h2>
      {sum
        ? <ul className="flex justify-between gap-3 xl:flex-col">
            {rows.map(([icon, n, label]) => (
              <li key={icon} className="flex items-center gap-3 xl:border-b xl:border-line xl:pb-2.5 xl:last:border-0 xl:last:pb-0">
                <Icon name={icon} size={24} className="text-gold" />
                <span><span className="block text-lg font-semibold leading-tight">{n.toLocaleString('pt-BR')}</span><span className="block text-[13px] text-muted">{label}</span></span>
              </li>
            ))}
          </ul>
        : memory.error ? <SmallError text={memory.error} retry={refreshMemory} /> : <div role="status" aria-label="Carregando memória" className="sb-skeleton h-24" />}
    </Card>
  )
}

const KIND: Record<Activity['kind'], [IconName, string]> = {
  text: ['text', 'Anotado'], file: ['file', 'Arquivo'], url: ['link', 'Link'], voice: ['audio', 'Áudio'], question: ['ask', 'Perguntado'],
}
function ActivityCard() {
  const { memory, history, refreshMemory, refreshHistory } = useApp()
  const list = useMemo(() => memory.data && history.data ? recentActivity(memory.data.fragments, history.data) : null, [memory.data, history.data])
  const error = memory.error ?? history.error
  return (
    <Card className="p-4">
      <h2 className="mb-3 font-semibold">Atividade recente</h2>
      {!list && (error ? <SmallError text={error} retry={() => { void refreshMemory(); void refreshHistory() }} /> : <div role="status" aria-label="Carregando atividade" className="sb-skeleton h-28" />)}
      {list?.length === 0 && <p className="text-sm text-muted">Nada por aqui ainda. O que você ensinar e perguntar aparece neste espaço.</p>}
      {!!list?.length && <>
        <ul className="flex flex-col gap-3">
          {list.map((a) => (
            <li key={a.id} className="flex items-start gap-3">
              <Icon name={KIND[a.kind][0]} size={18} className="mt-0.5 text-gold" />
              <div className="min-w-0">
                <p className="line-clamp-2 break-words text-[13.5px] leading-snug text-soft">{a.title}</p>
                <p className="mt-0.5 text-xs text-muted">{KIND[a.kind][1]} · {timeAgo(a.at)}</p>
              </div>
            </li>
          ))}
        </ul>
        <Link href="/historico" className="sb-link mt-4 flex items-center justify-end gap-1 text-[13px]">Ver tudo <Icon name="arrow" size={15} /></Link>
      </>}
    </Card>
  )
}

function SmallError({ text, retry }: { text: string; retry: () => void }) {
  return <div role="alert" className="text-sm text-danger-text">{text} <button type="button" className="sb-link" onClick={retry}>Tentar de novo</button></div>
}
