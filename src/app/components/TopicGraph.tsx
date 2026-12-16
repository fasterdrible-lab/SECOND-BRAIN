'use client'

import ForceGraph2D, { type ForceGraphMethods } from 'react-force-graph-2d'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, errorText } from './api'
import { EmptyState, ErrorState, IconButton } from './ui'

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
  const [data, setData] = useState<GraphData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [hovered, setHovered] = useState<GraphNode | null>(null)
  const [full, setFull] = useState(false)
  const [dims, setDims] = useState({ width: 700, height: 480 })
  const box = useRef<HTMLDivElement>(null)
  const graph = useRef<ForceGraphMethods | undefined>(undefined)
  const fitted = useRef(false)

  const load = useCallback(() => {
    setError(null)
    api<GraphData>('/api/vault/graph').then(setData).catch((e) => setError(errorText(e)))
  }, [])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => { fitted.current = false; setDims({ width: el.clientWidth, height: el.clientHeight }); graph.current?.zoomToFit(300, 40) })
    ro.observe(el)
    const onFull = () => setFull(document.fullscreenElement === el)
    document.addEventListener('fullscreenchange', onFull)
    return () => { ro.disconnect(); document.removeEventListener('fullscreenchange', onFull) }
  }, [data])

  // Afasta as pílulas para os nomes não se sobreporem.
  const spread = useCallback((g: ForceGraphMethods | null) => {
    graph.current = g ?? undefined
    g?.d3Force('charge')?.strength(-220).distanceMax(220)
    g?.d3Force('link')?.distance(110)
  }, [])

  const hub = useMemo(() => {
    const top = [...(data?.nodes ?? [])].sort((a, b) => b.count - a.count)[0]
    return top && top.count > 1 ? top.id : null
  }, [data])

  if (error) return <ErrorState text={error} onRetry={load} />
  if (!data) return <div role="status" aria-label="Carregando grafo" className="sb-skeleton min-h-[440px] flex-1" />
  if (data.nodes.length === 0) return <EmptyState icon="graph" title="Nenhum tópico ainda" text="Quando você ensinar algo, os tópicos e as ligações entre eles aparecem aqui." />

  return (
    <div ref={box} className="relative min-h-[440px] w-full flex-1 bg-[#0A0F1A]">
      <div className="absolute right-3 top-3 z-10 flex gap-2">
        <IconButton label="Enquadrar tudo" icon="fit" small variant="secondary" onClick={() => graph.current?.zoomToFit(400, 40)} />
        {typeof document !== 'undefined' && document.fullscreenEnabled && (
          <IconButton label={full ? 'Sair da tela cheia' : 'Tela cheia'} icon={full ? 'close' : 'expand'} small variant="secondary" onClick={() => { void (full ? document.exitFullscreen() : box.current?.requestFullscreen()) }} />
        )}
      </div>
      {hovered && (
        <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-xl border border-line bg-raised px-4 py-2 text-sm">
          <span className="font-semibold text-gold">{hovered.label}</span>
          <span className="ml-2 text-muted">{hovered.count} fragmento{hovered.count !== 1 ? 's' : ''}</span>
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
          onNodeClick={(node) => setHovered(node as GraphNode)}
          // Enquadra tudo ao assentar; depois o zoom é da pessoa.
          onEngineStop={() => { if (!fitted.current) { fitted.current = true; graph.current?.zoomToFit(400, 40) } }}
          cooldownTicks={120}
          d3VelocityDecay={0.3}
        />
      </div>
    </div>
  )
}
