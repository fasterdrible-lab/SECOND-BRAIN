'use client'

import { useState } from 'react'
import { Icon } from '../icons'
import { Card } from '../ui'

export function Section({ title, text, children, label }: { title: string; text?: string; children: React.ReactNode; label?: string }) {
  return (
    <Card className="p-4 md:p-6">
      <section aria-label={label ?? title}>
        <h2 className="font-semibold">{title}</h2>
        {text && <p className="mt-1 text-[13px] text-muted">{text}</p>}
        <div className="mt-4">{children}</div>
      </section>
    </Card>
  )
}

/** Só monta (e só busca dados) quando aberta. */
export function FoldSection({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <Card>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-3 rounded-2xl p-4 text-left md:p-6">
        <span><span className="block font-semibold">{title}</span><span className="mt-1 block text-[13px] text-muted">{text}</span></span>
        <Icon name="chevron" className={`text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-line p-4 md:p-6">{children}</div>}
    </Card>
  )
}
