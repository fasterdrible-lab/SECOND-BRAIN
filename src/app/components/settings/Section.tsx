'use client'

import { useState } from 'react'
import { Icon, type IconName } from '../icons'

/** Categoria das Configurações (mockup 11). Só monta, e só busca dados, quando aberta. */
export function FoldSection({ title, text, icon, children }: { title: string; text: string; icon: IconName; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={`sb-card transition-colors ${open ? '!border-gold/50' : 'hover:!border-gold/50'}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-4 rounded-2xl p-4 text-left md:px-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-gold"><Icon name={icon} size={23} /></span>
        <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="mt-0.5 block text-[13px] text-muted">{text}</span></span>
        <Icon name="chevron" className={`text-soft transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && <div className="border-t border-line p-4 md:p-5">{children}</div>}
    </div>
  )
}

/** Bloco com título dentro de uma categoria. */
export function Section({ title, text, children, label }: { title?: string; text?: string; children: React.ReactNode; label: string }) {
  return (
    <section aria-label={label}>
      {title && <h2 className="font-semibold">{title}</h2>}
      {text && <p className="mt-1 text-[13px] text-muted">{text}</p>}
      <div className={title || text ? 'mt-4' : ''}>{children}</div>
    </section>
  )
}
