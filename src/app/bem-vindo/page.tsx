'use client'

import { useState } from 'react'
import { api, errorText } from '../components/api'
import { Emblem } from '../components/Brand'
import { Icon, type IconName } from '../components/icons'
import { NeuralLines } from '../components/NeuralLines'
import { VoiceChoicePanel } from '../components/settings/Voice'
import { Alert, Button, FeedbackProvider, TextArea } from '../components/ui'

// Primeiro acesso (mockup desktop_12_primeiro_acesso): boas-vindas e 3 passos. Aparece uma vez por conta,
// só para quem ainda não guardou nada (src/lib/onboarding.ts). "Definir interesses" ficou de fora: não teria uso.
const STEPS = ['Personalize seu assistente SB', 'Escolha como deseja aprender', 'Guarde seu primeiro conhecimento'] as const
const WAYS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'text', title: 'Texto', text: 'Escreva ou cole uma anotação.' },
  { icon: 'mic', title: 'Voz', text: 'Dite uma ideia; o SB transcreve.' },
  { icon: 'link', title: 'Link / Site', text: 'Importe artigos e páginas.' },
  { icon: 'video', title: 'YouTube', text: 'O SB lê a legenda do vídeo.' },
  { icon: 'file', title: 'Documento', text: 'PDF, Word, ODT, TXT, MD, CSV ou HTML.' },
  { icon: 'audio', title: 'Áudio / Vídeo', text: 'MP3, M4A, WAV, MP4 e outros.' },
]

export default function WelcomePage() {
  return <FeedbackProvider><Welcome /></FeedbackProvider>
}

function Welcome() {
  const [step, setStep] = useState(0) // 0 = boas-vindas
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState<'save' | 'finish' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const finish = async (skipped: boolean) => {
    setBusy('finish'); setError(null)
    try { await api('/api/onboarding', { method: 'POST', json: { skipped } }); window.location.href = '/' }
    catch (e) { setError(errorText(e)); setBusy(null) }
  }
  const save = async () => {
    setBusy('save'); setError(null)
    try { await api('/api/ingest', { method: 'POST', json: { text: text.trim(), source: 'primeiro conhecimento' } }); setSaved(true) }
    catch (e) { setError(errorText(e)) }
    setBusy(null)
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-8">
      <NeuralLines className="pointer-events-none absolute inset-0 h-full w-full opacity-30 [mask-image:radial-gradient(ellipse_at_center,transparent_40%,black_85%)]" />
      <div className="sb-card sb-up relative w-full max-w-[640px] p-5 md:p-8">
        {step === 0 ? (
          <div className="text-center">
            <h1 className="text-2xl font-semibold md:text-[28px]">Bem-vindo ao SECOND BRAIN! 🎉</h1>
            <p className="mx-auto mt-2 max-w-md text-soft">Vamos configurar seu SB para uma experiência personalizada.</p>
            <Stepper step={1} />
            <div className="mt-6 flex flex-col items-center gap-6 md:flex-row md:text-left">
              <Emblem size={150} className="shrink-0" />
              <ul className="flex flex-col gap-3">
                {STEPS.map((s) => <li key={s} className="flex items-center gap-2.5"><Icon name="checkCircle" size={20} className="text-gold" />{s}</li>)}
              </ul>
            </div>
          </div>
        ) : (
          <div>
            <Stepper step={step} />
            <h1 className="mt-5 text-xl font-semibold">{STEPS[step - 1]}</h1>
            {step === 1 && <div className="mt-4"><VoiceChoicePanel /></div>}
            {step === 2 && <>
              <p className="mt-1.5 text-sm text-muted">Você pode ensinar o SB de várias formas. Todas ficam na aba <strong className="text-soft">Aprender</strong>.</p>
              <ul className="mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-3">
                {WAYS.map((w) => (
                  <li key={w.title} className="rounded-xl border border-line p-3">
                    <Icon name={w.icon} size={22} className="text-gold" />
                    <span className="mt-2 block text-sm font-semibold">{w.title}</span>
                    <span className="block text-[12px] leading-snug text-muted">{w.text}</span>
                  </li>
                ))}
              </ul>
            </>}
            {step === 3 && <>
              <p className="mt-1.5 text-sm text-muted">Escreva algo que você quer lembrar depois. Pode ser uma ideia, um aprendizado ou uma anotação.</p>
              {saved
                ? <Alert tone="success" className="mt-4">Guardado na sua memória. Depois é só perguntar ao SB.</Alert>
                : <>
                  <div className="mt-4"><TextArea label="Seu primeiro conhecimento" hideLabel rows={5} maxLength={20_000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex.: A reunião de planejamento é toda segunda às 9h." /></div>
                  <Button variant="primary" className="mt-3" icon="check" loading={busy === 'save'} disabled={!text.trim() || busy !== null} onClick={save}>Guardar na memória</Button>
                </>}
            </>}
          </div>
        )}

        {error && <Alert tone="error" className="mt-4">{error}</Alert>}
        <div className="mt-7 flex flex-col-reverse items-stretch gap-3 md:flex-row md:items-center md:justify-between">
          <Button variant="ghost" disabled={busy !== null} onClick={() => finish(true)}>Pular configuração</Button>
          <div className="flex flex-col-reverse gap-2 md:flex-row">
            {step > 0 && <Button disabled={busy !== null} onClick={() => setStep(step - 1)}>Voltar</Button>}
            {step < 3
              ? <Button variant="primary" icon="arrow" disabled={busy !== null} onClick={() => setStep(step + 1)}>{step === 0 ? 'Começar' : 'Continuar'}</Button>
              : <Button variant="primary" icon="check" loading={busy === 'finish'} disabled={busy !== null} onClick={() => finish(false)}>{saved ? 'Concluir' : 'Concluir sem guardar'}</Button>}
          </div>
        </div>
      </div>
    </main>
  )
}

function Stepper({ step }: { step: number }) {
  return (
    <ol aria-label={`Passo ${step} de 3`} className="mx-auto mt-5 flex max-w-xs items-center">
      {[1, 2, 3].map((n) => (
        <li key={n} className="flex flex-1 items-center last:flex-none">
          <span aria-current={n === step ? 'step' : undefined}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${n <= step ? 'border-gold bg-gold text-[#0A111D]' : 'border-line text-muted'}`}>{n}</span>
          {n < 3 && <span className={`mx-2 h-px flex-1 ${n < step ? 'bg-gold' : 'bg-line'}`} />}
        </li>
      ))}
    </ol>
  )
}
