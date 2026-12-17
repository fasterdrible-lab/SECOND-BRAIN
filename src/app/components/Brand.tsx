// Marca e mascote (mockup docs/design/nova-cara-v2.png). O emblema é o logotipo oficial do proprietário.

/** Logo "S" dos mockups: `mark` com o cérebro (login, abertura); `icon` só o S (menu, topo, avatar). */
export function Emblem({ size, className, variant = 'mark' }: { size: number; className?: string; variant?: 'mark' | 'icon' }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={variant === 'icon' ? '/logo-s.svg' : '/logo.svg'} alt="Second Brain" width={size} height={size} style={{ width: size, height: size }} className={`shrink-0 ${className ?? ''}`} />
}

/** Logo pequeno dentro do anel dourado, ao lado das respostas do SB. */
export function SbAvatar() {
  return <span className="sb-avatar flex h-10 w-10 shrink-0 items-center justify-center bg-surface"><Emblem variant="icon" size={28} /></span>
}

/** SECOND em prata sobre BRAIN em ouro. */
export function Wordmark({ className }: { className?: string }) {
  return <span className={`block font-bold uppercase leading-[1.05] tracking-wide ${className ?? ''}`}><span className="sb-silver block">Second</span><span className="sb-goldtext block">Brain</span></span>
}

export function SbName({ className }: { className?: string }) {
  return <span className={`block text-left leading-tight ${className ?? ''}`}><span className="block text-xl font-bold">SB</span><span className="block text-[15px] text-soft">Éss Bí</span></span>
}

/** Mascote SB, desenhado em SVG (decorativo). */
export function Mascot({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id="m-metal" cx="38%" cy="22%" r="85%"><stop offset="0" stopColor="#FFFFFF" /><stop offset=".5" stopColor="#C3CFDE" /><stop offset="1" stopColor="#5D6C82" /></radialGradient>
        <linearGradient id="m-ouro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFE29A" /><stop offset="1" stopColor="#D9912A" /></linearGradient>
        <radialGradient id="m-visor" cx="50%" cy="30%" r="80%"><stop offset="0" stopColor="#15233B" /><stop offset="1" stopColor="#05080F" /></radialGradient>
        <radialGradient id="m-olho"><stop offset="0" stopColor="#E6F8FF" /><stop offset=".45" stopColor="#5CCBFF" /><stop offset="1" stopColor="#1C8FE0" /></radialGradient>
        <filter id="m-brilho" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="3.5" /></filter>
      </defs>
      <path d="M34 118c2-17 12-25 26-25s24 8 26 25Z" fill="url(#m-metal)" />
      <circle cx="60" cy="108" r="5" fill="#38BDF8" filter="url(#m-brilho)" /><circle cx="60" cy="108" r="3.200" fill="#BFEBFF" />
      <path d="M17 52C18 26 37 10 60 10s42 16 43 42" fill="none" stroke="url(#m-ouro)" strokeWidth="5" strokeLinecap="round" />
      <rect x="18" y="20" width="84" height="76" rx="37" fill="url(#m-metal)" />
      <rect x="27" y="35" width="66" height="47" rx="23" fill="url(#m-visor)" stroke="#2B3D59" />
      <path d="M35 47c6-7 16-8 24-8" fill="none" stroke="#FFFFFF" strokeOpacity=".16" strokeWidth="4" strokeLinecap="round" />
      {[47, 73].map((x) => <g key={x}><circle cx={x} cy="58" r="10" fill="#38BDF8" filter="url(#m-brilho)" className="sb-node" /><circle cx={x} cy="58" r="7.500" fill="url(#m-olho)" /></g>)}
      {[8, 98].map((x) => <g key={x}><rect x={x} y="43" width="14" height="32" rx="7" fill="url(#m-ouro)" /><rect x={x + 4.500} y="49" width="5" height="20" rx="2.500" fill="#8A5A17" fillOpacity=".55" /></g>)}
    </svg>
  )
}

/** Ondas douradas do rodapé (login e abertura). */
export function GoldWaves({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 800 200" preserveAspectRatio="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="onda" x1="0" x2="1"><stop offset="0" stopColor="#F5B942" stopOpacity=".15" /><stop offset=".45" stopColor="#FFD778" /><stop offset="1" stopColor="#F5B942" stopOpacity=".2" /></linearGradient>
        <filter id="onda-brilho" x="-10%" y="-60%" width="120%" height="220%"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      {['M0 120C140 30 260 180 400 110S660 40 800 130', 'M0 90C160 170 280 50 420 120S680 170 800 70', 'M0 140C180 90 300 130 440 95S700 110 800 100'].map((d, i) => (
        <g key={d} fill="none" stroke="url(#onda)"><path d={d} strokeWidth="5" strokeOpacity=".45" filter="url(#onda-brilho)" /><path d={d} strokeWidth={i === 2 ? 1 : 1.800} vectorEffect="non-scaling-stroke" /></g>
      ))}
    </svg>
  )
}
