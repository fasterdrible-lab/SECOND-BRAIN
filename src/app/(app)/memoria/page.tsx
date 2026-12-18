'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { connectionCounts } from '@/lib/memorySummary'
import { FRAGMENT_STATES, stateInfo, type FragmentState } from '@/lib/fragmentStates'
import { api, errorText } from '../../components/api'
import type { Fragment } from '../../components/types'
import { useApp } from '../../components/AppContext'
import { Icon, type IconName } from '../../components/icons'
import { Badge, Button, Card, EmptyState, ErrorState, FilterChips, Menu, PageHeader, SkeletonList, TextField, useFeedback } from '../../components/ui'

const KINDS = [{ value: 'all', label: 'Todos os tipos' }, { value: 'text', label: 'Textos' }, { value: 'file', label: 'Arquivos' }, { value: 'url', label: 'Links' }, { value: 'voice', label: 'Áudios' }] as const
type Kind = typeof KINDS[number]['value']
const STATES = [{ value: 'all', label: 'Todos' }, ...FRAGMENT_STATES.map(({ value, label }) => ({ value, label }))] as { value: 'all' | FragmentState; label: string }[]
const KIND: Record<string, { label: string; icon: IconName; color: string }> = {
  text: { label: 'Texto', icon: 'text', color: '#F5B942' }, file: { label: 'Arquivo', icon: 'file', color: '#38BDF8' },
  url: { label: 'Link', icon: 'link', color: '#A78BFA' }, voice: { label: 'Áudio', icon: 'audio', color: '#2DD4BF' },
}
const PAGE = 50
const low = (s: string) => s.toLocaleLowerCase('pt-BR')

export default function MemoryPage() {
  const { memory, setMemory, refreshMemory } = useApp()
  const { confirm, toast } = useFeedback()
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const [state, setState] = useState<'all' | FragmentState>('all')
  const [onlyFav, setOnlyFav] = useState(false)
  const [saving, setSaving] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE)
  const [deleting, setDeleting] = useState<string | null>(null)
  useEffect(() => { void refreshMemory() }, [refreshMemory])

  const all = memory.data?.fragments
  const list = useMemo(() => {
    const q = low(search.trim())
    return (all ?? []).filter((f) => (kind === 'all' || f.sourceType === kind)
      && (state === 'all' || f.state === state) && (!onlyFav || f.favorite)
      && (!q || [f.text, f.source, ...(f.topics ?? [])].some((t) => low(t).includes(q))))
  }, [all, search, kind, state, onlyFav])
  const extraFilters = (kind !== 'all' ? 1 : 0) + (onlyFav ? 1 : 0)
  const resetFilters = () => { setSearch(''); setKind('all'); setState('all'); setOnlyFav(false) }

  const mark = async (f: Fragment, change: { state?: FragmentState | null; favorite?: boolean }) => {
    setSaving(f.id)
    try {
      const r = await api<{ state: string | null; favorite: boolean }>(`/api/fragments/${encodeURIComponent(f.id)}`, { method: 'PATCH', json: change })
      setMemory((m) => m.data ? { ...m, data: { ...m.data, fragments: m.data.fragments.map((x) => x.id === f.id ? { ...x, state: r.state, favorite: r.favorite } : x) } } : m)
    } catch (e) { toast('error', errorText(e)) }
    setSaving(null)
  }

  const connections = useMemo(() => connectionCounts(all ?? []), [all])

  const remove = async (id: string) => {
    if (!await confirm({ title: 'Apagar fragmento?', text: 'Ele sai da sua memória e o SB deixa de usá-lo nas respostas. Não dá para desfazer.', confirmLabel: 'Apagar', danger: true })) return
    setDeleting(id)
    try {
      await api(`/api/fragments/${encodeURIComponent(id)}`, { method: 'DELETE' })
      setMemory((m) => m.data ? { ...m, data: { ...m.data, fragments: m.data.fragments.filter((f) => f.id !== id) } } : m)
    } catch (e) { toast('error', errorText(e)) }
    setDeleting(null)
  }
  const clear = async () => {
    if (!await confirm({ title: 'Apagar toda a memória?', text: `Tudo o que você guardou (${all?.length ?? 0} fragmentos) será apagado e não dá para desfazer. Para ter uma cópia, exporte antes.`, confirmLabel: 'Apagar tudo', danger: true })) return
    try { await api('/api/fragments', { method: 'DELETE' }); toast('success', 'Memória apagada.') } catch (e) { toast('error', errorText(e)) }
    void refreshMemory()
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Memória" icon="memory" subtitle={all ? `Sua biblioteca de conhecimentos: ${all.length.toLocaleString('pt-BR')} ${all.length === 1 ? 'fragmento guardado' : 'fragmentos guardados'}.` : 'Sua biblioteca de conhecimentos.'}
        actions={<>
          <Link href="/aprender" className="sb-btn sb-btn-primary sb-btn-sm"><Icon name="plus" size={17} />Novo</Link>
          {!!all?.length && (
            <Menu label="Mais opções" trigger={<span className="flex h-9 w-9 items-center justify-center text-soft"><Icon name="more" /></span>}>
              {(close) => <>
                <a role="menuitem" href="/api/vault/export?format=json" download className="sb-menu-item" onClick={close}><Icon name="download" size={18} />Exportar em JSON</a>
                <a role="menuitem" href="/api/vault/export?format=markdown" download className="sb-menu-item" onClick={close}><Icon name="download" size={18} />Exportar em Markdown</a>
                <button role="menuitem" type="button" className="sb-menu-item !text-danger-text" onClick={() => { close(); void clear() }}><Icon name="trash" size={18} />Limpar tudo</button>
              </>}
            </Menu>
          )}
        </>} />

      {!all && (memory.error ? <ErrorState text={memory.error} onRetry={refreshMemory} /> : <SkeletonList label="Carregando memória" />)}
      {all?.length === 0 && <EmptyState icon="memory" title="Sua memória está vazia" text="Guarde um texto, link, arquivo ou áudio para começar." action={<Link href="/aprender" className="sb-btn sb-btn-primary">Ensinar algo</Link>} />}
      {!!all?.length && <>
        <TextField label="Buscar na memória" hideLabel icon="search" type="search" placeholder="Buscar na minha memória…" value={search} onChange={(e) => { setSearch(e.target.value); setShown(PAGE) }} />
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1"><FilterChips label="Estado" value={state} options={STATES} onChange={(v) => { setState(v); setShown(PAGE) }} /></div>
          <Menu label={extraFilters ? `Mais filtros (${extraFilters} ativo${extraFilters > 1 ? 's' : ''})` : 'Mais filtros'}
            trigger={<span className={`relative flex h-[38px] w-[38px] items-center justify-center rounded-full border ${extraFilters ? 'border-gold text-gold' : 'border-line text-soft'}`}>
              <Icon name="filter" size={18} />{!!extraFilters && <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-[#14100A]">{extraFilters}</span>}
            </span>}>
            {(close) => <>
              <button role="menuitemcheckbox" aria-checked={onlyFav} type="button" className="sb-menu-item" onClick={() => { setOnlyFav((v) => !v); setShown(PAGE); close() }}>
                <Icon name="star" size={18} filled={onlyFav} className={onlyFav ? 'text-gold' : ''} />Só favoritos</button>
              <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Tipo</p>
              {KINDS.map((k) => (
                <button key={k.value} role="menuitemradio" aria-checked={kind === k.value} type="button" className="sb-menu-item" onClick={() => { setKind(k.value); setShown(PAGE); close() }}>
                  <Icon name="check" size={18} className={kind === k.value ? 'text-gold' : 'opacity-0'} />{k.label}</button>
              ))}
            </>}
          </Menu>
        </div>
        {list.length === 0 && <EmptyState icon="search" title="Nada encontrado" text="Nenhum conhecimento com essa busca e esses filtros." action={<Button small onClick={resetFilters}>Limpar filtros</Button>} />}
        <ul className="flex flex-col gap-3">
          {list.slice(0, shown).map((f) => {
            const k = KIND[f.sourceType] ?? KIND.text
            const n = connections.get(f.id) ?? 0
            const st = stateInfo(f.state)
            const title = f.source || 'Sem fonte'
            return (
              <li key={f.id}><Card className="flex items-start gap-3.5 p-3 md:gap-4">
                <span aria-hidden="true" className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-xl border border-line md:h-[88px] md:w-[104px]"
                  style={{ color: k.color, background: `radial-gradient(circle at 50% 45%, ${k.color}40, #0A111D 72%)` }}><Icon name={k.icon} size={36} /></span>
                <div className="min-w-0 flex-1 py-0.5">
                  <h2 className="line-clamp-1 break-words font-semibold">{title}</h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                    {st && <Badge tone={st.tone}>{st.label}</Badge>}
                    {f.topics?.slice(0, st ? 2 : 3).map((t) => <Badge key={t}>{t}</Badge>)}
                  </div>
                  <p className="mt-1.5 line-clamp-2 break-words text-sm leading-relaxed text-soft">{f.text}</p>
                  <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
                    <span className="flex items-center gap-1.5"><Icon name="calendar" size={15} />{new Date(f.createdAt).toLocaleDateString('pt-BR')}</span>
                    <span className="flex items-center gap-1.5"><Icon name={k.icon} size={15} />{k.label}</span>
                    <span className="flex items-center gap-1.5"><Icon name="graph" size={15} />{n} {n === 1 ? 'conexão' : 'conexões'}</span>
                  </p>
                </div>
                <div className="flex shrink-0 items-center">
                  <button type="button" aria-pressed={!!f.favorite} aria-label={`Favorito: ${title}`} disabled={saving === f.id}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-gold hover:bg-white/5 disabled:opacity-50" onClick={() => mark(f, { favorite: !f.favorite })}>
                    <Icon name="star" size={21} filled={!!f.favorite} />
                  </button>
                  <Menu label={`Opções: ${title}`} trigger={<span className="flex h-9 w-7 items-center justify-center text-soft">{deleting === f.id ? <Icon name="spinner" size={18} /> : <Icon name="more" size={18} />}</span>}>
                    {(close) => <>
                      <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Estado</p>
                      {FRAGMENT_STATES.map((o) => (
                        <button key={o.value} role="menuitemradio" aria-checked={f.state === o.value} type="button" className="sb-menu-item" onClick={() => { close(); void mark(f, { state: o.value }) }}>
                          <Icon name="check" size={18} className={f.state === o.value ? 'text-gold' : 'opacity-0'} />{o.label}</button>
                      ))}
                      {st && <button role="menuitem" type="button" className="sb-menu-item" onClick={() => { close(); void mark(f, { state: null }) }}><Icon name="close" size={18} />Tirar estado</button>}
                      <div className="my-1 border-t border-line" />
                      <button role="menuitem" type="button" className="sb-menu-item !text-danger-text" onClick={() => { close(); void remove(f.id) }}><Icon name="trash" size={18} />Apagar</button>
                    </>}
                  </Menu>
                </div>
              </Card></li>
            )
          })}
        </ul>
        {list.length > shown && <Button className="self-center" onClick={() => setShown((s) => s + PAGE)}>Mostrar mais ({(list.length - shown).toLocaleString('pt-BR')})</Button>}
      </>}
    </div>
  )
}
