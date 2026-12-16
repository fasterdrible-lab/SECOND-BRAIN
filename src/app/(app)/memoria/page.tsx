'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { api, errorText } from '../../components/api'
import { useApp } from '../../components/AppContext'
import { Button, Card, EmptyState, ErrorState, FilterChips, IconButton, PageHeader, SkeletonList, TextField, useFeedback } from '../../components/ui'

const KINDS = [{ value: 'all', label: 'Todos' }, { value: 'text', label: 'Textos' }, { value: 'file', label: 'Arquivos' }, { value: 'url', label: 'Links' }, { value: 'voice', label: 'Áudios' }] as const
type Kind = typeof KINDS[number]['value']
const KIND_LABEL: Record<string, string> = { text: 'Texto', file: 'Arquivo', url: 'Link', voice: 'Áudio' }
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
      <PageHeader title="Memória" subtitle={all ? `${all.length.toLocaleString('pt-BR')} ${all.length === 1 ? 'fragmento guardado' : 'fragmentos guardados'}.` : 'Sua biblioteca de conhecimentos.'}
        actions={<>
          <Link href="/aprender" className="sb-btn sb-btn-primary sb-btn-sm">Novo</Link>
          {!!all?.length && <>
            <a href="/api/vault/export?format=json" download className="sb-btn sb-btn-secondary sb-btn-sm">Exportar JSON</a>
            <a href="/api/vault/export?format=markdown" download className="sb-btn sb-btn-secondary sb-btn-sm">Exportar MD</a>
            <Button small variant="danger" onClick={clear}>Limpar tudo</Button>
          </>}
        </>} />

      {!all && (memory.error ? <ErrorState text={memory.error} onRetry={refreshMemory} /> : <SkeletonList label="Carregando memória" />)}
      {all?.length === 0 && <EmptyState icon="memory" title="Sua memória está vazia" text="Guarde um texto, link, arquivo ou áudio para começar." action={<Link href="/aprender" className="sb-btn sb-btn-primary">Ensinar algo</Link>} />}
      {!!all?.length && <>
        <TextField label="Buscar na memória" hideLabel type="search" placeholder="Buscar na minha memória…" value={search} onChange={(e) => { setSearch(e.target.value); setShown(PAGE) }} />
        <FilterChips label="Tipo" value={kind} options={[...KINDS]} onChange={(v) => { setKind(v); setShown(PAGE) }} />
        {list.length === 0 && <EmptyState icon="search" title="Nada encontrado" text="Nenhum fragmento com essa busca e esse filtro." action={<Button small onClick={() => { setSearch(''); setKind('all') }}>Limpar busca</Button>} />}
        <ul className="flex flex-col gap-3">
          {list.slice(0, shown).map((f) => (
            <li key={f.id}><Card className="flex items-start gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="line-clamp-3 break-words text-[14.5px] leading-relaxed">{f.text}</p>
                <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
                  <span className="break-words text-gold">{f.source || 'sem fonte'}</span>
                  <span>{new Date(f.createdAt).toLocaleDateString('pt-BR')}</span>
                  <span>{KIND_LABEL[f.sourceType] ?? f.sourceType}</span>
                  {!!f.topics?.length && <span>{f.topics.join(' · ')}</span>}
                </p>
              </div>
              <IconButton label="Apagar fragmento" icon="trash" small tip={false} loading={deleting === f.id} onClick={() => remove(f.id)} />
            </Card></li>
          ))}
        </ul>
        {list.length > shown && <Button className="self-center" onClick={() => setShown((s) => s + PAGE)}>Mostrar mais ({(list.length - shown).toLocaleString('pt-BR')})</Button>}
      </>}
    </div>
  )
}
