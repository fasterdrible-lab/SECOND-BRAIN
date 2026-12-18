'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, errorText } from '../api'
import { Badge, Button, ErrorState, Message, PasswordField, SkeletonList, TextField, useFeedback, type Msg } from '../ui'
import { Section } from './Section'

// Admin: cliente OAuth do Google para "Continuar com Google". Só entra quem já tem conta ativa com o mesmo e-mail.
type Settings = { encryptionReady: boolean; clientId: string | null; secretHint: string | null; unreadable: boolean; redirectUri: string; origin: string }
const URL_ADMIN = '/api/admin/google'

export function GoogleLoginPanel() {
  const { confirm } = useFeedback()
  const [s, setS] = useState<Settings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  const [clientId, setClientId] = useState('')
  const [secret, setSecret] = useState('')
  const apply = (d: Settings) => { setS(d); setClientId(d.clientId ?? '') }
  const load = useCallback(() => { setError(null); api<Settings>(URL_ADMIN).then(apply).catch((e) => setError(errorText(e))) }, [])
  useEffect(() => { load() }, [load])

  const save = async (json: unknown, ok: string) => {
    setBusy(true); setMsg(null)
    try { apply(await api<Settings>(URL_ADMIN, { method: 'PUT', json })); setSecret(''); setMsg({ type: 'success', text: ok }) }
    catch (e) { setMsg({ type: 'error', text: errorText(e) }) }
    setBusy(false)
  }
  const remove = async () => {
    if (await confirm({ title: 'Desligar o login com Google?', text: 'O botão "Continuar com Google" some da tela de login. Quem usa só o Google entra com e-mail e senha (ou pede um link de recuperação).', confirmLabel: 'Desligar', danger: true })) await save({ secret: null }, 'Login com Google desligado.')
  }

  if (!s) return error ? <ErrorState text={error} onRetry={load} /> : <SkeletonList rows={1} label="Carregando login com Google" />
  const typedSecret = secret.trim()
  const changed = !!typedSecret || (clientId.trim() !== (s.clientId ?? '') && !!clientId.trim())
  const ready = !!(s.clientId && s.secretHint)
  return (
    <Section label="Login com Google" title="Login com Google" text="Mostra &quot;Continuar com Google&quot; na tela de login. Só entra quem já tem conta ativa aqui com o mesmo e-mail; o Google não cria contas.">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={ready ? 'gold' : 'danger'}>{ready ? 'Login com Google ativo' : 'Login com Google desligado'}</Badge>
          {s.secretHint && <span className="font-mono text-xs text-muted">{s.secretHint}</span>}
        </div>
        {s.unreadable && <p className="text-[13px] text-danger-text">Há uma chave salva que o servidor não consegue decifrar. Salve a chave de novo.</p>}
        <div className="rounded-xl border border-line p-3 text-[13px] leading-relaxed text-muted">
          No Google Cloud (Credenciais → ID do cliente OAuth → Aplicativo da Web), use:
          <span className="mt-1.5 block">Origem JavaScript autorizada: <code className="select-all break-all font-mono text-soft">{s.origin}</code></span>
          <span className="mt-1 block">URI de redirecionamento autorizado: <code className="select-all break-all font-mono text-soft">{s.redirectUri}</code></span>
        </div>
        <TextField label="ID do cliente" autoComplete="off" spellCheck={false} placeholder="....apps.googleusercontent.com" value={clientId} onChange={(e) => setClientId(e.target.value)} />
        <PasswordField label={s.secretHint ? 'Nova chave secreta do cliente (substitui a atual)' : 'Chave secreta do cliente'} autoComplete="off" spellCheck={false} value={secret} onChange={(e) => setSecret(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button small variant="primary" loading={busy} disabled={busy || !changed || !clientId.trim() || (!typedSecret && !s.secretHint) || (!!typedSecret && !s.encryptionReady)}
            onClick={() => save({ clientId: clientId.trim(), ...(typedSecret ? { secret: typedSecret } : {}) }, 'Login com Google salvo. Teste saindo e tocando em "Continuar com Google".')}>Salvar login com Google</Button>
          {s.secretHint && <Button small variant="danger" disabled={busy} onClick={remove}>Desligar</Button>}
        </div>
        <Message msg={msg} />
      </div>
    </Section>
  )
}
