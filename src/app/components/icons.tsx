// Ícones do design system (Tarefa 2.2): um só traço e tamanho, sem biblioteca externa.
// São decorativos (aria-hidden); o nome acessível vem do botão ou link que os contém.
const PATHS = {
  ask: 'M21 11.5a8.4 8.4 0 0 1-12.2 7.5L3 21l2-5.8A8.4 8.4 0 1 1 21 11.5Z',
  learn: 'M12 7v13M12 7C10.5 5 8 4.5 3 4.5v13c5 0 7.500.5 9 2.500 1.500-2 4-2.500 9-2.500v-13c-5 0-7.500.5-9 2.500Z',
  memory: 'm12 3 9 5-9 5-9-5 9-5ZM3 12.500l9 5 9-5M3 17l9 5 9-5',
  graph: 'M8.500 7.500 15.500 16.500M15.500 7.500 8.500 16.500M6 8.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM18 8.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM6 20.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM18 20.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z',
  history: 'M3 12a9 9 0 1 0 3-6.700L3 8M3 3v5h5M12 7v5l3.500 2',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 18.500a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM12 2.800v2.700M12 18.500v2.700M2.800 12h2.700M18.500 12h2.700M5.500 5.500l1.900 1.900M16.600 16.600l1.900 1.900M18.500 5.500l-1.900 1.900M7.400 16.600l-1.900 1.900',
  home: 'M4 11 12 4l8 7v9h-5.500v-5.500h-5V20H4v-9Z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3ZM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3',
  clip: 'm20 11.500-8.200 8.200a5 5 0 0 1-7.100-7.100l8.500-8.500a3.300 3.300 0 0 1 4.700 4.700l-8.400 8.400a1.700 1.700 0 0 1-2.400-2.400l7.700-7.600',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  stop: 'M7 7h10v10H7z',
  close: 'M6 6l12 12M18 6 6 18',
  eye: 'M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  eyeOff: 'M3 3l18 18M10.600 5.100A10.500 10.500 0 0 1 12 5c6.500 0 10 7 10 7a18 18 0 0 1-3 3.900M6.500 6.600A17 17 0 0 0 2 12s3.500 7 10 7a10 10 0 0 0 5.400-1.600M9.900 9.900a3 3 0 0 0 4.200 4.200',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20.500 20.500 16 16',
  trash: 'M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5',
  refresh: 'M20 12a8 8 0 1 1-2.300-5.700L20 8.500M20 4v4.500h-4.500',
  download: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M4 20h16',
  logout: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
  collapse: 'M4 4h16v16H4zM9.500 4v16M15.500 9.500 13 12l2.500 2.500',
  chevron: 'm6 9 6 6 6-6',
  link: 'M9.500 14.500 14.500 9.500M11 6.500l1.500-1.500a4.600 4.600 0 0 1 6.500 6.500L17.500 13M13 17.500 11.500 19A4.600 4.600 0 0 1 5 12.500L6.500 11',
  video: 'M3 6h18v12H3zM10 9.500v5l4.500-2.500z',
  file: 'M14 3H6v18h12V7l-4-4ZM14 3v4h4M9 12h6M9 16h6',
  audio: 'M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4',
  text: 'M5 5h14M12 5v14M9 19h6',
  check: 'm5 12.500 4.500 4.500L19 7.500',
  alert: 'M12 4 2.500 20h19L12 4ZM12 10v4.500M12 17.500h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01',
  plus: 'M12 5v14M5 12h14',
  topic: 'M4 9h16M4 15h16M10 4 8 20M16 4l-2 16',
  mail: 'M3 6h18v12H3zM3.500 7l8.500 6.500L20.500 7',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 14.500v2',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.500 20.500a7.500 7.500 0 0 1 15 0',
  users: 'M9 12a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2.500 19.500a6.500 6.500 0 0 1 13 0M16 5.300a3.500 3.500 0 0 1 0 6.400M18 14a6.500 6.500 0 0 1 3.500 5.500',
  chip: 'M7 7h10v10H7zM10 10h4v4h-4zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
  shield: 'M12 3 5 6v5.500c0 4.500 3 8 7 9.500 4-1.500 7-5 7-9.500V6l-7-3ZM9 12l2.200 2.200L15 10',
  phone: 'M7 3h10v18H7zM11 18h2',
  calendar: 'M4 6h16v14H4zM4 10.500h16M8.500 3.500V7M15.500 3.500V7',
  expand: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
  volume: 'M11 5 6 9H3v6h3l5 4V5ZM15.500 8.500a5 5 0 0 1 0 7M18.500 5.500a9 9 0 0 1 0 13',
  fit: 'M12 8v8M8 12h8M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  spinner: 'M12 3a9 9 0 1 0 9 9',
  diary: 'M9 4h6v2.500H9zM9 5H6v16h12V5h-3M9 11h6M9 15h4',
  idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.600.500 1 1.200 1 2.100h5c0-.900.400-1.600 1-2.100A6 6 0 0 0 12 3Z',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.7}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"
      className={`shrink-0 ${name === 'spinner' ? 'sb-spin' : ''} ${className ?? ''}`}>
      <path d={PATHS[name]} />
    </svg>
  )
}
