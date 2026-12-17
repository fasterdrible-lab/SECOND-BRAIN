'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorText } from './api'

// Conversa por voz (Tarefa 12.3): grava a fala, para sozinho no silêncio e transcreve pela Groq
// (rota /api/voice/transcribe, que não guarda o áudio). O ditado do navegador (useDictation)
// continua na tela Aprender.

export type CapturePhase = 'idle' | 'listening' | 'transcribing'

const SILENCE_MS = 1500   // pausa que encerra a fala
const NO_SPEECH_MS = 8000 // ninguém falou: desiste
const MAX_MS = 45_000     // pergunta, não palestra
const MIME = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

export const VOICE_ERRORS = {
  unsupported: 'Este navegador não grava áudio. Use o Chrome, o Edge ou o Safari atualizados, ou digite a pergunta.',
  blocked: 'O microfone está bloqueado. Libere o acesso nas permissões do navegador para falar com o SB.',
  noMic: 'Nenhum microfone foi encontrado neste aparelho.',
  silence: 'Não ouvi nada. Toque no microfone e fale de novo.',
}

export function useVoiceCapture({ onText, onError }: { onText: (text: string) => void; onError: (message: string) => void }) {
  const [phase, setPhase] = useState<CapturePhase>('idle')
  const [level, setLevel] = useState(0)
  const session = useRef<{ stop: (cancel: boolean) => void } | null>(null)
  const handlers = useRef({ onText, onError })
  useEffect(() => { handlers.current = { onText, onError } })
  useEffect(() => () => session.current?.stop(true), [])

  const start = useCallback(async () => {
    if (session.current) return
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
        if (!cancelled) handlers.current.onText(text)
      } catch (e) {
        if (!cancelled) handlers.current.onError(errorText(e))
      } finally {
        session.current = null; setPhase('idle')
      }
    }

    session.current = { stop }
    rec.start(250)
  }, [])

  /** Encerra a fala agora e transcreve o que foi dito. */
  const finish = useCallback(() => session.current?.stop(false), [])
  /** Desiste: nada é enviado. */
  const cancel = useCallback(() => session.current?.stop(true), [])

  return { phase, level, start, finish, cancel }
}
