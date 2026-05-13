'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'

// ForceGraph2D usa canvas e WebGL — deve rodar apenas no browser
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), { ssr: false })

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

const PALETTE = [
  '#8b5cf6', '#6366f1', '#3b82f6', '#06b6d4',
  '#10b981', '#f59e0b', '#ef4444', '#ec4899',
]

function colorFor(label: string) {
  let hash = 0
  for (let i = 0; i < label.length; i++) hash = label.charCodeAt(i) + ((hash << 5) - hash)
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

export default function TopicGraph() {
  const [data, setData] = useState<GraphData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [hovered, setHovered] = useState<GraphNode | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [dims, setDims] = useState({ width: 700, height: 480 })

  useEffect(() => {
    fetch('/api/vault/graph')
      .then((r) => r.json())
      .then((d: GraphData) => {
        if ((d as { error?: string }).error) throw new Error((d as { error?: string }).error)
        setData(d)
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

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
  }, [])

  if (loading) return (
    <div className="flex items-center justify-center h-64 text-gray-500 text-sm">
      Carregando grafo...
    </div>
  )

  if (error) return (
    <div className="flex items-center justify-center h-64 text-red-400 text-sm">
      ❌ {error}
    </div>
  )

  if (!data || data.nodes.length === 0) return (
    <div className="flex items-center justify-center h-64 text-gray-500 text-sm">
      Nenhum tópico encontrado. Ingira conteúdo primeiro.
    </div>
  )

  return (
    <div className="relative w-full" style={{ height: 480 }} ref={containerRef}>
      {hovered && (
        <div className="absolute top-3 left-3 z-10 bg-gray-900 border border-gray-700 rounded-xl px-4 py-2 text-sm pointer-events-none">
          <span className="font-semibold text-violet-300">{hovered.label}</span>
          <span className="text-gray-400 ml-2">{hovered.count} fragmento{hovered.count !== 1 ? 's' : ''}</span>
        </div>
      )}

      <ForceGraph2D
        width={dims.width}
        height={dims.height}
        graphData={data}
        backgroundColor="#0f0f0f"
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
            ctx.fillStyle = '#ffffff'
            ctx.fillText(n.label, n.x, n.y + r + fontSize * 0.8)
          }
        }}
        linkColor={() => '#374151'}
        linkWidth={(link) => Math.log1p((link as GraphLink).value) * 1.5}
        linkDirectionalParticles={(link) => Math.min((link as GraphLink).value, 4)}
        linkDirectionalParticleColor={() => '#8b5cf6'}
        linkDirectionalParticleWidth={1.5}
        onNodeHover={(node) => setHovered((node as GraphNode | null))}
        cooldownTicks={100}
        d3AlphaDecay={0.02}
        d3VelocityDecay={0.3}
      />
    </div>
  )
}
