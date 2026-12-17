'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { forDeviceVoice } from '@/lib/assistantName'
import { speechChunks, toSpeech } from '@/lib/speechText'

// Voz do SB. Duas opções, escolhidas em Configurações → Meu assistente SB:
// - "natural": Aoede, do Google, gerada em /api/voice/speak. O texto falado vai ao Google.
// - "aparelho": síntese do próprio aparelho (Web Speech). O texto não sai dele.
// Se a natural falhar, acabar a cota ou não estiver configurada, a do aparelho fala o que falta.

export type VoiceChoice = 'natural' | 'aparelho'
const STORE = 'sb-voz'
export function getVoiceChoice(): VoiceChoice {
  try { return localStorage.getItem(STORE) === 'aparelho' ? 'aparelho' : 'natural' } catch { return 'natural' }
}
export function setVoiceChoice(v: VoiceChoice) {
  try { localStorage.setItem(STORE, v) } catch { /* sem armazenamento: vale o padrão */ }
}

/** Depois de "não configurada" ou "cota esgotada", não insiste a cada resposta. */
const RETRY_MS = 5 * 60_000
let cloudOffUntil = 0
/** A configuração mudou, ou a pessoa pediu para ouvir um exemplo: tenta a voz natural de novo. */
export const retryCloudVoice = () => { cloudOffUntil = 0 }

function ptVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('pt'))
  const br = voices.filter((v) => /pt-br/i.test(v.lang.replace('_', '-')))
  const pool = br.length ? br : voices
  // Vozes "naturais"/online soam melhor que as antigas do sistema.
  return pool.find((v) => /natural|online|google/i.test(v.name)) ?? pool[0]
}

async function fetchAudio(text: string, signal: AbortSignal): Promise<Blob> {
  const res = await fetch('/api/voice/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal, cache: 'no-store' })
  if (!res.ok) {
    if (res.status === 503 || res.status === 429) cloudOffUntil = Date.now() + RETRY_MS
    throw new Error(`voz ${res.status}`)
  }
  return res.blob()
}

/** Toca até o fim; rejeita se o navegador recusar, se o áudio falhar ou se for interrompido. */
function play(el: HTMLAudioElement, blob: Blob, signal: AbortSignal): Promise<void> {
  const url = URL.createObjectURL(blob)
  return new Promise<void>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('interrompido')), { once: true })
    if (signal.aborted) { reject(new Error('interrompido')); return }
    el.onended = () => resolve()
    el.onerror = () => reject(new Error('áudio inválido'))
    el.src = url
    el.play().catch(reject)
  }).finally(() => URL.revokeObjectURL(url))
}

/** WAV mudo mínimo: tocado no toque da pessoa, libera o som para depois (iPhone). */
function silence(): Blob {
  const b = new DataView(new ArrayBuffer(46))
  const put = (at: number, s: string) => { for (let i = 0; i < s.length; i++) b.setUint8(at + i, s.charCodeAt(i)) }
  put(0, 'RIFF'); b.setUint32(4, 38, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true)
  b.setUint32(24, 8000, true); b.setUint32(28, 16000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); put(36, 'data'); b.setUint32(40, 2, true)
  return new Blob([b.buffer], { type: 'audio/wav' })
}

export function useSpeech() {
  const [speaking, setSpeaking] = useState<string | null>(null)
  const [supported, setSupported] = useState(false)
  /** A voz natural foi pedida, mas quem está falando é a do aparelho. */
  const [fallback, setFallback] = useState(false)
  const audio = useRef<HTMLAudioElement | null>(null)
  const run = useRef<AbortController | null>(null)

  const halt = useCallback(() => {
    run.current?.abort(); run.current = null
    audio.current?.pause()
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  }, [])

  useEffect(() => {
    setSupported('speechSynthesis' in window || 'Audio' in window)
    if ('speechSynthesis' in window) window.speechSynthesis.getVoices() // dispara o carregamento das vozes
    return halt
  }, [halt])

  const stop = useCallback(() => { halt(); setSpeaking(null) }, [halt])

  const element = () => (audio.current ??= new Audio())
  /** Chamar no toque da pessoa, antes de uma fala que só virá depois. */
  const prime = useCallback(() => {
    const ctl = new AbortController()
    play(element(), silence(), ctl.signal).catch(() => {})
  }, [])

  const speakDevice = useCallback((parts: string[], done: () => void) => {
    if (!('speechSynthesis' in window)) { done(); return }
    const voice = ptVoice()
    parts.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(forDeviceVoice(text))
      u.lang = voice?.lang ?? 'pt-BR'
      if (voice) u.voice = voice
      u.rate = 1.03
      if (i === parts.length - 1) u.onend = done
      u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') done() }
      window.speechSynthesis.speak(u)
    })
  }, [])

  /** Fala o texto (Markdown) e marca `id` como falando até terminar. Devolve false se não houver o que falar. */
  const speak = useCallback((id: string, markdown: string) => {
    halt()
    // O primeiro trecho é curto para a voz começar logo.
    const parts = speechChunks(toSpeech(markdown), 220, 110)
    if (!parts.length) { setSpeaking(null); return false }
    const ctl = new AbortController()
    run.current = ctl
    const done = () => { if (run.current === ctl) { run.current = null; setSpeaking(null) } }
    setSpeaking(id); setFallback(false)

    if (getVoiceChoice() === 'aparelho') { speakDevice(parts, done); return true }
    if (Date.now() < cloudOffUntil) { setFallback(true); speakDevice(parts, done); return true }
    void (async () => {
      let i = 0
      try {
        let next: Promise<Blob> | null = fetchAudio(parts[0], ctl.signal)
        for (; i < parts.length; i++) {
          const blob: Blob = await next!
          // Busca o próximo enquanto este toca; a falha dele só conta quando chegar a vez.
          next = i + 1 < parts.length ? fetchAudio(parts[i + 1], ctl.signal) : null
          next?.catch(() => {})
          await play(element(), blob, ctl.signal)
        }
        done()
      } catch {
        if (ctl.signal.aborted) return
        setFallback(true); speakDevice(parts.slice(i), done)
      }
    })()
    return true
  }, [halt, speakDevice])

  return { supported, speaking, fallback, speak, stop, prime }
}
