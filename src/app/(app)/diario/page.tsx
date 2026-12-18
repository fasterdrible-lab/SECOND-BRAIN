'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { buildDiary, type DiaryCounts, type DiaryPeriod } from '@/lib/diary'
import { api, errorText } from '../../components/api'
import { useApp } from '../../components/AppContext'
import { Icon, type IconName } from '../../components/icons'
import { Alert, Badge, Button, Card, EmptyState, ErrorState, PageHeader, SkeletonList } from '../../components/ui'

const PERIODS: { value: DiaryPeriod; label: string; title: string; summary: string }[] = [
  { value: 'day', label: 'Hoje', title: 'Meu aprendizado hoje', summary: 'Ver resumo do dia' },
  { value: 'week', label: 'Semana', title: 'Meu aprendizado nos últimos 7 dias', summary: 'Ver resumo da semana' },
  { value: 'month', label: 'Mês', title: 'Meu aprendizado nos últimos 30 dias', summary: 'Ver resumo do mês' },
]
const STATS: { key: keyof DiaryCounts; one: string; many: string; icon: IconName }[] = [
  { key: 'knowledge', one: 'novo conhecimento', many: 'novos conhecimentos', icon: 'memory' },
  { key: 'video', one: 'vídeo', many: 'vídeos', icon: 'video' },
  { key: 'file', one: 'documento', many: 'documentos', icon: 'file' },
  { key: 'link', one: 'link', many: 'links', icon: 'link' },
  { key: 'voice', one: 'áudio', many: 'áudios', icon: 'audio' },
  { key: 'connections', one: 'conexão', many: 'conexões', icon: 'graph' },
]
const KIND_ICON: Record<string, IconName> = { text: 'text', file: 'file', url: 'link', voice: 'audio' }
type Summary = { period: DiaryPeriod; text: string; fragments: number; provider: string }

export default function DiaryPage() {
  const { memory, refreshMemory, provider } = useApp()
  const [period, setPeriod] = useState<DiaryPeriod>('day')
  const [summary, setSummary] = useState<Summary | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { void refreshMemory() }, [refreshMemory])

  const all = memory.data?.fragments
  const diary = useMemo(() => all ? buildDiary(all, period) : null, [all, period])
  const p = PERIODS.find((x) => x.value === period)!
  const today = new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })

  const choose = (v: DiaryPeriod) => { setPeriod(v); setError(null) }
  const summarize = async () => {
    if (!diary) return
    setBusy(true); setError(null)
    try {
      const d = await api<{ summary: string; fragments: number; provider: string }>('/api/diary/summary', { method: 'POST', json: { since: diary.since, provider } })
      setSummary({ period, text: d.summary, fragments: d.fragments, provider: d.provider })
    } catch (e) { setError(errorText(e)) }
    setBusy(false)
  }
  const shownSummary = summary?.period === period ? summary : null

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Diário de Aprendizado" icon="diary" subtitle="Acompanhe sua evolução e revisite o que aprendeu." />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Período" className="flex gap-2">
          {PERIODS.map((x) => <button key={x.value} type="button" aria-pressed={period === x.value} onClick={() => choose(x.value)} className="sb-chip min-w-20 justify-center">{x.label}</button>)}
        </div>
        <span className="text-sm text-muted">Hoje, {today}</span>
      </div>

      {!all && (memory.error ? <ErrorState text={memory.error} onRetry={refreshMemory} /> : <SkeletonList label="Carregando diário" />)}
      {diary && <>
        <Card className="p-4 md:p-5">
          <h2 className="font-semibold">{p.title}</h2>
          <ul className="mt-4 grid grid-cols-3 gap-2.5 md:grid-cols-6">
            {STATS.map((s) => {
              const n = diary.counts[s.key]
              return (
                <li key={s.key} className="flex flex-col items-center gap-1 rounded-xl border border-line px-1.5 py-3 text-center">
                  <Icon name={s.icon} size={22} className="text-gold" />
                  <span className="text-2xl font-semibold leading-none">{n.toLocaleString('pt-BR')}</span>
                  <span className="text-[12px] leading-tight text-muted">{n === 1 ? s.one : s.many}</span>
                </li>
              )
            })}
          </ul>
        </Card>

        {diary.counts.knowledge === 0
          ? <EmptyState icon="diary" title={period === 'day' ? 'Nada guardado hoje ainda' : 'Nada guardado nesse período'} text="O que você ensinar ao SB aparece aqui, com os temas e um resumo."
              action={<Link href="/aprender" className="sb-btn sb-btn-primary">Ensinar algo</Link>} />
          : <>
            {diary.topics.length > 0 && <Card className="p-4 md:p-5">
              <h2 className="font-semibold">Principais temas</h2>
              <div className="mt-3 flex flex-wrap gap-2">{diary.topics.map((t) => <Badge key={t.name}>{t.name}</Badge>)}</div>
            </Card>}

            <Card className="p-4 md:p-5">
              <h2 className="font-semibold">Resumo</h2>
              {shownSummary
                ? <>
                  <div className="sb-prose mt-3"><ReactMarkdown remarkPlugins={[remarkGfm]}>{shownSummary.text}</ReactMarkdown></div>
                  <p className="mt-3 text-[12px] text-muted">Feito por {shownSummary.provider} com {shownSummary.fragments} {shownSummary.fragments === 1 ? 'trecho' : 'trechos'} da sua memória.</p>
                </>
                : <p className="mt-1.5 text-sm text-muted">O SB lê o que você guardou no período e resume por assunto. Os trechos vão para a IA escolhida, como numa pergunta.</p>}
              {error && <Alert tone="error" className="mt-3">{error}</Alert>}
              <Button variant={shownSummary ? 'secondary' : 'primary'} className="mt-4 w-full md:w-auto" icon={shownSummary ? 'refresh' : 'arrow'} loading={busy} onClick={summarize}>
                {shownSummary ? 'Gerar de novo' : p.summary}
              </Button>
            </Card>

            <section aria-labelledby="diario-itens">
              <h2 id="diario-itens" className="mb-3 font-semibold">O que você guardou</h2>
              <ul className="flex flex-col gap-2.5">
                {diary.items.map((a) => (
                  <li key={a.id}><Card className="flex items-center gap-3 p-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line text-gold"><Icon name={a.video ? 'video' : KIND_ICON[a.kind] ?? 'text'} size={20} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{a.title}</span>
                      <span className="block text-[13px] text-muted">
                        {new Date(a.at).toLocaleString('pt-BR', period === 'day' ? { timeStyle: 'short' } : { dateStyle: 'short', timeStyle: 'short' })}
                        {a.fragments > 1 && ` · ${a.fragments} fragmentos`}
                      </span>
                    </span>
                  </Card></li>
                ))}
              </ul>
            </section>
          </>}
      </>}
    </div>
  )
}
