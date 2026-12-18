'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { api } from './api'
import { AppProvider, logout, useApp } from './AppContext'
import { Emblem, Wordmark } from './Brand'
import { Icon, type IconName } from './icons'
import { FeedbackProvider, Menu, Modal, Tooltip } from './ui'

// Só entram módulos que funcionam.
const MODULES: { href: string; label: string; icon: IconName; mobile?: boolean }[] = [
  { href: '/', label: 'Perguntar', icon: 'ask', mobile: true },
  { href: '/aprender', label: 'Aprender', icon: 'learn', mobile: true },
  { href: '/memoria', label: 'Memória', icon: 'memory', mobile: true },
  { href: '/grafo', label: 'Grafo', icon: 'graph' },
  { href: '/historico', label: 'Histórico', icon: 'history' },
  { href: '/diario', label: 'Diário', icon: 'diary', mobile: true },
  { href: '/revisao', label: 'Revisão', icon: 'review' },
  { href: '/configuracoes', label: 'Configurações', icon: 'settings' },
]

// Menu recolhido: preferência deste aparelho.
const KEY = 'sb:menu-recolhido'
const listeners = new Set<() => void>()
const readCollapsed = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
function useCollapsed(): [boolean, () => void] {
  const value = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb) }, readCollapsed, () => false)
  return [value, () => { try { localStorage.setItem(KEY, value ? '0' : '1') } catch { /* navegação privada */ } listeners.forEach((l) => l()) }]
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return <FeedbackProvider><AppProvider><Frame>{children}</Frame></AppProvider></FeedbackProvider>
}

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  const [collapsed, toggle] = useCollapsed()
  const [more, setMore] = useState(false)
  const router = useRouter()
  // Primeiro acesso: conta nova, sem nada guardado, vai uma vez para /bem-vindo. Se a consulta falhar,
  // a pessoa só não vê as boas-vindas; o app segue normal. O atalho de voz (?voz=1) não é interrompido.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('voz')) return
    api<{ show: boolean }>('/api/onboarding').then((d) => { if (d.show) router.replace('/bem-vindo') }).catch(() => {})
  }, [router])
  const current = (href: string) => path === href ? 'page' as const : undefined

  return (
    <div className="flex min-h-dvh">
      <a href="#conteudo" className="sb-btn sb-btn-primary fixed left-3 top-3 z-[70] -translate-y-24 focus:translate-y-0">Ir para o conteúdo</a>

      {/* Computador */}
      <aside className={`sticky top-0 z-30 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface p-3 transition-[width] duration-200 md:flex ${collapsed ? 'w-[70px]' : 'w-[236px]'}`}>
        <div className={`mb-5 flex items-center gap-3 pt-2 ${collapsed ? 'justify-center' : 'px-2'}`}>
          <Emblem variant="icon" size={collapsed ? 40 : 46} />
          {!collapsed && <Wordmark className="text-[17px]" />}
        </div>
        <nav aria-label="Principal" className="flex flex-1 flex-col gap-1">
          {MODULES.map((m) => {
            const link = (
              <Link href={m.href} className={`sb-nav ${collapsed ? 'w-11 justify-center !px-0' : ''}`} aria-current={current(m.href)} aria-label={collapsed ? m.label : undefined}>
                <Icon name={m.icon} />{!collapsed && m.label}
              </Link>
            )
            return collapsed ? <Tooltip key={m.href} text={m.label} side="right" className="block">{link}</Tooltip> : <div key={m.href}>{link}</div>
          })}
        </nav>
        <button type="button" onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} className={`sb-nav mb-1 !text-muted ${collapsed ? 'w-11 justify-center !px-0' : ''}`}>
          <Icon name="collapse" className={collapsed ? 'rotate-180' : ''} />{!collapsed && 'Recolher menu'}
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Celular */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/95 px-4 pb-2 pt-[max(8px,env(safe-area-inset-top))] backdrop-blur md:hidden">
          <Link href="/" className="flex items-center gap-2.5" aria-label="Início">
            <Emblem variant="icon" size={36} /><span className="text-[15px] font-bold uppercase tracking-wide"><span className="sb-silver">Second</span> <span className="sb-goldtext">Brain</span></span>
          </Link>
          <AccountMenu />
        </header>
        <div className="mx-auto hidden w-full max-w-[1240px] items-center justify-end gap-1 px-8 pt-4 md:flex">
          <Link href="/memoria" aria-label="Abrir a memória para buscar" className="sb-btn sb-btn-icon sb-btn-ghost"><Icon name="search" /></Link>
          <AccountMenu />
        </div>

        <main id="conteudo" tabIndex={-1} className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-5 outline-none md:px-8 md:pb-10 md:pt-2">
          {children}
        </main>

        <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
          {MODULES.filter((m) => m.mobile).map((m) => (
            <Link key={m.href} href={m.href} className="sb-tab" aria-current={current(m.href)}><Icon name={m.href === '/' ? 'home' : m.icon} size={22} />{m.href === '/' ? 'Início' : m.label}</Link>
          ))}
          <button type="button" className="sb-tab" aria-haspopup="dialog" aria-current={MODULES.some((m) => !m.mobile && m.href === path) ? 'page' : undefined} onClick={() => setMore(true)}><Icon name="more" size={22} />Mais</button>
        </nav>
        {more && (
          <Modal title="Mais" onClose={() => setMore(false)}>
            <div className="flex flex-col gap-1">
              {MODULES.filter((m) => !m.mobile).map((m) => (
                <Link key={m.href} href={m.href} className="sb-nav" aria-current={current(m.href)} onClick={() => setMore(false)}><Icon name={m.icon} />{m.label}</Link>
              ))}
              <button type="button" className="sb-nav" onClick={logout}><Icon name="logout" />Sair</button>
            </div>
          </Modal>
        )}
      </div>
    </div>
  )
}

function AccountMenu() {
  const { user } = useApp()
  const name = user.data?.name ?? ''
  return (
    <Menu label="Minha conta" trigger={<>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1D4F9F] text-sm font-bold text-white" aria-hidden="true">{name.charAt(0).toUpperCase() || '·'}</span>
      <Icon name="chevron" size={16} className="text-muted" />
    </>}>
      {(close) => <>
        {user.data && <div className="border-b border-line px-3 pb-2.5 pt-1.5"><p className="truncate text-sm font-medium">{name}</p><p className="truncate text-xs text-muted">{user.data.email}</p></div>}
        <Link role="menuitem" href="/configuracoes" className="sb-menu-item mt-1" onClick={close}><Icon name="settings" size={18} />Configurações</Link>
        <button type="button" role="menuitem" className="sb-menu-item" onClick={logout}><Icon name="logout" size={18} />Sair</button>
      </>}
    </Menu>
  )
}
