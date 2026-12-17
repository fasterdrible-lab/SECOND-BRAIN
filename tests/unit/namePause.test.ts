// Áudio SINTÉTICO (chiado, silêncio, tom). Os áudios reais estão descritos em docs/SB-PRONUNCIATION.md.
import { describe, expect, it } from 'vitest'
import { readWav, shortenNamePauses, writeWav } from '@/lib/namePause'

const RATE = 24_000
const som = (ms: number, f: (i: number) => number) => Array.from({ length: RATE * ms / 1000 }, (_, i) => Math.round(f(i)))
const vogal = (ms: number) => som(ms, (i) => 12000 * Math.sin(2 * Math.PI * 300 * i / RATE))
const s = (ms: number) => som(ms, (i) => 3000 * Math.sin(2 * Math.PI * 7000 * i / RATE))
// O silêncio da Aoede tem um ronco grave.
const silencio = (ms: number) => som(ms, (i) => 150 * Math.sin(2 * Math.PI * 25 * i / RATE))
const pcm = (...p: number[][]) => ({ samples: Int16Array.from(p.flat()), rate: RATE })
const ms = (p: { samples: Int16Array }) => Math.round(p.samples.length / RATE * 1000)

describe('pausa do nome', () => {
  it('encurta para ~100 ms, sem tocar no resto', () => {
    const r = shortenNamePauses(pcm(vogal(400), s(150), silencio(400), vogal(400)), [0.5])
    expect(r.shortened).toBe(1)
    expect(ms(r.pcm)).toBeGreaterThan(1020)
    expect(ms(r.pcm)).toBeLessThan(1080)
  })

  it('com outra pausa depois de S, mexe só na que está na posição do nome', () => {
    const audio = pcm(vogal(300), s(150), silencio(300), vogal(1500), s(150), silencio(300), vogal(300))
    const r = shortenNamePauses(audio, [0.85])
    expect(r.shortened).toBe(1)
    expect(r.pcm.samples.slice(0, RATE * 2)).toEqual(audio.samples.slice(0, RATE * 2))
  })

  it('sem pausa reconhecível, o áudio fica como veio', () => {
    for (const audio of [pcm(vogal(800)), pcm(vogal(300), silencio(400), vogal(300)), pcm([]), pcm(silencio(300))]) {
      const r = shortenNamePauses(audio, [0.5])
      expect(r.shortened).toBe(0)
      expect(r.pcm.samples).toEqual(audio.samples)
    }
  })

  it('WAV: lê o que escreve; recusa outros formatos', () => {
    const audio = pcm(vogal(50))
    expect(readWav(writeWav(audio))).toEqual(audio)
    expect(readWav(Buffer.from('audio-sintetico'))).toBeNull()
    expect(readWav(new Uint8Array(60))).toBeNull()
  })
})
