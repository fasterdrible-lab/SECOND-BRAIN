'use client'

import { useEffect, useRef, useState } from 'react'
import { Emblem } from './Brand'
import { Icon } from './icons'
import { Button, IconButton } from './ui'

// Tela cheia da conversa por voz (mockups 7 e 8 do celular). Só mostra etapas que de fato acontecem.

export type VoiceStage = 'listening' | 'transcribing' | 'review' | 'answering'
const REVIEW_SECONDS = 3

export function VoiceMode({ stage, level, name, note, transcript, generating, onFinish, onSend, onClose }: {
  stage: VoiceStage
  level: number
  /** aviso durante a escuta (ex.: ouvindo pelo navegador) */
  note?: string
  name?: string
  transcript: string
  /** a resposta já começou a chegar */
  generating: boolean
  onFinish: () => void
  onSend: (text: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])

  const title = stage === 'listening' ? 'Ouvindo…' : stage === 'review' ? 'Entendi' : 'Processando…'
  return (
    <dialog ref={ref} aria-label="Conversa por voz com o SB" className="sb-voice" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(12px+env(safe-area-inset-top))]">
        <div className="flex justify-start">
          <IconButton label="Fechar conversa por voz" icon="close" tip={false} onClick={onClose} />
        </div>
        <div className="mt-2 flex flex-col items-center text-center">
          <Emblem variant="icon" size={52} />
          <p className="mt-2 text-xl font-semibold">SB</p>
          <p role="status" className="text-soft">{title}</p>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-8 py-8">
          {stage === 'listening' && <>
            <div className="relative flex h-52 w-52 items-center justify-center">
              <span aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-cyan/70 shadow-[0_0_40px_rgb(56_189_248/0.45),inset_0_0_30px_rgb(56_189_248/0.25)] transition-transform duration-100"
                style={{ transform: `scale(${1 + level * 0.22})` }} />
              <span aria-hidden="true" className="absolute inset-5 rounded-full border border-cyan/30" />
              <Icon name="mic" size={72} className="text-gold drop-shadow-[0_0_18px_rgb(245_185_66/0.6)]" />
            </div>
            <p className="text-center text-xl leading-snug">{name ? `Pode falar, ${name}!` : 'Pode falar!'}<br />Estou te ouvindo…</p>
            {note && <p role="status" className="-mt-4 max-w-xs text-center text-sm text-muted">{note}</p>}
            <Button variant="secondary" icon="check" onClick={onFinish}>Pronto, terminei</Button>
          </>}

          {stage === 'review' && <Review text={transcript} onSend={onSend} onClose={onClose} />}

          {(stage === 'transcribing' || stage === 'answering') && <>
            <div aria-hidden="true" className="relative flex h-48 w-48 items-center justify-center">
              <span className="sb-voice-ring absolute inset-0 rounded-full" />
              <span className="sb-silver text-5xl font-bold">SB</span>
            </div>
            <ol aria-label="Etapas" className="flex w-full max-w-xs flex-col gap-3 text-left">
              <Step state={stage === 'transcribing' ? 'active' : 'done'}>Transcrevendo áudio…</Step>
              <Step state={stage === 'transcribing' ? 'todo' : generating ? 'done' : 'active'}>Consultando sua memória…</Step>
              <Step state={stage === 'answering' && generating ? 'active' : 'todo'}>Gerando resposta…</Step>
            </ol>
          </>}
        </div>
      </div>
    </dialog>
  )
}

function Step({ state, children }: { state: 'todo' | 'active' | 'done'; children: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-3 ${state === 'todo' ? 'text-muted' : 'text-ink'}`} aria-current={state === 'active' ? 'step' : undefined}>
      {state === 'done' && <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-cyan text-cyan"><Icon name="check" size={14} /></span>}
      {state === 'active' && <Icon name="spinner" size={24} className="animate-spin text-gold" />}
      {state === 'todo' && <span className="h-6 w-6 rounded-full border-2 border-line" />}
      <span>{children}</span>
      <span className="sr-only">{state === 'done' ? '(feito)' : state === 'active' ? '(em andamento)' : ''}</span>
    </li>
  )
}

/** O que foi entendido. Busca sozinho em 3 s, a não ser que a pessoa queira corrigir. */
function Review({ text, onSend, onClose }: { text: string; onSend: (t: string) => void; onClose: () => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(text)
  const [left, setLeft] = useState(REVIEW_SECONDS)
  const field = useRef<HTMLTextAreaElement>(null)
  // A tela de trás pode redesenhar durante a contagem: o envio não deve reiniciar o relógio.
  const send = useRef(onSend)
  useEffect(() => { send.current = onSend })

  useEffect(() => {
    if (editing) { field.current?.focus(); return }
    if (left <= 0) { send.current(text); return }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [editing, left, text])

  if (editing) {
    return (
      <form className="flex w-full flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) onSend(draft.trim()) }}>
        <label htmlFor="fala-corrigida" className="text-sm text-soft">Corrija o que eu entendi:</label>
        <textarea id="fala-corrigida" ref={field} rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} className="sb-field resize-none text-base" />
        <div className="flex gap-2">
          <Button type="submit" variant="primary" icon="search" disabled={!draft.trim()} className="flex-1">Buscar</Button>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    )
  }
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <p className="text-sm text-soft">Você perguntou:</p>
      <blockquote className="sb-card w-full px-5 py-4 text-lg leading-snug">“{text}”</blockquote>
      <p role="status" className="text-sm text-muted">Buscando em {left} s…</p>
      <div className="flex w-full gap-2">
        <Button variant="secondary" onClick={() => setEditing(true)} className="flex-1">Corrigir</Button>
        <Button variant="primary" icon="search" onClick={() => onSend(text)} className="flex-1">Buscar agora</Button>
      </div>
    </div>
  )
}
