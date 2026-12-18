'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { timeAgo } from '@/lib/memorySummary'
import type { ReviewQuestion, ReviewState, ReviewTopic } from '@/lib/review'
import { api, errorText } from '../../components/api'
import { useApp } from '../../components/AppContext'
import { Icon } from '../../components/icons'
import { Alert, Button, Card, EmptyState, ErrorState, PageHeader, SkeletonList, useFeedback } from '../../components/ui'

const TABS: { value: ReviewState; label: string; empty: string }[] = [
  { value: 'due', label: 'Para revisar', empty: 'Nada para revisar agora. Volte quando a próxima revisão vencer.' },
  { value: 'studying', label: 'Em estudo', empty: 'Nenhum tema em estudo. Os temas revisados há pouco aparecem aqui.' },
  { value: 'learned', label: 'Revisados', empty: 'Nenhum tema revisado ainda. Um tema chega aqui depois de você lembrar dele duas vezes seguidas.' },
]
const days = (iso: string) => Math.max(1, Math.round((Date.parse(iso) - Date.now()) / 86_400_000))
const inDays = (iso: string) => { const d = days(iso); return d === 1 ? 'amanhã' : `em ${d} dias` }

type Session = { topic: string; questions: ReviewQuestion[] | null; provider?: string; index: number; shown: boolean; error: string | null; saving: boolean }

export default function ReviewPage() {
  const { provider } = useApp()
  const { toast } = useFeedback()
  const [topics, setTopics] = useState<ReviewTopic[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<ReviewState>('due')
  const [session, setSession] = useState<Session | null>(null)

  const load = useCallback(() => {
    setLoadError(null)
    api<{ topics: ReviewTopic[] }>('/api/review').then((d) => setTopics(d.topics)).catch((e) => setLoadError(errorText(e)))
  }, [])
  useEffect(() => { load() }, [load])

  const byTab = useMemo(() => Object.fromEntries(TABS.map((t) => [t.value, (topics ?? []).filter((x) => x.state === t.value)])) as Record<ReviewState, ReviewTopic[]>, [topics])
  const nextDue = useMemo(() => (topics ?? []).filter((t) => t.state !== 'due' && t.dueAt).sort((a, b) => a.dueAt!.localeCompare(b.dueAt!))[0], [topics])

  const start = async (topic: string) => {
    setSession({ topic, questions: null, index: 0, shown: false, error: null, saving: false })
    window.scrollTo({ top: 0, behavior: 'smooth' })
    try {
      const d = await api<{ questions: ReviewQuestion[]; provider: string }>('/api/review/questions', { method: 'POST', json: { topic, provider } })
      setSession((s) => s && s.topic === topic ? { ...s, questions: d.questions, provider: d.provider } : s)
    } catch (e) { setSession((s) => s && s.topic === topic ? { ...s, error: errorText(e) } : s) }
  }
  const finish = async (remembered: boolean) => {
    if (!session) return
    setSession({ ...session, saving: true, error: null })
    try {
      const r = await api<{ dueAt: string }>('/api/review', { method: 'POST', json: { topic: session.topic, remembered } })
      toast('success', `Revisão registrada. Próxima revisão de "${session.topic}" ${inDays(r.dueAt)}.`)
      setSession(null)
      load()
    } catch (e) { setSession({ ...session, saving: false, error: errorText(e) }) }
  }

  const s = session
  const q = s?.questions?.[s.index]
  const last = !!s?.questions && s.index === s.questions.length - 1

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Revisão de Conhecimentos" icon="review" subtitle="Reforce o que aprendeu e consolide seu conhecimento." />

      {s && (
        <Card className="p-4 md:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] text-muted">Revisando</p>
              <h2 className="break-words text-lg font-semibold">{s.topic}</h2>
            </div>
            <Button small variant="ghost" onClick={() => setSession(null)}>Sair</Button>
          </div>
          {!s.questions && !s.error && <p role="status" className="mt-4 flex items-center gap-2 text-sm text-soft"><Icon name="spinner" size={18} />O SB está preparando as perguntas com o que você guardou…</p>}
          {s.error && !s.questions && <div className="mt-4 flex flex-col gap-3"><Alert tone="error">{s.error}</Alert><Button small className="self-start" icon="refresh" onClick={() => start(s.topic)}>Tentar de novo</Button></div>}
          {q && (
            <div className="mt-4 flex flex-col gap-3">
              <p className="text-[13px] text-muted">Pergunta {s.index + 1} de {s.questions!.length}</p>
              <p className="text-base font-medium leading-relaxed">{q.question}</p>
              {s.shown
                ? <div className="rounded-xl border border-gold/40 bg-gold/5 p-3.5 text-sm leading-relaxed"><span className="mb-1 block text-[12px] font-semibold uppercase tracking-wide text-gold">Resposta</span>{q.answer}</div>
                : <p className="text-[13px] text-muted">Pense na resposta e depois confira.</p>}
              {!s.shown && <Button variant="primary" className="self-start" icon="eye" onClick={() => setSession({ ...s, shown: true })}>Mostrar resposta</Button>}
              {s.shown && !last && <Button variant="primary" className="self-start" icon="arrow" onClick={() => setSession({ ...s, index: s.index + 1, shown: false })}>Próxima pergunta</Button>}
              {s.shown && last && (
                <div className="mt-1 flex flex-col gap-3 border-t border-line pt-4">
                  <p className="font-medium">Você lembrou do que guardou sobre este tema?</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="primary" icon="check" loading={s.saving} onClick={() => finish(true)}>Lembrei</Button>
                    <Button disabled={s.saving} onClick={() => finish(false)}>Não lembrei</Button>
                  </div>
                  <p className="text-[12px] text-muted">"Lembrei" espaça a próxima revisão (1, 3, 7, 14 e 30 dias). "Não lembrei" traz o tema de volta amanhã.</p>
                  {s.error && <Alert tone="error">{s.error}</Alert>}
                </div>
              )}
              {s.provider && <p className="text-[12px] text-muted">Perguntas feitas por {s.provider} com os trechos da sua memória.</p>}
            </div>
          )}
        </Card>
      )}

      {!topics && (loadError ? <ErrorState text={loadError} onRetry={load} /> : <SkeletonList label="Carregando revisões" />)}
      {topics?.length === 0 && <EmptyState icon="review" title="Ainda não há temas para revisar" text="Os temas surgem quando você ensina algo ao SB. Depois, é só voltar aqui para revisar."
        action={<Link href="/aprender" className="sb-btn sb-btn-primary">Ensinar algo</Link>} />}

      {!!topics?.length && <>
        {!s && (
          <Card className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between md:p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold/40 text-gold"><Icon name="review" size={24} /></span>
              <div>
                <h2 className="font-semibold">Revisão personalizada</h2>
                <p className="text-sm text-muted">{byTab.due.length
                  ? `Perguntas com base no que você já aprendeu. ${byTab.due.length} ${byTab.due.length === 1 ? 'tema para revisar' : 'temas para revisar'}.`
                  : nextDue ? `Tudo em dia. Próxima revisão: "${nextDue.name}", ${inDays(nextDue.dueAt!)}.` : 'Tudo em dia.'}</p>
              </div>
            </div>
            {!!byTab.due.length && <Button variant="primary" icon="arrow" className="md:shrink-0" onClick={() => start(byTab.due[0].name)}>Revisar agora</Button>}
          </Card>
        )}

        <div role="group" aria-label="Situação" className="flex flex-wrap gap-2">
          {TABS.map((t) => <button key={t.value} type="button" aria-pressed={tab === t.value} onClick={() => setTab(t.value)} className="sb-chip">{t.label} ({byTab[t.value].length})</button>)}
        </div>

        {byTab[tab].length === 0
          ? <p className="py-6 text-center text-sm text-muted">{TABS.find((t) => t.value === tab)!.empty}</p>
          : <ul className="flex flex-col gap-2.5">
            {byTab[tab].map((t) => (
              <li key={t.name}><Card className="flex items-center gap-3 p-3 md:p-4">
                <Icon name="checkCircle" size={26} className={t.state === 'learned' ? 'text-gold' : 'text-muted'} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-medium">{t.name}</span>
                  <span className="block text-[13px] text-muted">
                    {t.lastReviewedAt ? `Última revisão: ${timeAgo(t.lastReviewedAt)}` : 'Nunca revisado'}
                    {` · ${t.fragments} ${t.fragments === 1 ? 'trecho' : 'trechos'}`}
                    {t.state !== 'due' && t.dueAt && ` · próxima ${inDays(t.dueAt)}`}
                  </span>
                </span>
                <Button small variant={t.state === 'due' ? 'primary' : 'secondary'} disabled={s?.topic === t.name} onClick={() => start(t.name)}>Revisar</Button>
              </Card></li>
            ))}
          </ul>}
      </>}
    </div>
  )
}
