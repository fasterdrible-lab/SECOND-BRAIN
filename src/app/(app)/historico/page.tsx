'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { api, errorText } from '../../components/api'
import { useApp } from '../../components/AppContext'
import { Icon } from '../../components/icons'
import type { Conversation } from '../../components/types'
import { Button, Card, EmptyState, ErrorState, Menu, PageHeader, SkeletonList, TextField, useFeedback } from '../../components/ui'

const PERIODS = [{ value: 'all', label: 'Todas' }, { value: 'today', label: 'Hoje' }, { value: 'week', label: 'Últimos 7 dias' }, { value: 'month', label: 'Últimos 30 dias' }, { value: 'fav', label: 'Favoritas' }] as const
type Period = typeof PERIODS[number]['value']
const DAY = 86_400_000
const inPeriod = (c: Conversation, p: Period, now: Date) => p === 'all' || (p === 'fav' ? !!c.favorite
  : p === 'today' ? new Date(c.createdAt).toDateString() === now.toDateString() : now.getTime() - Date.parse(c.createdAt) <= (p === 'week' ? 7 : 30) * DAY)
const low = (s: string) => s.toLocaleLowerCase('pt-BR')

export default function HistoryPage() {
  const { history, setHistory, refreshHistory } = useApp()
  const { confirm, toast } = useFeedback()
  const [search, setSearch] = useState('')
  const [period, setPeriod] = useState<Period>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  useEffect(() => { void refreshHistory() }, [refreshHistory])

  const all = history.data
  const list = useMemo(() => {
    const q = low(search.trim())
    const now = new Date()
    return (all ?? []).filter((c) => {
      if (q && !low(c.question).includes(q) && !low(c.answer).includes(q)) return false
      return inPeriod(c, period, now)
    })
  }, [all, search, period])
  const counts = useMemo(() => { const now = new Date(); return PERIODS.map((p) => ({ ...p, n: (all ?? []).filter((c) => inPeriod(c, p.value, now)).length })) }, [all])

  const remove = async (id: string) => {
    if (!await confirm({ title: 'Apagar conversa?', text: 'A pergunta e a resposta saem do histórico. O que está na sua memória não muda.', confirmLabel: 'Apagar', danger: true })) return
    setDeleting(id)
    try { await api(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' }); setHistory((h) => ({ ...h, data: h.data?.filter((c) => c.id !== id) ?? null })) }
    catch (e) { toast('error', errorText(e)) }
    setDeleting(null)
  }
  const favorite = async (c: Conversation) => {
    setSaving(c.id)
    try {
      const d = await api<{ favorite: boolean }>(`/api/history/${encodeURIComponent(c.id)}`, { method: 'PATCH', json: { favorite: !c.favorite } })
      setHistory((h) => ({ ...h, data: h.data?.map((x) => x.id === c.id ? { ...x, favorite: d.favorite } : x) ?? null }))
    } catch (e) { toast('error', errorText(e)) }
    setSaving(null)
  }
  const clear = async () => {
    if (!await confirm({ title: 'Apagar todo o histórico?', text: 'Todas as conversas serão apagadas e não dá para desfazer. O que está na sua memória não muda.', confirmLabel: 'Apagar tudo', danger: true })) return
    try { await api('/api/history', { method: 'DELETE' }); toast('success', 'Histórico apagado.') } catch (e) { toast('error', errorText(e)) }
    void refreshHistory()
  }

  const count = !all ? 'Suas conversas com o SB.'
    : list.length !== all.length ? `${list.length} de ${all.length} conversas.`
    : `${all.length} ${all.length === 1 ? 'conversa' : 'conversas'} com o SB.`

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Histórico de Conversas" icon="history" subtitle={count}
        actions={<><Button small icon="refresh" onClick={refreshHistory}>Atualizar</Button>{!!all?.length && <Button small variant="danger" onClick={clear}>Limpar tudo</Button>}</>} />

      {!all && (history.error ? <ErrorState text={history.error} onRetry={refreshHistory} /> : <SkeletonList label="Carregando histórico" />)}
      {all?.length === 0 && <EmptyState icon="history" title="Nenhuma conversa ainda" text="As perguntas que você fizer ao SB ficam guardadas aqui." action={<Link href="/" className="sb-btn sb-btn-primary">Fazer uma pergunta</Link>} />}
      {!!all?.length && <div className="grid items-start gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
        <div role="group" aria-label="Filtrar conversas" className="flex flex-wrap gap-2 sb-periods lg:flex-col lg:gap-1 lg:p-2">
          {counts.map((p) => (
            <button key={p.value} type="button" aria-pressed={period === p.value} onClick={() => setPeriod(p.value)}
              className="sb-chip lg:!rounded-[10px] lg:!border-transparent lg:min-h-11 lg:[&:not([aria-pressed=true])]:!bg-transparent">{p.label} ({p.n})</button>
          ))}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
        <TextField label="Buscar conversas" hideLabel icon="search" type="search" placeholder="Buscar conversas…" value={search} onChange={(e) => setSearch(e.target.value)} />
        {list.length === 0 && <EmptyState icon="search" title="Nada encontrado" text={period === 'fav' && !search.trim() ? 'Toque na estrela de uma conversa para ela aparecer aqui.' : 'Nenhuma conversa com essa busca e esse filtro.'} action={<Button small onClick={() => { setSearch(''); setPeriod('all') }}>Limpar busca</Button>} />}
        <ul className="flex flex-col gap-3">
          {list.map((c) => {
            const isOpen = open === c.id
            return (
              <li key={c.id}><Card className="p-4">
                <div className="flex items-start gap-3">
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)} className="flex min-w-0 flex-1 items-start gap-3 rounded-lg text-left">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line text-gold"><Icon name="ask" size={20} /></span>
                    <span className="min-w-0">
                      <span className="block break-words font-medium">{c.question}</span>
                      <span className="mt-1 block text-[13px] text-muted">{new Date(c.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center">
                    <button type="button" aria-pressed={!!c.favorite} aria-label={`Favorita: ${c.question}`} disabled={saving === c.id}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-gold hover:bg-white/5 disabled:opacity-50" onClick={() => favorite(c)}>
                      <Icon name="star" size={21} filled={!!c.favorite} />
                    </button>
                    <Menu label={`Opções: ${c.question}`} trigger={<span className="flex h-9 w-7 items-center justify-center text-soft"><Icon name={deleting === c.id ? 'spinner' : 'more'} size={18} /></span>}>
                      {(close) => <button role="menuitem" type="button" className="sb-menu-item !text-danger-text" onClick={() => { close(); void remove(c.id) }}><Icon name="trash" size={18} />Apagar conversa</button>}
                    </Menu>
                  </div>
                </div>
                {isOpen
                  ? <div className="sb-prose mt-3 border-t border-line pt-3"><ReactMarkdown remarkPlugins={[remarkGfm]}>{c.answer}</ReactMarkdown></div>
                  : <p className="mt-2 line-clamp-1 pl-[52px] text-sm text-muted">{c.answer}</p>}
              </Card></li>
            )
          })}
        </ul>
        </div>
      </div>}
    </div>
  )
}
