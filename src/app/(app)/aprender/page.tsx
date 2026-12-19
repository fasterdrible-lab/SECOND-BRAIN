'use client'

import { DOCUMENT_ACCEPT } from '@/lib/uploadFormats'
import { useCallback, useRef, useState } from 'react'
import { useLearn } from '../../components/AppContext'
import { Icon, type IconName } from '../../components/icons'
import { Alert, Button, Card, IconButton, PageHeader, TextArea, TextField } from '../../components/ui'
import { useDictation } from '../../components/useDictation'

// Foto/OCR, conversa importada e captura rápida (mockup 5) entram quando funcionarem.
type Way = 'text' | 'link' | 'youtube'

export default function LearnPage() {
  const l = useLearn()
  const { setText } = l
  const [way, setWay] = useState<Way>('text')
  const mic = useDictation(useCallback((t: string) => setText((p) => p ? `${p}\n${t}` : t), [setText]))
  const file = useRef<HTMLInputElement>(null)
  const audio = useRef<HTMLInputElement>(null)
  const pick = (send: (f: File) => void) => (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if (f) send(f); e.target.value = '' }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Aprender" icon="learn" subtitle="Adicione novos conhecimentos ao seu Segundo Cérebro." />
      <div role="group" aria-label="Como você quer ensinar" className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3">
        <Tile icon="text" title="Texto" text="Escreva ou cole um conteúdo" active={way === 'text' && !mic.listening} onClick={() => setWay('text')} />
        <Tile icon="mic" title="Voz" text={mic.listening ? 'Ouvindo… toque para parar' : 'Dite uma ideia ou aprendizado'} active={mic.listening} onClick={() => { setWay('text'); mic.toggle() }} />
        <Tile icon="link" title="Link / Site" text="Importe artigos e páginas" busy={l.busy.url} active={way === 'link'} onClick={() => setWay('link')} />
        <Tile icon="video" red title="YouTube" text="Extraia a transcrição de vídeos" busy={l.busy.youtube} active={way === 'youtube'} onClick={() => setWay('youtube')} />
        <Tile icon="file" title="Documento" text={l.busy.file ? 'Processando…' : 'PDF, Word, ODT, TXT, MD, CSV ou HTML, até 8 MB'} busy={l.busy.file} onClick={() => file.current?.click()} />
        <Tile icon="audio" title="Áudio / Vídeo" text={l.busy.audio ? 'Transcrevendo…' : 'MP3, M4A, WAV, MP4 e outros'} busy={l.busy.audio} onClick={() => audio.current?.click()} />
      </div>
      <input ref={file} type="file" accept={DOCUMENT_ACCEPT} className="hidden" aria-label="Documento" onChange={pick(l.sendFile)} />
      <input ref={audio} type="file" accept=".mp3,.mp4,.m4a,.wav,.webm,.ogg,.flac" className="hidden" aria-label="Áudio ou vídeo" onChange={pick(l.sendAudio)} />

      {l.status && <Alert tone={l.status.tone}>{l.status.text}</Alert>}

      <Card className="p-4 md:p-6">
        {way === 'link' && <LinkForm title="Link ou site" label="Endereço da página" placeholder="https://exemplo.com/artigo" value={l.url} set={l.setUrl} busy={l.busy.url} send={l.sendUrl} />}
        {way === 'youtube' && <LinkForm title="YouTube" label="Link do vídeo" placeholder="https://youtube.com/watch?v=…" value={l.youtube} set={l.setYoutube} busy={l.busy.youtube} send={l.sendYoutube} />}
        {way === 'text' && (
          <div className="flex flex-col gap-4">
            <div className="relative">
              <TextArea label="O que você quer ensinar?" rows={6} className="pr-14" value={l.text} onChange={(e) => l.setText(e.target.value)} placeholder={mic.listening ? 'Ouvindo… pode falar' : 'Cole um texto, uma ideia, um resumo, um conceito…'} />
              <div className="absolute bottom-3 right-2.5">
                <IconButton label={mic.listening ? 'Parar ditado' : 'Ditar'} icon="mic" variant="secondary" aria-pressed={mic.listening} className={mic.listening ? '!border-danger !text-danger-text' : ''} onClick={mic.toggle} />
              </div>
            </div>
            <TextField label="Fonte (opcional)" value={l.source} onChange={(e) => l.setSource(e.target.value)} placeholder="Nome do livro, artigo, reunião…" />
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" icon="learn" loading={l.busy.text} disabled={!l.text.trim()} onClick={l.teach} className="flex-1 sm:flex-none">{l.busy.text ? 'Aprendendo…' : 'Ensinar ao SB'}</Button>
              <Button variant="ghost" disabled={!l.text && !l.source} onClick={() => { l.setText(''); l.setSource(''); l.setStatus(null) }}>Limpar</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}

function Tile({ icon, title, text, active, busy, red, onClick }: { icon: IconName; title: string; text: string; active?: boolean; busy?: boolean; red?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={active} aria-busy={busy || undefined} disabled={busy} onClick={onClick}
      className="sb-card sb-card-link flex min-h-[132px] flex-col items-center justify-center gap-1 px-3 py-4 text-center disabled:opacity-70 md:min-h-[150px]">
      <Icon name={busy ? 'spinner' : icon} size={34} className={red ? 'text-danger' : 'text-gold'} />
      <span className="mt-1.5 text-base font-semibold md:text-lg">{title}</span>
      <span className="max-w-[190px] text-[13px] leading-snug text-muted">{text}</span>
    </button>
  )
}

function LinkForm({ title, label, placeholder, value, set, busy, send }: { title: string; label: string; placeholder: string; value: string; set: (v: string) => void; busy?: boolean; send: () => void }) {
  return (
    <form noValidate aria-label={title} className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (value.trim() && !busy) send() }}>
      <TextField label={label} icon="link" type="url" value={value} onChange={(e) => set(e.target.value)} placeholder={placeholder} disabled={busy} />
      <Button type="submit" variant="primary" loading={busy} disabled={!value.trim()}>{busy ? 'Lendo…' : 'Importar'}</Button>
    </form>
  )
}
