'use client'

import dynamic from 'next/dynamic'
import { Card, PageHeader } from '../../components/ui'

const TopicGraph = dynamic(() => import('../../components/TopicGraph'), { ssr: false })

export default function GraphPage() {
  return (
    <div className="flex flex-1 flex-col gap-5">
      <PageHeader title="Grafo" subtitle="Veja como os tópicos da sua memória se relacionam." />
      <Card className="flex min-h-[420px] flex-1 flex-col overflow-hidden"><TopicGraph /></Card>
      <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-muted">
        <li>Tamanho do ponto: quantidade de fragmentos</li>
        <li>Espessura da linha: quantas vezes os tópicos aparecem juntos</li>
      </ul>
    </div>
  )
}
