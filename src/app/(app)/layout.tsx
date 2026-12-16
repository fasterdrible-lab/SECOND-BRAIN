import { AppShell } from '../components/AppShell'

// O Next mantém o layout montado ao navegar entre as telas do grupo: a conversa e o que está
// sendo ensinado não se perdem. O acesso é protegido em src/proxy.ts.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>
}
