'use client'

import ForceGraph2D, { type ForceGraphMethods } from 'react-force-graph-2d'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorText } from './api'
import { EmptyState, ErrorState } from './ui'

// ForceGraph2D usa canvas: só roda no navegador (a tela /grafo importa este arquivo com ssr: false).

interface GraphNode {
  id: string
  label: string
  count: number
  x?: number
  y?: number
}

interface GraphLink {
  source: string | GraphNode
  target: string | GraphNode
  value: number
}

interface GraphData {
  nodes: GraphNode[]
  links: GraphLink[]
}

const PALETTE = ['#F5B942', '#38BDF8', '#22C55E', '#A78BFA', '#F472B6', '#FB923C', '#2DD4BF', '#FFD778']

function colorFor(label: string) {
  let hash = 0
  for (let i = 0; i < label.length; i++) hash = label.charCodeAt(i) + ((hash << 5) - hash)
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

export default function TopicGraph() {
  const [data, setData] = useState<GraphData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [hovered, setHovered] = useState<GraphNode | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const graphRef = useRef<ForceGraphMethods | undefined>(undefined)
  const fitted = useRef(false)
  const [dims, setDims] = useState({ width: 700, height: 480 })

  const load = useCallback(() => {
    setError(null)
    api<GraphData>('/api/vault/graph').then(setData).catch((e) => setError(errorText(e)))
  }, [])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!containerRef.current) return
    const ro = new ResizeObserver(() => {
      if (containerRef.current) {
        setDims({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        })
      }
    })
    ro.observe(containerRef.current)
    return () => ro.disconnect()
  }, [data])

  if (error) return <ErrorState text={error} onRetry={load} />
  if (!data) return <div role="status" aria-label="Carregando grafo" className="sb-skeleton min-h-[420px] flex-1" />
  if (data.nodes.length === 0) return <EmptyState icon="graph" title="Nenhum tópico ainda" text="Quando você ensinar algo, os tópicos e as ligações entre eles aparecem aqui." />

  return (
    <div className="relative min-h-[420px] w-full flex-1" ref={containerRef}>
      {hovered && (
        <div className="absolute top-3 left-3 z-10 bg-raised border border-line rounded-xl px-4 py-2 text-sm pointer-events-none">
          <span className="font-semibold text-gold">{hovered.label}</span>
          <span className="text-muted ml-2">{hovered.count} fragmento{hovered.count !== 1 ? 's' : ''}</span>
        </div>
      )}

      <div className="absolute inset-0 overflow-hidden"><ForceGraph2D
        ref={graphRef}
        // Enquadra tudo uma vez, ao assentar; depois o zoom é da pessoa.
        onEngineStop={() => { if (!fitted.current) { fitted.current = true; graphRef.current?.zoomToFit(400, 60) } }}
        width={dims.width}
        height={dims.height}
        graphData={data}
        backgroundColor="#151A24"
        nodeLabel={(node) => `${(node as GraphNode).label} (${(node as GraphNode).count})`}
        nodeVal={(node) => Math.sqrt((node as GraphNode).count) * 3 + 2}
        nodeColor={(node) => colorFor((node as GraphNode).label)}
        nodeCanvasObject={(node, ctx, globalScale) => {
          const n = node as GraphNode & { x: number; y: number }
          const r = Math.sqrt(n.count) * 3 + 4
          // Circle
          ctx.beginPath()
          ctx.arc(n.x, n.y, r, 0, 2 * Math.PI)
          ctx.fillStyle = colorFor(n.label)
          ctx.fill()
          // Label (apenas quando o zoom está razoável)
          if (globalScale >= 0.7) {
            const fontSize = Math.min(14, Math.max(9, r * 1.1)) / globalScale
            ctx.font = `${fontSize}px sans-serif`
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillStyle = '#F8FAFC'
            ctx.fillText(n.label, n.x, n.y + r + fontSize * 0.8)
          }
        }}
        linkColor={() => '#3A465A'}
        linkWidth={(link) => Math.log1p((link as GraphLink).value) * 1.5}
        linkDirectionalParticles={(link) => Math.min((link as GraphLink).value, 4)}
        linkDirectionalParticleColor={() => '#F5B942'}
        linkDirectionalParticleWidth={1.5}
        onNodeHover={(node) => setHovered((node as GraphNode | null))}
        cooldownTicks={100}
        d3AlphaDecay={0.02}
        d3VelocityDecay={0.3}
      /></div>
    </div>
  )
}
