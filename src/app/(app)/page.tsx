'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { recentActivity, suggestions, summarizeMemory, timeAgo, type Activity } from '@/lib/memorySummary'
import { useApp, useConversation, useLearn } from '../components/AppContext'
import { Icon, type IconName } from '../components/icons'
import { NeuralLines } from '../components/NeuralLines'
import { Philosophy } from '../components/Philosophy'
import { Alert, Button, Card, IconButton, Thinking, useFeedback } from '../components/ui'
import { useDictation } from '../components/useDictation'

export default function AskPage() {
  const chat = useConversation()
  const talking = chat.messages.length > 0
  return (
    <div className="grid flex-1 gap-8 xl:grid-cols-[minmax(0,1fr)_280px]">
      <section className="flex min-w-0 flex-col" aria-label="Perguntar ao SB">
        {talking ? <Thread /> : <Welcome />}
        <AskBox />
        {!talking && <Suggestions />}
      </section>
      <aside className="flex flex-col gap-4" aria-label="Resumo"><MemoryCard /><ActivityCard /></aside>
    </div>
  )
}

function Welcome() {
  const { user } = useApp()
  const first = user.data?.name.trim().split(/\s+/)[0]
  return (
    <div className="relative flex flex-col items-center pb-7 pt-2 text-center md:pt-6">
      <NeuralLines className="pointer-events-none absolute inset-x-0 top-0 h-56 w-full opacity-70 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_75%)]" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" width={132} height={132} className="relative h-24 w-24 rounded-full shadow-[0_0_48px_rgb(245_185_66/0.22)] md:h-[132px] md:w-[132px]" />
      <h1 className="relative mt-6 text-2xl font-semibold leading-snug md:text-[28px]">
        {first ? `Olá, ${first}! ` : 'Olá! '}<span className="font-normal text-soft">Eu sou SB, seu segundo cérebro.</span>
      </h1>
      <p className="relative mt-1 text-[17px] text-muted">O que vamos aprender ou recordar hoje?</p>
      <div className="relative mt-6 max-w-xl border-y border-gold/25 px-2 py-4"><Philosophy className="text-base md:text-lg" /></div>
    </div>
  )
}

function Thread() {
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
        ? <div key={m.id} className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-2xl rounded-br-md border border-gold/30 bg-gold/10 px-4 py-3 text-[15px]">{m.content}</div>
        : <Card key={m.id} className="max-w-full self-start rounded-bl-md px-4 py-3.5 md:max-w-[92%]"><div className="sb-prose"><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown></div></Card>)}
      {chat.busy && !chat.streaming && <Thinking label="Buscando na sua memória…" />}
      {chat.stopped && !chat.busy && <p role="status" className="text-sm text-muted">Resposta interrompida.</p>}
      <Failure />
      <div ref={end} className="scroll-mb-40" />
    </div>
  )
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

function AskBox() {
  const chat = useConversation()
  const learn = useLearn()
  const { toast } = useFeedback()
  const { providers } = useApp()
  const { setInput } = chat
  const field = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const onText = useCallback((t: string) => { setInput((v) => v.trim() ? `${v.trim()} ${t}` : t); field.current?.focus() }, [setInput])
  const mic = useDictation(onText)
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
    <div className="sticky bottom-[calc(66px+env(safe-area-inset-bottom))] z-20 bg-bg pb-2 pt-1 md:bottom-0">
      <form className="sb-ask" onSubmit={(e) => { e.preventDefault(); send() }}>
        <IconButton label={mic.listening ? 'Parar ditado' : 'Ditar pergunta'} icon="mic" aria-pressed={mic.listening} className={mic.listening ? '!bg-danger/20 !text-danger-text' : ''} onClick={mic.toggle} />
        <label htmlFor="pergunta" className="sr-only">Sua pergunta</label>
        <textarea id="pergunta" ref={field} rows={1} value={chat.input} placeholder={mic.listening ? 'Ouvindo… pode falar' : 'Pergunte ao SB…'}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
        <IconButton label="Guardar arquivo na memória" icon="clip" loading={learn.busy.file} onClick={() => file.current?.click()} />
        <input ref={file} type="file" accept=".txt,.md,.pdf" className="hidden" aria-label="Arquivo para guardar na memória" onChange={(e) => { const f = e.target.files?.[0]; if (f) void attach(f); e.target.value = '' }} />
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
      <h2 className="mb-2.5 text-[13px] font-medium text-muted">Sugestões para você</h2>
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
              <li key={icon} className="flex items-center gap-3">
                <Icon name={icon} className="text-gold" />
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
        <Link href="/historico" className="sb-link mt-4 inline-block text-[13px]">Ver histórico</Link>
      </>}
    </Card>
  )
}

function SmallError({ text, retry }: { text: string; retry: () => void }) {
  return <div role="alert" className="text-sm text-danger-text">{text} <button type="button" className="sb-link" onClick={retry}>Tentar de novo</button></div>
}
