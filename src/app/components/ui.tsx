'use client'

// Componentes do design system (Tarefa 2.2). Aparência em globals.css; aqui, comportamento e acessibilidade.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { Icon, type IconName } from './icons'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ── Botões ───────────────────────────────────────────────────────────
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  small?: boolean
  icon?: IconName
  loading?: boolean
}
export function Button({ variant = 'secondary', small, icon, loading, disabled, className, children, type = 'button', ...props }: ButtonProps) {
  return (
    <button {...props} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cx('sb-btn', `sb-btn-${variant}`, small && 'sb-btn-sm', className)}>
      {(loading || icon) && <Icon name={loading ? 'spinner' : icon!} size={small ? 16 : 18} />}
      {children}
    </button>
  )
}

/** Botão só com ícone: o rótulo é obrigatório (nome acessível e dica). */
export function IconButton({ label, icon, variant = 'ghost', small, loading, disabled, className, tip = true, type = 'button', ...props }: Omit<ButtonProps, 'children' | 'icon'> & { label: string; icon: IconName; tip?: boolean }) {
  const btn = (
    <button {...props} type={type} disabled={disabled || loading} aria-label={label} aria-busy={loading || undefined}
      className={cx('sb-btn sb-btn-icon', `sb-btn-${variant}`, small && 'sb-btn-sm', className)}>
      <Icon name={loading ? 'spinner' : icon} size={small ? 17 : 20} />
    </button>
  )
  return tip ? <Tooltip text={label}>{btn}</Tooltip> : btn
}

export function Tooltip({ text, side = 'top', children, className }: { text: string; side?: 'top' | 'right'; children: React.ReactNode; className?: string }) {
  return (
    <span className={cx('sb-tip', `sb-tip-${side}`, className ?? 'inline-flex shrink-0')}>
      {children}
      <span className="sb-tip-text" aria-hidden="true">{text}</span>
    </span>
  )
}

// ── Campos ───────────────────────────────────────────────────────────
type FieldExtras = { label: string; error?: string | null; hint?: React.ReactNode; hideLabel?: boolean }
const FieldIcon = ({ name }: { name: IconName }) => <Icon name={name} size={19} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-soft" />
function FieldFrame({ id, label, error, hint, hideLabel, children }: FieldExtras & { id: string; children: React.ReactNode }) {
  return (
    <div className="w-full min-w-0">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1.5 block text-[13px] font-medium text-soft'}>{label}</label>
      {children}
      {error && <p id={`${id}-erro`} className="mt-1.5 text-[13px] text-danger-text">{error}</p>}
      {hint && !error && <p id={`${id}-dica`} className="mt-1.5 text-[13px] text-muted">{hint}</p>}
    </div>
  )
}
const describedBy = (id: string, error?: string | null, hint?: React.ReactNode) => error ? `${id}-erro` : hint ? `${id}-dica` : undefined

export function TextField({ label, error, hint, hideLabel, icon, id, className, ...props }: FieldExtras & { icon?: IconName } & React.InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId(); const fid = id ?? auto
  return (
    <FieldFrame id={fid} label={label} error={error} hint={hint} hideLabel={hideLabel}>
      <div className="relative">
        {icon && <FieldIcon name={icon} />}
        <input {...props} id={fid} aria-invalid={!!error || undefined} aria-describedby={describedBy(fid, error, hint)} className={cx('sb-field', icon && 'pl-11', className)} />
      </div>
    </FieldFrame>
  )
}

export function PasswordField({ label, error, hint, hideLabel, icon, id, ...props }: FieldExtras & { icon?: IconName } & React.InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId(); const fid = id ?? auto
  const [show, setShow] = useState(false)
  return (
    <FieldFrame id={fid} label={label} error={error} hint={hint} hideLabel={hideLabel}>
      <div className="relative">
        {icon && <FieldIcon name={icon} />}
        <input {...props} id={fid} type={show ? 'text' : 'password'} aria-invalid={!!error || undefined} aria-describedby={describedBy(fid, error, hint)} className={cx('sb-field pr-12', icon && 'pl-11')} />
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={show}
          className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:text-gold">
          <Icon name={show ? 'eyeOff' : 'eye'} size={19} />
        </button>
      </div>
    </FieldFrame>
  )
}

export function TextArea({ label, error, hint, hideLabel, id, className, ...props }: FieldExtras & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId(); const fid = id ?? auto
  return (
    <FieldFrame id={fid} label={label} error={error} hint={hint} hideLabel={hideLabel}>
      <textarea {...props} id={fid} aria-invalid={!!error || undefined} aria-describedby={describedBy(fid, error, hint)} className={cx('sb-field', className)} />
    </FieldFrame>
  )
}

export function Checkbox({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-soft">
      <input {...props} type="checkbox" className="h-[18px] w-[18px] cursor-pointer accent-gold" />
      {label}
    </label>
  )
}

// ── Superfícies e estrutura ──────────────────────────────────────────
export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx('sb-card', className)}>{children}</div>
}

export function PageHeader({ title, subtitle, actions, icon }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode; icon?: IconName }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2.5 text-2xl font-semibold text-ink">{icon && <Icon name={icon} size={24} className="text-gold md:hidden" />}{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function Badge({ tone, children }: { tone?: 'gold' | 'success' | 'warning' | 'danger' | 'info'; children: React.ReactNode }) {
  return <span className={cx('sb-badge', tone && `sb-badge-${tone}`)}>{children}</span>
}

/** Filtros exclusivos (um ativo por vez). */
export function FilterChips<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" className="sb-chip" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

// ── Estados ──────────────────────────────────────────────────────────
export function Alert({ tone, children, className }: { tone: 'success' | 'error' | 'warning' | 'info'; children: React.ReactNode; className?: string }) {
  return <div role={tone === 'error' ? 'alert' : 'status'} className={cx('sb-alert', `sb-alert-${tone}`, className)}>{children}</div>
}

export type Msg = { type: 'success' | 'error'; text: string } | null
export function Message({ msg, className }: { msg: Msg; className?: string }) {
  return msg ? <p role="status" className={cx('text-[13px]', msg.type === 'success' ? 'text-[#4ADE80]' : 'text-danger-text', className)}>{msg.text}</p> : null
}

export function SkeletonList({ rows = 4, label = 'Carregando' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="sb-skeleton h-[84px] !rounded-2xl" />)}
    </div>
  )
}

export function Thinking({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-3 text-sm text-muted">
      <span className="flex gap-1.5" aria-hidden="true">{[0, 160, 320].map((d) => <span key={d} className="sb-dot" style={{ animationDelay: `${d}ms` }} />)}</span>
      {label}
    </div>
  )
}

export function EmptyState({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
      <span className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-surface text-gold"><Icon name={icon} size={26} /></span>
      <p className="font-medium text-ink">{title}</p>
      {text && <p className="max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function ErrorState({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <span className="text-danger-text"><Icon name="alert" size={30} /></span>
      <p className="max-w-sm text-sm text-soft">{text}</p>
      <Button small icon="refresh" onClick={onRetry}>Tentar de novo</Button>
    </div>
  )
}

// ── Janela ───────────────────────────────────────────────────────────
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    // showModal foca o primeiro botão (o X); aqui vale a escolha de cada janela.
    d?.querySelector<HTMLElement>('[data-foco]')?.focus()
    return () => d?.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} className="sb-modal"
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === ref.current) onClose() }}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={id} className="text-lg font-semibold">{title}</h2>
        <IconButton label="Fechar" icon="close" small tip={false} onClick={onClose} />
      </div>
      {children}
    </dialog>
  )
}

// ── Menu suspenso ────────────────────────────────────────────────────
export function Menu({ label, trigger, children, align = 'right', up }: {
  label: string; trigger: React.ReactNode; children: (close: () => void) => React.ReactNode; align?: 'left' | 'right'; up?: boolean
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setOpen(false), [])

  useEffect(() => {
    if (!open) return
    const items = () => [...(box.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
    items()[0]?.focus()
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close() }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close(); btn.current?.focus(); return }
      if (e.key === 'Tab') { close(); return }
      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
      if (!step) return
      e.preventDefault()
      const l = items(); const i = l.indexOf(document.activeElement as HTMLElement)
      l[(i + step + l.length) % l.length]?.focus()
    }
    document.addEventListener('pointerdown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key) }
  }, [open, close])

  return (
    <div ref={box} className="relative">
      <button ref={btn} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center gap-2 rounded-xl px-1.5 hover:bg-white/5">{trigger}</button>
      {open && (
        <div role="menu" aria-label={label} className={cx('sb-menu sb-up absolute z-50 min-w-[210px]', align === 'right' ? 'right-0' : 'left-0', up ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]')}>
          {children(close)}
        </div>
      )}
    </div>
  )
}

// ── Confirmações e notificações (uma instância para o app todo) ──────
type ConfirmOptions = { title: string; text: string; confirmLabel: string; danger?: boolean }
type ToastTone = 'success' | 'error' | 'info'
type Feedback = { confirm: (o: ConfirmOptions) => Promise<boolean>; toast: (tone: ToastTone, text: string) => void }
const FeedbackContext = createContext<Feedback | null>(null)

export function useFeedback(): Feedback {
  const c = useContext(FeedbackContext)
  if (!c) throw new Error('useFeedback fora do FeedbackProvider')
  return c
}

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [ask, setAsk] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)
  const [toasts, setToasts] = useState<{ id: number; tone: ToastTone; text: string }[]>([])
  const next = useRef(0)

  const remove = useCallback((id: number) => setToasts((l) => l.filter((t) => t.id !== id)), [])
  const [api] = useState<Feedback>(() => ({
    confirm: (o) => new Promise((resolve) => setAsk({ ...o, resolve })),
    toast: (tone, text) => {
      const id = next.current++
      setToasts((l) => [...l.slice(-2), { id, tone, text }])
      // Erro fica até ser fechado: é o que a pessoa precisa ler.
      if (tone !== 'error') setTimeout(() => setToasts((l) => l.filter((t) => t.id !== id)), 6000)
    },
  }))
  const answer = (v: boolean) => { ask?.resolve(v); setAsk(null) }

  return (
    <FeedbackContext.Provider value={api}>
      {children}
      {ask && (
        <Modal title={ask.title} onClose={() => answer(false)}>
          <p className="text-sm leading-relaxed text-soft">{ask.text}</p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button data-foco onClick={() => answer(false)}>Cancelar</Button>
            <Button variant={ask.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>{ask.confirmLabel}</Button>
          </div>
        </Modal>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-4 z-[60] flex flex-col items-center gap-2 md:items-end">
        {toasts.map((t) => (
          <div key={t.id} className={cx('sb-alert sb-up pointer-events-auto flex w-full max-w-sm items-start gap-2.5 !bg-raised shadow-2xl', `sb-alert-${t.tone}`)}>
            <Icon name={t.tone === 'success' ? 'check' : t.tone === 'error' ? 'alert' : 'info'} size={18} className="mt-0.5" />
            <span className="flex-1">{t.text}</span>
            <button type="button" aria-label="Fechar aviso" onClick={() => remove(t.id)} className="p-0.5 opacity-80 hover:opacity-100"><Icon name="close" size={16} /></button>
          </div>
        ))}
      </div>
    </FeedbackContext.Provider>
  )
}
