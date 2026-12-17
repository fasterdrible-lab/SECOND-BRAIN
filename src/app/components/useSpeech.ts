'use client'

import { useCallback, useEffect, useState } from 'react'
import { speechChunks, toSpeech } from '@/lib/speechText'

// Voz do SB (Tarefa 12.3): síntese do próprio aparelho (Web Speech). O texto da resposta não
// sai do aparelho e não há custo; a qualidade depende das vozes instaladas.

function ptVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('pt'))
  const br = voices.filter((v) => /pt-br/i.test(v.lang.replace('_', '-')))
  const pool = br.length ? br : voices
  // Vozes "naturais"/online soam melhor que as antigas do sistema.
  return pool.find((v) => /natural|online|google/i.test(v.name)) ?? pool[0]
}

export function useSpeech() {
  const [speaking, setSpeaking] = useState<string | null>(null)
  const [supported, setSupported] = useState(false)

  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    setSupported(true)
    const synth = window.speechSynthesis
    synth.getVoices() // dispara o carregamento das vozes em alguns navegadores
    return () => synth.cancel()
  }, [])

  const stop = useCallback(() => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    setSpeaking(null)
  }, [])

  /** Fala o texto (Markdown) e marca `id` como falando até terminar. Devolve false se não houver o que falar. */
  const speak = useCallback((id: string, markdown: string) => {
    if (!('speechSynthesis' in window)) return false
    const synth = window.speechSynthesis
    synth.cancel()
    const parts = speechChunks(toSpeech(markdown))
    if (!parts.length) { setSpeaking(null); return false }
    const voice = ptVoice()
    parts.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text)
      u.lang = voice?.lang ?? 'pt-BR'
      if (voice) u.voice = voice
      u.rate = 1.03
      if (i === parts.length - 1) u.onend = () => setSpeaking((s) => (s === id ? null : s))
      u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') setSpeaking((s) => (s === id ? null : s)) }
      synth.speak(u)
    })
    setSpeaking(id)
    return true
  }, [])

  return { supported, speaking, speak, stop }
}
