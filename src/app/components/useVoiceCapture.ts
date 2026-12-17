'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { normalizeHeardName } from '@/lib/assistantName'
import { api, errorStatus, errorText } from './api'

// Conversa por voz (Tarefa 12.3): grava a fala, para sozinho no silêncio e transcreve pela Groq
// (rota /api/voice/transcribe, que não guarda o áudio). O ditado do navegador (useDictation)
// continua na tela Aprender.
//
// Reserva: se a transcrição do servidor estiver sem limite, sem chave ou fora do ar, o SB escuta de
// novo pelo reconhecimento do próprio navegador (o mesmo do ditado; o áudio passa pelo Google).
// Um áudio já gravado não pode ser entregue a ele: a pessoa repete a pergunta uma vez.

export type CapturePhase = 'idle' | 'listening' | 'transcribing'

const SILENCE_MS = 1500   // pausa que encerra a fala
const NO_SPEECH_MS = 8000 // ninguém falou: desiste
const MAX_MS = 45_000     // pergunta, não palestra
const MIME = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

/** Depois de uma recusa do servidor, usa só o navegador por este tempo. */
const SERVER_OFF_MS = 10 * 60_000
let serverOffUntil = 0

interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean
  start(): void; stop(): void; abort(): void
  onend: (() => void) | null
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
}
function browserRecognition(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** Aviso mostrado enquanto o navegador escuta no lugar do servidor. */
export const BROWSER_NOTE = 'A transcrição principal está indisponível agora. Estou ouvindo pelo navegador.'

export const VOICE_ERRORS = {
  unsupported: 'Este navegador não grava áudio. Use o Chrome, o Edge ou o Safari atualizados, ou digite a pergunta.',
  blocked: 'O microfone está bloqueado. Libere o acesso nas permissões do navegador para falar com o SB.',
  noMic: 'Nenhum microfone foi encontrado neste aparelho.',
  silence: 'Não ouvi nada. Toque no microfone e fale de novo.',
}

export function useVoiceCapture({ onText, onError }: { onText: (text: string) => void; onError: (message: string) => void }) {
  const [phase, setPhase] = useState<CapturePhase>('idle')
  const [level, setLevel] = useState(0)
  /** Escutando pelo navegador, no lugar do servidor. */
  const [viaBrowser, setViaBrowser] = useState(false)
  const session = useRef<{ stop: (cancel: boolean) => void } | null>(null)
  const handlers = useRef({ onText, onError })
  useEffect(() => { handlers.current = { onText, onError } })
  useEffect(() => () => session.current?.stop(true), [])

  /** Escuta pelo reconhecimento do navegador. false: este navegador não tem. */
  const startBrowser = useCallback((): boolean => {
    const SR = browserRecognition()
    if (!SR) return false
    const r = new SR()
    r.lang = 'pt-BR'; r.continuous = false; r.interimResults = false
    let text = '', failure = '', cancelled = false
    r.onresult = (e) => { text = Array.from(e.results, (x) => x[0].transcript).join(' ').trim() }
    r.onerror = (e) => {
      failure = e.error === 'no-speech' ? VOICE_ERRORS.silence
        : e.error === 'not-allowed' || e.error === 'service-not-allowed' ? VOICE_ERRORS.blocked
          : e.error === 'audio-capture' ? VOICE_ERRORS.noMic
            : e.error === 'aborted' ? '' : 'O reconhecimento do navegador falhou. Tente de novo ou digite a pergunta.'
    }
    r.onend = () => {
      session.current = null; setPhase('idle'); setViaBrowser(false)
      if (cancelled) return
      if (text) handlers.current.onText(normalizeHeardName(text))
      else handlers.current.onError(failure || VOICE_ERRORS.silence)
    }
    session.current = { stop: (cancel) => { cancelled ||= cancel; if (cancel) r.abort(); else r.stop() } }
    setPhase('listening'); setLevel(0); setViaBrowser(true)
    try { r.start() } catch { session.current = null; setPhase('idle'); setViaBrowser(false); return false }
    return true
  }, [])

  const start = useCallback(async () => {
    if (session.current) return
    if (Date.now() < serverOffUntil && startBrowser()) return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { handlers.current.onError(VOICE_ERRORS.unsupported); return }
    setPhase('listening'); setLevel(0)
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    } catch (e) {
      setPhase('idle')
      const name = e instanceof DOMException ? e.name : ''
      handlers.current.onError(name === 'NotFoundError' || name === 'OverconstrainedError' ? VOICE_ERRORS.noMic : VOICE_ERRORS.blocked)
      return
    }

    const mime = MIME.find((m) => MediaRecorder.isTypeSupported(m))
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }

    // Volume em tempo real: anima a tela e detecta o fim da fala.
    const ctx = new AudioContext()
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    ctx.createMediaStreamSource(stream).connect(analyser)
    const buf = new Float32Array(analyser.fftSize)
    const began = Date.now()
    let floor = 0, samples = 0, heard = false, lastLoud = began, cancelled = false
    const abort = new AbortController()

    const tick = setInterval(() => {
      analyser.getFloatTimeDomainData(buf)
      let sum = 0
      for (const v of buf) sum += v * v
      const rms = Math.sqrt(sum / buf.length)
      const now = Date.now()
      // Primeiros 300 ms: mede o ruído do ambiente; fala = bem acima dele.
      if (now - began < 300) { floor = (floor * samples + rms) / ++samples; return }
      setLevel(Math.min(1, rms * 10))
      if (rms > Math.max(0.015, floor * 3)) { heard = true; lastLoud = now }
      if ((heard && now - lastLoud > SILENCE_MS) || (!heard && now - began > NO_SPEECH_MS) || now - began > MAX_MS) stop(false)
    }, 100)

    function cleanup() {
      clearInterval(tick)
      stream.getTracks().forEach((t) => t.stop())
      void ctx.close().catch(() => {})
    }
    function stop(cancel: boolean) {
      cancelled ||= cancel
      if (cancel) abort.abort()
      if (rec.state !== 'inactive') rec.stop()
      else { cleanup(); session.current = null; setPhase('idle') }
    }

    rec.onstop = async () => {
      cleanup()
      if (cancelled) { session.current = null; setPhase('idle'); return }
      if (!heard || !chunks.length) { session.current = null; setPhase('idle'); handlers.current.onError(VOICE_ERRORS.silence); return }
      setPhase('transcribing'); setLevel(0)
      const body = new FormData()
      body.append('file', new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }), 'fala')
      try {
        const { text } = await api<{ text: string }>('/api/voice/transcribe', { method: 'POST', body, signal: abort.signal })
        session.current = null; setPhase('idle')
        if (!cancelled) handlers.current.onText(text)
      } catch (e) {
        session.current = null; setPhase('idle')
        if (cancelled) return
        // Sem limite (429), sem chave (503) ou serviço fora (502): tenta pelo navegador.
        const status = errorStatus(e)
        if (status === 429 || status === 502 || status === 503) {
          serverOffUntil = Date.now() + SERVER_OFF_MS
          if (startBrowser()) return
        }
        handlers.current.onError(errorText(e))
      }
    }

    session.current = { stop }
    rec.start(250)
  }, [startBrowser])

  /** Encerra a fala agora e transcreve o que foi dito. */
  const finish = useCallback(() => session.current?.stop(false), [])
  /** Desiste: nada é enviado. */
  const cancel = useCallback(() => session.current?.stop(true), [])

  return { phase, level, viaBrowser, start, finish, cancel }
}
