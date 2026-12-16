// Ilustração discreta de conexões neurais (decorativa; não representa dados do usuário).
const NODES: [number, number, 'g' | 'c'][] = [
  [40, 150, 'c'], [130, 70, 'c'], [150, 220, 'g'], [250, 130, 'c'], [300, 40, 'g'], [330, 250, 'c'], [420, 170, 'g'],
  [480, 70, 'c'], [540, 260, 'c'], [600, 140, 'g'], [690, 50, 'c'], [720, 220, 'c'], [770, 130, 'g'],
]
const LINKS = [[0, 1], [0, 2], [1, 3], [2, 3], [1, 4], [3, 4], [3, 5], [2, 5], [3, 6], [4, 7], [5, 6], [6, 7], [6, 8], [6, 9], [7, 9], [7, 10], [8, 9], [8, 11], [9, 10], [9, 11], [10, 12], [11, 12]]

export function NeuralLines({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 800 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={className}>
      {LINKS.map(([a, b]) => (
        <line key={`${a}-${b}`} x1={NODES[a][0]} y1={NODES[a][1]} x2={NODES[b][0]} y2={NODES[b][1]} stroke="#38BDF8" strokeOpacity="0.16" />
      ))}
      {NODES.map(([x, y, c], i) => (
        <circle key={i} cx={x} cy={y} r={c === 'g' ? 3 : 2.2} fill={c === 'g' ? '#F5B942' : '#38BDF8'} className="sb-node" style={{ animationDelay: `${i * 0.3}s` }} />
      ))}
    </svg>
  )
}
