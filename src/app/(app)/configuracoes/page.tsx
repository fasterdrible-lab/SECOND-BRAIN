'use client'

import { useState } from 'react'
import { useApp } from '../../components/AppContext'
import { ProfilePanel, SessionsPanel } from '../../components/settings/Account'
import { AiSettingsPanel, EmbeddingIndexPanel } from '../../components/settings/Ai'
import { FoldSection, Section } from '../../components/settings/Section'
import { UsersPanel } from '../../components/settings/Users'
import { PageHeader } from '../../components/ui'

export default function SettingsPage() {
  const { user, refreshProviders } = useApp()
  const [sessionsVersion, setSessionsVersion] = useState(0)
  const admin = user.data?.role === 'admin'
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <PageHeader title="Configurações" subtitle="Sua conta, seus aparelhos e a inteligência artificial." />
      <ProfilePanel onPasswordChanged={() => setSessionsVersion((v) => v + 1)} />
      <SessionsPanel version={sessionsVersion} />
      <FoldSection title="Gerenciamento de usuários" text={admin ? 'Aprove contas, ajuste perfis e redefina senhas.' : 'Somente administradores têm acesso.'}><UsersPanel /></FoldSection>
      {admin && <FoldSection title="Chaves de API (IA)" text="Insira, teste e troque as chaves e os modelos dos provedores de IA."><AiSettingsPanel onSaved={refreshProviders} /></FoldSection>}
      {admin && <EmbeddingIndexPanel />}
      <Section title="Sobre">
        <p className="text-sm leading-relaxed text-soft">O Second Brain aprende o que você ensina por texto, voz, arquivos, links e áudios, e lembra quando você pergunta.</p>
        <p className="mt-3 text-xs text-muted">© 2026 HEXAGON TECNOLOGIA. Todos os direitos reservados.</p>
      </Section>
    </div>
  )
}
