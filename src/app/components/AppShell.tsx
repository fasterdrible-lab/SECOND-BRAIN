'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useSyncExternalStore } from 'react'
import { AppProvider, logout, useApp } from './AppContext'
import { Icon, type IconName } from './icons'
import { FeedbackProvider, Menu, Modal, Tooltip } from './ui'

// Só entram módulos que funcionam. Diário e Revisão aparecem aqui quando as tarefas deles ficarem prontas.
const MODULES: { href: string; label: string; icon: IconName; mobile?: boolean }[] = [
  { href: '/', label: 'Perguntar', icon: 'ask', mobile: true },
  { href: '/aprender', label: 'Aprender', icon: 'learn', mobile: true },
  { href: '/memoria', label: 'Memória', icon: 'memory', mobile: true },
  { href: '/grafo', label: 'Grafo', icon: 'graph' },
  { href: '/historico', label: 'Histórico', icon: 'history', mobile: true },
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
  const current = (href: string) => path === href ? 'page' as const : undefined

  return (
    <div className="flex min-h-dvh">
      <a href="#conteudo" className="sb-btn sb-btn-primary fixed left-3 top-3 z-[70] -translate-y-24 focus:translate-y-0">Ir para o conteúdo</a>

      {/* Computador */}
      <aside className={`sticky top-0 z-30 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface p-3 transition-[width] duration-200 md:flex ${collapsed ? 'w-[70px]' : 'w-[236px]'}`}>
        <div className={`mb-5 flex items-center gap-3 pt-2 ${collapsed ? 'justify-center' : 'px-2'}`}>
          <Logo size={collapsed ? 40 : 44} />
          {!collapsed && <span className="text-[15px] font-bold leading-tight">Second<br /><span className="text-gold">Brain</span></span>}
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
        <AccountMenu compact={collapsed} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Celular */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/95 px-4 pb-2 pt-[max(8px,env(safe-area-inset-top))] backdrop-blur md:hidden">
          <Link href="/" className="flex items-center gap-2.5" aria-label="Início">
            <Logo size={36} /><span className="text-[15px] font-bold">Second <span className="text-gold">Brain</span></span>
          </Link>
          <AccountMenu compact top />
        </header>

        <main id="conteudo" tabIndex={-1} className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-5 outline-none md:px-8 md:pb-10 md:pt-8">
          {children}
        </main>

        <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
          {MODULES.filter((m) => m.mobile).map((m) => (
            <Link key={m.href} href={m.href} className="sb-tab" aria-current={current(m.href)}><Icon name={m.icon} size={22} />{m.label}</Link>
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

function Logo({ size }: { size: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.png" alt="Second Brain" width={size} height={size} className="shrink-0 rounded-full" style={{ width: size, height: size }} />
}

function AccountMenu({ compact, top }: { compact?: boolean; top?: boolean }) {
  const { user } = useApp()
  const name = user.data?.name ?? ''
  return (
    <Menu label="Minha conta" up={!top} align={top ? 'right' : 'left'} trigger={<>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold text-sm font-bold text-bg" aria-hidden="true">{name.charAt(0).toUpperCase() || '·'}</span>
      {!compact && <><span className="min-w-0 flex-1 truncate text-left text-sm text-soft">{name || 'Carregando…'}</span><Icon name="chevron" size={16} className="text-muted" /></>}
    </>}>
      {(close) => <>
        {user.data && <p className="truncate border-b border-line px-3 pb-2 pt-1 text-xs text-muted">{user.data.email}</p>}
        <Link role="menuitem" href="/configuracoes" className="sb-menu-item mt-1" onClick={close}><Icon name="settings" size={18} />Configurações</Link>
        <button type="button" role="menuitem" className="sb-menu-item" onClick={logout}><Icon name="logout" size={18} />Sair</button>
      </>}
    </Menu>
  )
}
