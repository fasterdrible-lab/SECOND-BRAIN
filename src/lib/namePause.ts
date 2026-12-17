// Pausa curta dentro do nome do assistente ("Ess·bi"), escolhida de ouvido pelo proprietário.
// O Google só faz pausa nenhuma (~0 ms) ou longa (200–500 ms, com vírgula). Pedimos a longa em WAV
// e encurtamos só aquele silêncio. Se ele não for achado com segurança, o áudio fica como veio.

/** Silêncio que fica entre "Ess" e "bi". */
export const NAME_PAUSE_MS = 100
const FRAME_MS = 10
const MIN_SILENCE = 12 // quadros: abaixo disso não há pausa a encurtar
const MIN_HISS = 5     // quadros de chiado do S antes do silêncio
const FADE_MS = 4

type Pcm = { samples: Int16Array; rate: number }

/** WAV PCM 16 bits mono (LINEAR16 do Google). Outro formato → null. */
export function readWav(b: Uint8Array): Pcm | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const id = (at: number) => String.fromCharCode(...b.subarray(at, at + 4))
  if (b.length < 44 || id(0) !== 'RIFF' || id(8) !== 'WAVE') return null
  let rate = 0
  for (let at = 12; at + 8 <= b.length;) {
    const size = v.getUint32(at + 4, true), body = at + 8
    if (id(at) === 'fmt ') {
      if (body + 16 > b.length || v.getUint16(body, true) !== 1 || v.getUint16(body + 2, true) !== 1 || v.getUint16(body + 14, true) !== 16) return null
      rate = v.getUint32(body + 4, true)
    } else if (id(at) === 'data') {
      if (!rate) return null
      const n = Math.floor(Math.min(size, b.length - body) / 2)
      const samples = new Int16Array(n)
      for (let i = 0; i < n; i++) samples[i] = v.getInt16(body + i * 2, true)
      return { samples, rate }
    }
    at = body + size + (size % 2)
  }
  return null
}

export function writeWav({ samples, rate }: Pcm): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(44 + samples.length * 2), v = new DataView(out.buffer)
  const put = (at: number, s: string) => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i) }
  put(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => v.setInt16(44 + i * 2, s, true))
  return out
}

/** Tira o ronco grave (< 60 Hz) que a Aoede deixa até no silêncio; a voz do "b" fica. */
function withoutRumble({ samples, rate }: Pcm): Float64Array {
  let x = Float64Array.from(samples)
  const k = Math.exp(-2 * Math.PI * 100 / rate)
  for (let pass = 0; pass < 2; pass++) {
    const y = new Float64Array(x.length)
    for (let i = 1; i < x.length; i++) y[i] = k * (y[i - 1] + x[i] - x[i - 1])
    x = y
  }
  return x
}

type Gap = { from: number; to: number; at: number }

/** Silêncios que vêm logo depois de um S longo. `at`: posição na fala, de 0 a 1. */
function gapsAfterS(pcm: Pcm): Gap[] {
  const samples = withoutRumble(pcm)
  const size = Math.round(pcm.rate * FRAME_MS / 1000), n = Math.floor(samples.length / size)
  const power = new Float64Array(n), hiss = new Uint8Array(n)
  for (let f = 0; f < n; f++) {
    let sum = 0, diff = 0
    for (let i = f * size + 1; i < (f + 1) * size; i++) { sum += samples[i] ** 2; diff += (samples[i] - samples[i - 1]) ** 2 }
    power[f] = sum / size
    hiss[f] = diff > sum * 0.8 ? 1 : 0 // energia concentrada nos agudos
  }
  const quiet = Math.max(...power) * 1e-4 // −40 dB
  const loud = (f: number) => power[f] > quiet
  let first = 0, last = n - 1
  while (first < n && !loud(first)) first++
  while (last > first && !loud(last)) last--
  const gaps: Gap[] = []
  for (let f = first; f <= last; f++) {
    if (loud(f)) continue
    let end = f
    while (end <= last && !loud(end)) end++
    let tail = f - 1 // o S some aos poucos: até 3 quadros fracos antes do silêncio
    while (tail > f - 4 && tail > first && !hiss[tail]) tail--
    let s = 0
    while (tail - s >= first && hiss[tail - s]) s++
    if (end - f >= MIN_SILENCE && s >= MIN_HISS) gaps.push({ from: f * size, to: end * size, at: (f - first) / (last - first) })
    f = end
  }
  return gaps
}

/**
 * Encurta a pausa do nome. `positions`: onde cada nome está no texto (0 a 1), para não confundir
 * com outra pausa depois de S ("dois, três").
 */
export function shortenNamePauses(pcm: Pcm, positions: number[]): { pcm: Pcm; shortened: number } {
  const free = gapsAfterS(pcm), chosen: Gap[] = []
  for (const p of positions) {
    const best = free.filter((g) => Math.abs(g.at - p) < 0.25).sort((a, b) => Math.abs(a.at - p) - Math.abs(b.at - p))[0]
    if (best) { chosen.push(best); free.splice(free.indexOf(best), 1) }
  }
  chosen.sort((a, b) => a.from - b.from)
  const { samples, rate } = pcm
  const half = Math.round(rate * NAME_PAUSE_MS / 2000), fade = Math.round(rate * FADE_MS / 1000)
  const parts: Int16Array[] = []
  let start = 0
  for (const g of chosen) {
    const a = samples.slice(start, g.from + half)
    for (let i = 0; i < fade; i++) { // emenda suave, sem estalo
      const w = i / fade, at = a.length - fade + i
      a[at] = Math.round(a[at] * (1 - w) + samples[g.to - half - fade + i] * w)
    }
    parts.push(a); start = g.to - half
  }
  parts.push(samples.slice(start))
  const out = new Int16Array(parts.reduce((t, p) => t + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return { pcm: { samples: out, rate }, shortened: chosen.length }
}
