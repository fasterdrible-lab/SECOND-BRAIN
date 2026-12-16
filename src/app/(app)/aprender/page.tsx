'use client'

import { useCallback, useRef } from 'react'
import { useLearn } from '../../components/AppContext'
import { Icon, type IconName } from '../../components/icons'
import { Alert, Button, Card, IconButton, PageHeader, TextArea, TextField } from '../../components/ui'
import { useDictation } from '../../components/useDictation'

export default function LearnPage() {
  const l = useLearn()
  const { setText } = l
  const mic = useDictation(useCallback((t: string) => setText((p) => p ? `${p}\n${t}` : t), [setText]))
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Aprender" subtitle="Adicione novos conhecimentos ao seu segundo cérebro." />
      {l.status && <Alert tone={l.status.tone}>{l.status.text}</Alert>}

      <Card className="flex flex-col gap-4 p-4 md:p-5">
        <div className="relative">
          <TextArea label="O que você quer ensinar?" rows={7} className="pr-14" value={l.text} onChange={(e) => l.setText(e.target.value)} placeholder={mic.listening ? 'Ouvindo… pode falar' : 'Cole um texto, uma ideia, um resumo, um conceito…'} />
          <div className="absolute bottom-3 right-2.5">
            <IconButton label={mic.listening ? 'Parar ditado' : 'Ditar'} icon="mic" variant="secondary" aria-pressed={mic.listening} className={mic.listening ? '!border-danger !text-danger-text' : ''} onClick={mic.toggle} />
          </div>
        </div>
        <TextField label="Fonte (opcional)" value={l.source} onChange={(e) => l.setSource(e.target.value)} placeholder="Nome do livro, artigo, reunião…" />
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon="learn" loading={l.busy.text} disabled={!l.text.trim()} onClick={l.teach} className="flex-1 sm:flex-none">{l.busy.text ? 'Aprendendo…' : 'Ensinar ao SB'}</Button>
          <Button variant="ghost" disabled={!l.text && !l.source} onClick={() => { l.setText(''); l.setSource(''); l.setStatus(null) }}>Limpar</Button>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <LinkCard icon="link" title="Link ou site" label="Endereço da página" placeholder="https://exemplo.com/artigo" value={l.url} set={l.setUrl} busy={l.busy.url} send={l.sendUrl} />
        <LinkCard icon="video" title="YouTube" label="Link do vídeo" placeholder="https://youtube.com/watch?v=…" value={l.youtube} set={l.setYoutube} busy={l.busy.youtube} send={l.sendYoutube} />
        <FileCard icon="file" title="Documento" sub="TXT, MD ou PDF, até 8 MB" accept=".txt,.md,.pdf" busy={l.busy.file} busyText="Processando…" send={l.sendFile} />
        <FileCard icon="audio" title="Áudio ou vídeo" sub="MP3, M4A, WAV, MP4 e outros" accept=".mp3,.mp4,.m4a,.wav,.webm,.ogg,.flac" busy={l.busy.audio} busyText="Transcrevendo…" send={l.sendAudio} />
      </div>
    </div>
  )
}

function LinkCard({ icon, title, label, placeholder, value, set, busy, send }: { icon: IconName; title: string; label: string; placeholder: string; value: string; set: (v: string) => void; busy?: boolean; send: () => void }) {
  return (
    <Card className="p-4 md:p-5">
      <h2 className="mb-3 flex items-center gap-2.5 font-semibold"><Icon name={icon} className="text-gold" />{title}</h2>
      <form noValidate className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (value.trim() && !busy) send() }}>
        <TextField label={label} hideLabel type="url" value={value} onChange={(e) => set(e.target.value)} placeholder={placeholder} disabled={busy} />
        <Button type="submit" loading={busy} disabled={!value.trim()}>{busy ? 'Lendo…' : 'Importar'}</Button>
      </form>
    </Card>
  )
}

function FileCard({ icon, title, sub, accept, busy, busyText, send }: { icon: IconName; title: string; sub: string; accept: string; busy?: boolean; busyText: string; send: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div>
      <button type="button" disabled={busy} aria-busy={busy || undefined} onClick={() => ref.current?.click()}
        className="sb-card flex min-h-[92px] w-full items-center gap-4 !border-dashed p-4 text-left transition-colors hover:!border-gold/60 disabled:opacity-70 md:p-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface text-gold"><Icon name={busy ? 'spinner' : icon} size={22} /></span>
        <span><span className="block font-semibold">{busy ? busyText : title}</span><span className="block text-[13px] text-muted">{sub}</span></span>
      </button>
      <input ref={ref} type="file" accept={accept} className="hidden" aria-label={title} onChange={(e) => { const f = e.target.files?.[0]; if (f) send(f); e.target.value = '' }} />
    </div>
  )
}
