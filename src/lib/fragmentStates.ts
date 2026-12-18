// Estados de um conhecimento na Memória (mockup desktop_06 / mobile_10). Sem banco: usado também na tela.
// Conhecimento novo começa sem estado; a pessoa marca quando quiser.
export const FRAGMENT_STATES = [
  { value: 'estudado', label: 'Estudado', tone: 'info' },
  { value: 'testado', label: 'Testado', tone: 'success' },
  { value: 'validado', label: 'Validado', tone: 'gold' },
  { value: 'hipotese', label: 'Hipótese', tone: 'warning' },
  { value: 'pendente', label: 'Pendente', tone: 'danger' },
] as const

export type FragmentState = typeof FRAGMENT_STATES[number]['value']

export const isFragmentState = (v: unknown): v is FragmentState =>
  typeof v === 'string' && FRAGMENT_STATES.some((s) => s.value === v)

export const stateInfo = (v: string | null | undefined) => FRAGMENT_STATES.find((s) => s.value === v) ?? null
