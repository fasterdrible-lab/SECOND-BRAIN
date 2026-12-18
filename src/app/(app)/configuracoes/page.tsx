'use client'

import { useState } from 'react'
import { useApp } from '../../components/AppContext'
import { Icon } from '../../components/icons'
import { ProfilePanel, SessionsPanel } from '../../components/settings/Account'
import { AiSettingsPanel, EmbeddingIndexPanel } from '../../components/settings/Ai'
import { FoldSection, Section } from '../../components/settings/Section'
import { GoogleLoginPanel } from '../../components/settings/GoogleLogin'
import { MailPanel } from '../../components/settings/Mail'
import { UsersPanel } from '../../components/settings/Users'
import { CloudVoicePanel, VoiceChoicePanel } from '../../components/settings/Voice'
import { YoutubeProxyPanel } from '../../components/settings/YoutubeProxy'
import { PageHeader } from '../../components/ui'

// "Meu assistente SB" (mockup 11) tem por enquanto só a voz; idioma e ativação por voz ainda não existem.
export default function SettingsPage() {
  const { user, refreshProviders } = useApp()
  const [sessionsVersion, setSessionsVersion] = useState(0)
  const admin = user.data?.role === 'admin'
  return (
    <div className="flex w-full max-w-3xl flex-col gap-3">
      <div className="mb-3"><PageHeader title="Configurações" icon="settings" subtitle="Personalize o seu Second Brain." /></div>
      <FoldSection icon="volume" title="Meu assistente SB" text="A voz que lê as respostas"><VoiceChoicePanel /></FoldSection>
      <FoldSection icon="user" title="Perfil e conta" text="Seus dados e sua senha"><ProfilePanel onPasswordChanged={() => setSessionsVersion((v) => v + 1)} /></FoldSection>
      {admin && <FoldSection icon="chip" title="Inteligência artificial" text="Provedores, modelos e chaves de API"><div className="flex flex-col gap-7"><AiSettingsPanel onSaved={refreshProviders} /><div className="border-t border-line pt-5"><CloudVoicePanel /></div><div className="border-t border-line pt-5"><YoutubeProxyPanel /></div></div></FoldSection>}
      {admin && <FoldSection icon="memory" title="Memória e busca" text="Indexação dos conhecimentos"><EmbeddingIndexPanel /></FoldSection>}
      <FoldSection icon="shield" title="Privacidade e segurança" text="Sessões abertas e cópia dos seus dados">
        <div className="flex flex-col gap-7">
          <SessionsPanel version={sessionsVersion} />
          <Section label="Exportar memória" title="Exportar memória" text="Baixe uma cópia de tudo o que você guardou.">
            <div className="flex flex-wrap gap-2">
              <a href="/api/vault/export?format=json" download className="sb-btn sb-btn-secondary sb-btn-sm"><Icon name="download" size={16} />JSON</a>
              <a href="/api/vault/export?format=markdown" download className="sb-btn sb-btn-secondary sb-btn-sm"><Icon name="download" size={16} />Markdown</a>
            </div>
          </Section>
        </div>
      </FoldSection>
      {admin && <FoldSection icon="users" title="Usuários" text="Aprove contas, ajuste perfis e redefina senhas"><div className="flex flex-col gap-7"><UsersPanel /><div className="border-t border-line pt-5"><MailPanel /></div><div className="border-t border-line pt-5"><GoogleLoginPanel /></div></div></FoldSection>}
      <FoldSection icon="phone" title="Aplicativo" text="Sobre o Second Brain">
        <p className="text-sm leading-relaxed text-soft">O Second Brain aprende o que você ensina por texto, voz, arquivos, links e áudios, e lembra quando você pergunta.</p>
        <p className="mt-3 text-xs text-muted">© 2026 HEXAGON TECNOLOGIA. Todos os direitos reservados.</p>
      </FoldSection>
    </div>
  )
}
