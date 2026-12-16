'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useFeedback } from './ui'

interface Recognition extends EventTarget {
  lang: string; continuous: boolean; interimResults: boolean
  start(): void; stop(): void; abort(): void
  onstart: (() => void) | null; onend: (() => void) | null
  onresult: ((e: { results: { [i: number]: { [i: number]: { transcript: string } } } }) => void) | null
  onerror: ((e: { error: string }) => void) | null
}
type Ctor = new () => Recognition

const ERRORS: Record<string, string> = {
  'not-allowed': 'O microfone está bloqueado. Libere o acesso nas permissões do navegador para ditar.',
  'service-not-allowed': 'O microfone está bloqueado. Libere o acesso nas permissões do navegador para ditar.',
  'audio-capture': 'Nenhum microfone foi encontrado neste aparelho.',
  'no-speech': 'Não ouvi nada. Toque no microfone e fale de novo.',
  network: 'O ditado do navegador está sem conexão. Você pode digitar normalmente.',
}

/** Ditado do navegador (voz → texto no campo). A conversa por voz completa é a Tarefa 12.3. */
export function useDictation(onText: (t: string) => void) {
  const { toast } = useFeedback()
  const [listening, setListening] = useState(false)
  const rec = useRef<Recognition | null>(null)
  useEffect(() => () => rec.current?.abort(), [])

  const toggle = useCallback(() => {
    if (rec.current) { rec.current.stop(); return }
    const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor }
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!SR) { toast('info', 'Este navegador não tem ditado por voz. Use o Chrome ou o Edge, ou digite.'); return }
    const r = new SR()
    r.lang = 'pt-BR'; r.continuous = false; r.interimResults = false
    r.onstart = () => setListening(true)
    r.onend = () => { setListening(false); rec.current = null }
    r.onerror = (e) => { if (e.error !== 'aborted') toast('error', ERRORS[e.error] ?? 'O ditado falhou. Tente de novo ou digite.') }
    r.onresult = (e) => onText(e.results[0][0].transcript)
    rec.current = r
    try { r.start() } catch { rec.current = null; setListening(false) }
  }, [onText, toast])

  return { listening, toggle }
}
