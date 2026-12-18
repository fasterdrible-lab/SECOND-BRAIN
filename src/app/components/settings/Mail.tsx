'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, errorText } from '../api'
import { Badge, Button, ErrorState, Message, PasswordField, SkeletonList, TextField, useFeedback, type Msg } from '../ui'
import { Section } from './Section'

// Admin: chave e remetente do Resend, usados para mandar o link de recuperação de senha.
type Settings = { encryptionReady: boolean; keyHint: string | null; unreadable: boolean; from: string | null }
const URL_ADMIN = '/api/admin/mail'
const EXEMPLO = 'Second Brain <nao-responda@seconbrain.com.br>'

export function MailPanel() {
  const { confirm } = useFeedback()
  const [s, setS] = useState<Settings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState<'save' | 'test' | null>(null)
  const [key, setKey] = useState('')
  const [from, setFrom] = useState('')
  const apply = (d: Settings) => { setS(d); setFrom(d.from ?? EXEMPLO) }
  const load = useCallback(() => { setError(null); api<Settings>(URL_ADMIN).then(apply).catch((e) => setError(errorText(e))) }, [])
  useEffect(() => { load() }, [load])

  const save = async (json: unknown, ok: string) => {
    setBusy('save'); setMsg(null)
    try { apply(await api<Settings>(URL_ADMIN, { method: 'PUT', json })); setKey(''); setMsg({ type: 'success', text: ok }) }
    catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setBusy(null)
  }
  const test = async () => {
    setBusy('test'); setMsg(null)
    try {
      const d = await api<{ to: string }>(URL_ADMIN, { method: 'POST', json: { ...(key.trim() ? { apiKey: key.trim() } : {}), from: from.trim() } })
      setMsg({ type: 'success', text: `O Resend aceitou o envio para ${d.to}. Confira a caixa de entrada (e o spam).` })
    } catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setBusy(null)
  }
  const remove = async () => {
    if (await confirm({ title: 'Remover a chave do Resend?', text: 'A recuperação de senha por e-mail para de funcionar; a tela volta a orientar a falar com o administrador.', confirmLabel: 'Remover', danger: true })) await save({ apiKey: null }, 'Chave removida.')
  }

  if (!s) return error ? <ErrorState text={error} onRetry={load} /> : <SkeletonList rows={1} label="Carregando e-mail" />
  const typed = key.trim()
  const changed = !!typed || from.trim() !== (s.from ?? '')
  const ready = !!(s.keyHint && s.from)
  return (
    <Section label="E-mail (Resend)" title="E-mail (Resend)" text="Usado para mandar o link de recuperação de senha. O remetente precisa ser de um domínio verificado no Resend.">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={ready ? 'gold' : 'danger'}>{ready ? 'Recuperação por e-mail ativa' : 'Recuperação por e-mail desligada'}</Badge>
          {s.keyHint && <span className="font-mono text-xs text-muted">{s.keyHint}</span>}
        </div>
        {s.unreadable && <p className="text-[13px] text-danger-text">Há uma chave salva que o servidor não consegue decifrar. Salve a chave de novo.</p>}
        <PasswordField label={s.keyHint ? 'Nova chave do Resend (substitui a atual)' : 'Chave do Resend'} autoComplete="off" spellCheck={false} placeholder="re_..." value={key} onChange={(e) => setKey(e.target.value)} />
        <TextField label="Remetente" autoComplete="off" spellCheck={false} value={from} onChange={(e) => setFrom(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button small icon="mail" loading={busy === 'test'} disabled={busy !== null || (!typed && !s.keyHint) || !from.trim()} onClick={test}>Enviar e-mail de teste para mim</Button>
          <Button small variant="primary" loading={busy === 'save'} disabled={busy !== null || !changed || !from.trim() || (!!typed && !s.encryptionReady)}
            onClick={() => save({ ...(typed ? { apiKey: typed } : {}), from: from.trim() }, 'E-mail atualizado.')}>Salvar e-mail</Button>
          {s.keyHint && <Button small variant="danger" disabled={busy !== null} onClick={remove}>Remover chave</Button>}
        </div>
        <Message msg={msg} />
      </div>
    </Section>
  )
}
