'use client'

import ForceGraph2D, { type ForceGraphMethods } from 'react-force-graph-2d'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { filterTopicGraph, type GraphPeriod } from '@/lib/topicGraph'
import { api, errorText } from './api'
import { useApp } from './AppContext'
import { Icon } from './icons'
import { Button, EmptyState, ErrorState, IconButton, Menu, useFeedback } from './ui'

// Desenho do mockup 7: o tópico mais presente é um círculo dourado; os demais, pílulas com brilho.
// Usa canvas: só roda no navegador (a tela /grafo importa este arquivo com ssr: false).
type GraphNode = { id: string; label: string; count: number; x?: number; y?: number }
type GraphLink = { source: string | GraphNode; target: string | GraphNode; value: number }
type GraphData = { nodes: GraphNode[]; links: GraphLink[] }

const PALETTE = ['#38BDF8', '#A78BFA', '#2DD4BF', '#F5B942', '#4ADE80', '#F472B6', '#60A5FA']
const colorFor = (label: string) => {
  let h = 0
  for (let i = 0; i < label.length; i++) h = label.charCodeAt(i) + ((h << 5) - h)
  return PALETTE[Math.abs(h) % PALETTE.length]
}
const FONT = 'Inter, system-ui, sans-serif'
const PERIOD_LABEL: Record<GraphPeriod, string> = { all: 'Tudo', month: 'Últimos 30 dias', week: 'Últimos 7 dias' }

/** Imagem do grafo para compartilhar: fundo escuro, o desenho atual e o nome do app embaixo. */
async function graphImage(canvas: HTMLCanvasElement, caption: string): Promise<Blob> {
  const pad = Math.round(canvas.height * 0.09)
  const out = document.createElement('canvas')
  out.width = canvas.width; out.height = canvas.height + pad
  const ctx = out.getContext('2d')!
  const bg = ctx.createRadialGradient(out.width / 2, out.height / 2, 0, out.width / 2, out.height / 2, Math.max(out.width, out.height) * 0.7)
  bg.addColorStop(0, '#13284A'); bg.addColorStop(1, '#0A0F1A')
  ctx.fillStyle = bg; ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(canvas, 0, 0)
  ctx.fillStyle = '#F5B942'; ctx.font = `600 ${Math.round(pad * 0.32)}px ${FONT}`; ctx.textBaseline = 'middle'
  ctx.fillText('SECOND BRAIN', pad * 0.4, canvas.height + pad / 2)
  ctx.fillStyle = '#94A3B8'; ctx.textAlign = 'right'; ctx.font = `400 ${Math.round(pad * 0.28)}px ${FONT}`
  ctx.fillText(caption, out.width - pad * 0.4, canvas.height + pad / 2)
  return new Promise((ok, fail) => out.toBlob((b) => b ? ok(b) : fail(new Error('sem imagem')), 'image/png'))
}
const short = (s: string, max = 26) => s.length > max ? `${s.slice(0, max - 1)}…` : s

/** Meia largura e meia altura da pílula (estimadas pelo texto, para servirem também ao toque). */
const half = (n: GraphNode) => ({ w: short(n.label).length * 4.3 + 22, h: 15 + Math.min(Math.sqrt(n.count), 5) })
const HUB = 46

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath(); ctx.roundRect(x - w, y - h, w * 2, h * 2, h)
}
function wrap(label: string) {
  const lines: string[] = []
  for (const w of short(label, 34).split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && (last + w).length < 11) lines[lines.length - 1] = `${last} ${w}`
    else lines.push(w)
  }
  return lines.slice(0, 3)
}

export default function TopicGraph() {
  const { toast } = useFeedback()
  const { memory } = useApp()
  const [raw, setRaw] = useState<GraphData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [period, setPeriod] = useState<GraphPeriod>('all')
  const [focus, setFocus] = useState<string | null>(null)
  const [strong, setStrong] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [hovered, setHovered] = useState<GraphNode | null>(null)
  // Tocado/clicado: o cartão fica aberto (para o botão "Ver ligações deste tema" poder ser usado).
  const [picked, setPicked] = useState<GraphNode | null>(null)
  const shown = hovered ?? picked
  const [full, setFull] = useState(false)
  const [dims, setDims] = useState({ width: 700, height: 480 })
  const box = useRef<HTMLDivElement>(null)
  const graph = useRef<ForceGraphMethods | undefined>(undefined)
  const fitted = useRef(false)

  // Enquadra tudo; com poucos temas, não aproxima a ponto de cortar o desenho (o zoom com os dedos continua livre).
  const fit = useCallback(() => {
    const g = graph.current
    if (!g) return
    g.zoomToFit(400, 70)
    const cap = Math.min(2.2, Math.max(1, (box.current?.clientWidth ?? 700) / 320))
    setTimeout(() => { if (g.zoom() > cap) g.zoom(cap, 300) }, 450)
  }, [])

  const load = useCallback(() => {
    setError(null)
    api<GraphData>(`/api/vault/graph${period === 'all' ? '' : `?period=${period}`}`).then((d) => { fitted.current = false; setRaw(d) }).catch((e) => setError(errorText(e)))
  }, [period])
  useEffect(() => { load() }, [load])

  // Filtros na tela; o tema em foco some se não existir mais no período escolhido.
  const activeFocus = focus && raw?.nodes.some((n) => n.id === focus) ? focus : null
  const data = useMemo(() => raw && filterTopicGraph(raw as never, { focus: activeFocus, strong }) as unknown as GraphData, [raw, activeFocus, strong])
  // Troca de filtro: redesenha e enquadra quando o desenho assenta (e já um pouco antes, para não ficar fora da tela).
  useEffect(() => {
    fitted.current = false
    graph.current?.d3ReheatSimulation()
    const t = setTimeout(fit, 700)
    return () => clearTimeout(t)
  }, [data, fit])
  const topTopics = useMemo(() => [...(raw?.nodes ?? [])].sort((a, b) => b.count - a.count).slice(0, 8), [raw])
  const active = (period !== 'all' ? 1 : 0) + (activeFocus ? 1 : 0) + (strong ? 1 : 0)
  const reset = () => { setPeriod('all'); setFocus(null); setStrong(false) }

  const share = async () => {
    const canvas = box.current?.querySelector('canvas')
    if (!canvas) return
    setSharing(true)
    try {
      const caption = activeFocus ? `Ligações de "${short(activeFocus)}"` : `Grafo de Conhecimentos · ${PERIOD_LABEL[period]}`
      const file = new File([await graphImage(canvas, caption)], 'grafo-second-brain.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Meu grafo de conhecimentos' }) }
        catch (e) { if ((e as Error).name !== 'AbortError') throw e }
      } else {
        const url = URL.createObjectURL(file)
        const a = Object.assign(document.createElement('a'), { href: url, download: file.name })
        a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
        toast('success', 'Imagem do grafo baixada.')
      }
    } catch { toast('error', 'Não foi possível gerar a imagem do grafo.') }
    setSharing(false)
  }

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => { fitted.current = false; setDims({ width: el.clientWidth, height: el.clientHeight }); fit() })
    ro.observe(el)
    const onFull = () => setFull(document.fullscreenElement === el)
    document.addEventListener('fullscreenchange', onFull)
    return () => { ro.disconnect(); document.removeEventListener('fullscreenchange', onFull) }
  }, [data, fit])

  // Afasta as pílulas para os nomes não se sobreporem.
  const spread = useCallback((g: ForceGraphMethods | null) => {
    graph.current = g ?? undefined
    g?.d3Force('charge')?.strength(-220).distanceMax(220)
    g?.d3Force('link')?.distance(110)
  }, [])

  // Em foco, o tema escolhido é o centro dourado (mockup mobile_11).
  const hub = useMemo(() => {
    if (activeFocus) return activeFocus
    const top = [...(data?.nodes ?? [])].sort((a, b) => b.count - a.count)[0]
    return top && top.count > 1 ? top.id : null
  }, [data, activeFocus])

  if (error) return <ErrorState text={error} onRetry={load} />
  if (!data) return <div role="status" aria-label="Carregando grafo" className="sb-skeleton min-h-[440px] flex-1" />
  if (raw?.nodes.length === 0 && period === 'all') {
    const saved = memory.data?.fragments.length ?? 0
    return saved
      ? <EmptyState icon="graph" title="Seus conhecimentos ainda não têm temas" text={`Você tem ${saved.toLocaleString('pt-BR')} ${saved === 1 ? 'conhecimento guardado' : 'conhecimentos guardados'}, mas a IA não criou temas para eles. Sem temas, não há ligações para desenhar. O que você ensinar daqui em diante já recebe temas.`} />
      : <EmptyState icon="graph" title="Nenhum tópico ainda" text="Quando você ensinar algo, os tópicos e as ligações entre eles aparecem aqui." />
  }

  return (
    <div ref={box} className="relative min-h-[440px] w-full flex-1 bg-[#0A0F1A]">
      {data.nodes.length === 0 && (
        <div className="absolute inset-0 z-[5] flex flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-soft">Nenhum tópico com esses filtros.</p>
          <Button small onClick={reset}>Limpar filtros</Button>
        </div>
      )}
      {activeFocus && (
        <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-full border border-gold/50 bg-raised py-1 pl-3 pr-1 text-sm">
          <span>Tema: <strong className="text-gold">{short(activeFocus)}</strong></span>
          <IconButton label="Mostrar todos os temas" icon="close" small tip={false} onClick={() => setFocus(null)} />
        </div>
      )}
      <div className="absolute right-3 top-3 z-10 flex gap-2">
        <IconButton label="Compartilhar imagem do grafo" icon="share" small variant="secondary" loading={sharing} disabled={!data.nodes.length} onClick={share} />
        <Menu label={active ? `Filtros (${active} ativo${active > 1 ? 's' : ''})` : 'Filtros'}
          trigger={<span className={`relative flex h-9 items-center gap-1.5 rounded-xl border bg-raised px-3 text-sm font-semibold ${active ? 'border-gold text-gold' : 'border-line text-soft'}`}>
            <Icon name="filter" size={17} />Filtros{!!active && <span aria-hidden="true" className="flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-[#14100A]">{active}</span>}
          </span>}>
          {(close) => <>
            <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Período</p>
            {(Object.keys(PERIOD_LABEL) as GraphPeriod[]).map((p) => (
              <button key={p} role="menuitemradio" aria-checked={period === p} type="button" className="sb-menu-item" onClick={() => { setPeriod(p); close() }}>
                <Icon name="check" size={18} className={period === p ? 'text-gold' : 'opacity-0'} />{PERIOD_LABEL[p]}</button>
            ))}
            <div className="my-1 border-t border-line" />
            <button role="menuitemcheckbox" aria-checked={strong} type="button" className="sb-menu-item" onClick={() => { setStrong((v) => !v); close() }}>
              <Icon name="check" size={18} className={strong ? 'text-gold' : 'opacity-0'} />Só ligações fortes</button>
            {!!topTopics.length && <>
              <div className="my-1 border-t border-line" />
              <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Ver ligações de um tema</p>
              {topTopics.map((t) => (
                <button key={t.id} role="menuitemradio" aria-checked={activeFocus === t.id} type="button" className="sb-menu-item" onClick={() => { setFocus(activeFocus === t.id ? null : t.id); close() }}>
                  <Icon name="check" size={18} className={activeFocus === t.id ? 'text-gold' : 'opacity-0'} /><span className="truncate">{short(t.label)}</span></button>
              ))}
            </>}
            {!!active && <>
              <div className="my-1 border-t border-line" />
              <button role="menuitem" type="button" className="sb-menu-item" onClick={() => { reset(); close() }}><Icon name="close" size={18} />Limpar filtros</button>
            </>}
          </>}
        </Menu>
        <IconButton label="Enquadrar tudo" icon="fit" small variant="secondary" onClick={() => fit()} />
        {typeof document !== 'undefined' && document.fullscreenEnabled && (
          <IconButton label={full ? 'Sair da tela cheia' : 'Tela cheia'} icon={full ? 'close' : 'expand'} small variant="secondary" onClick={() => { void (full ? document.exitFullscreen() : box.current?.requestFullscreen()) }} />
        )}
      </div>
      {shown && (
        <div className="absolute left-3 top-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-raised px-4 py-2 text-sm sm:max-w-[55%]">
          <span className="font-semibold text-gold">{shown.label}</span>
          <span className="text-muted">{shown.count} fragmento{shown.count !== 1 ? 's' : ''}</span>
          {shown.id !== activeFocus && <button type="button" className="font-semibold text-gold underline-offset-2 hover:underline" onClick={() => { setFocus(shown.id); setHovered(null); setPicked(null) }}>Ver ligações deste tema</button>}
        </div>
      )}
      <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_center,rgb(30_64_120/0.35),transparent_70%)]">
        <ForceGraph2D
          ref={spread as never}
          width={dims.width}
          height={dims.height}
          graphData={data}
          backgroundColor="rgba(0,0,0,0)"
          nodeLabel={() => ''}
          nodeCanvasObject={(node, ctx) => {
            const n = node as GraphNode & { x: number; y: number }
            ctx.save()
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
            if (n.id === hub) {
              ctx.shadowColor = '#F5B942'; ctx.shadowBlur = 24
              ctx.beginPath(); ctx.arc(n.x, n.y, HUB, 0, 2 * Math.PI)
              ctx.fillStyle = '#1A1408'; ctx.fill()
              ctx.strokeStyle = '#FFD778'; ctx.lineWidth = 2.2; ctx.stroke()
              ctx.shadowBlur = 0
              ctx.fillStyle = '#F8FAFC'; ctx.font = `600 11px ${FONT}`
              const lines = wrap(n.label)
              lines.forEach((l, i) => ctx.fillText(l, n.x, n.y + (i - (lines.length - 1) / 2) * 13.5, HUB * 1.75))
            } else {
              const c = colorFor(n.label); const { w, h } = half(n)
              ctx.shadowColor = c; ctx.shadowBlur = 14
              pill(ctx, n.x, n.y, w, h); ctx.fillStyle = '#0E1728'; ctx.fill()
              ctx.strokeStyle = c; ctx.lineWidth = 1.3; ctx.stroke()
              ctx.shadowBlur = 0
              ctx.beginPath(); ctx.arc(n.x - w + 12, n.y, 3.5, 0, 2 * Math.PI); ctx.fillStyle = c; ctx.fill()
              ctx.fillStyle = '#F8FAFC'; ctx.font = `500 11.5px ${FONT}`
              ctx.fillText(short(n.label), n.x + 6, n.y, w * 2 - 28)
            }
            ctx.restore()
          }}
          nodePointerAreaPaint={(node, color, ctx) => {
            const n = node as GraphNode & { x: number; y: number }
            ctx.fillStyle = color
            if (n.id === hub) { ctx.beginPath(); ctx.arc(n.x, n.y, HUB, 0, 2 * Math.PI) } else { const { w, h } = half(n); pill(ctx, n.x, n.y, w, h) }
            ctx.fill()
          }}
          linkColor={() => 'rgba(245,185,66,0.55)'}
          linkWidth={(link) => 1 + Math.log1p((link as GraphLink).value)}
          linkDirectionalParticles={(link) => Math.min((link as GraphLink).value, 3)}
          linkDirectionalParticleColor={() => '#FFD778'}
          linkDirectionalParticleWidth={2.5}
          onNodeHover={(node) => setHovered(node as GraphNode | null)}
          onNodeClick={(node) => setPicked(node as GraphNode)}
          onBackgroundClick={() => setPicked(null)}
          // Enquadra tudo ao assentar; depois o zoom é da pessoa.
          onEngineStop={() => { if (!fitted.current) { fitted.current = true; fit() } }}
          cooldownTicks={120}
          d3VelocityDecay={0.3}
        />
      </div>
    </div>
  )
}
