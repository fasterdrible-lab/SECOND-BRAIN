'use client'

import dynamic from 'next/dynamic'
import { Card, PageHeader } from '../../components/ui'

const TopicGraph = dynamic(() => import('../../components/TopicGraph'), { ssr: false })

export default function GraphPage() {
  return (
    <div className="flex flex-1 flex-col gap-5">
      <PageHeader title="Grafo de Conhecimentos" icon="graph" subtitle="Veja como seus conhecimentos se relacionam." />
      <Card className="flex min-h-[440px] flex-1 flex-col overflow-hidden"><TopicGraph /></Card>
      <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-muted">
        <li>Círculo dourado: o tópico mais presente na sua memória</li>
        <li>Linha mais grossa: tópicos que aparecem juntos mais vezes</li>
      </ul>
    </div>
  )
}
