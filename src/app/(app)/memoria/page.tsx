'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { connectionCounts } from '@/lib/memorySummary'
import { api, errorText } from '../../components/api'
import { useApp } from '../../components/AppContext'
import { Icon, type IconName } from '../../components/icons'
import { Badge, Button, Card, EmptyState, ErrorState, FilterChips, IconButton, Menu, PageHeader, SkeletonList, TextField, useFeedback } from '../../components/ui'

const KINDS = [{ value: 'all', label: 'Todos' }, { value: 'text', label: 'Textos' }, { value: 'file', label: 'Arquivos' }, { value: 'url', label: 'Links' }, { value: 'voice', label: 'Áudios' }] as const
type Kind = typeof KINDS[number]['value']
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
  const [shown, setShown] = useState(PAGE)
  const [deleting, setDeleting] = useState<string | null>(null)
  useEffect(() => { void refreshMemory() }, [refreshMemory])

  const all = memory.data?.fragments
  const list = useMemo(() => {
    const q = low(search.trim())
    return (all ?? []).filter((f) => (kind === 'all' || f.sourceType === kind)
      && (!q || [f.text, f.source, ...(f.topics ?? [])].some((t) => low(t).includes(q))))
  }, [all, search, kind])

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
        <FilterChips label="Tipo" value={kind} options={[...KINDS]} onChange={(v) => { setKind(v); setShown(PAGE) }} />
        {list.length === 0 && <EmptyState icon="search" title="Nada encontrado" text="Nenhum fragmento com essa busca e esse filtro." action={<Button small onClick={() => { setSearch(''); setKind('all') }}>Limpar busca</Button>} />}
        <ul className="flex flex-col gap-3">
          {list.slice(0, shown).map((f) => {
            const k = KIND[f.sourceType] ?? KIND.text
            const n = connections.get(f.id) ?? 0
            return (
              <li key={f.id}><Card className="flex items-start gap-3.5 p-3 md:gap-4">
                <span aria-hidden="true" className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-xl border border-line md:h-[88px] md:w-[104px]"
                  style={{ color: k.color, background: `radial-gradient(circle at 50% 45%, ${k.color}40, #0A111D 72%)` }}><Icon name={k.icon} size={36} /></span>
                <div className="min-w-0 flex-1 py-0.5">
                  <h2 className="line-clamp-1 break-words font-semibold">{f.source || 'Sem fonte'}</h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                    {f.topics?.slice(0, 3).map((t, i) => <Badge key={t} tone={i === 0 ? 'info' : undefined}>{t}</Badge>)}
                  </div>
                  <p className="mt-1.5 line-clamp-2 break-words text-sm leading-relaxed text-soft">{f.text}</p>
                  <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
                    <span className="flex items-center gap-1.5"><Icon name="calendar" size={15} />{new Date(f.createdAt).toLocaleDateString('pt-BR')}</span>
                    <span className="flex items-center gap-1.5"><Icon name={k.icon} size={15} />{k.label}</span>
                    <span className="flex items-center gap-1.5"><Icon name="graph" size={15} />{n} {n === 1 ? 'conexão' : 'conexões'}</span>
                  </p>
                </div>
                <IconButton label="Apagar fragmento" icon="trash" small tip={false} loading={deleting === f.id} onClick={() => remove(f.id)} />
              </Card></li>
            )
          })}
        </ul>
        {list.length > shown && <Button className="self-center" onClick={() => setShown((s) => s + PAGE)}>Mostrar mais ({(list.length - shown).toLocaleString('pt-BR')})</Button>}
      </>}
    </div>
  )
}
