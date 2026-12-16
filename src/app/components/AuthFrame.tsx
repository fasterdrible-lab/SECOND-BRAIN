// Moldura das telas de acesso (mockups 1 a 3): marca e ondas à esquerda, formulário à direita;
// no celular, uma coluna só.
import { Emblem, GoldWaves, SbName, Wordmark } from './Brand'
import { NeuralLines } from './NeuralLines'
import { Philosophy } from './Philosophy'

export function AuthFrame({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="relative grid min-h-dvh overflow-hidden lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col items-center justify-center overflow-hidden border-r border-line p-12 pb-44 text-center lg:flex">
        <NeuralLines className="absolute inset-0 h-full w-full opacity-50 [mask-image:radial-gradient(ellipse_at_center,transparent_42%,black_80%)]" />
        <GoldWaves className="absolute inset-x-0 bottom-0 h-44 w-full" />
        <Emblem size={190} className="relative shadow-[0_0_60px_rgb(245_185_66/0.28)]" />
        <Wordmark className="relative mt-6 text-[52px]" />
        <p className="relative mt-2 text-2xl text-soft">Seu Segundo Cérebro</p>
        <div className="relative mt-7 max-w-md"><Philosophy className="text-[17px]" /></div>
      </section>

      <main className="relative flex flex-col items-center justify-center px-5 pb-32 pt-10 sm:px-8 lg:py-10">
        <div className="sb-up w-full max-w-[400px]">
          <div className="flex flex-col items-center lg:hidden"><Emblem size={92} className="shadow-[0_0_40px_rgb(245_185_66/0.25)]" /><Wordmark className="mt-3 text-center text-[26px]" /></div>
          <div className="hidden items-center justify-center gap-4 lg:flex"><Emblem size={64} /><SbName /></div>
          <h1 className="mt-7 text-center text-2xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-2 text-center text-sm leading-relaxed text-muted">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          <div className="mt-9 lg:hidden"><Philosophy className="text-sm" /></div>
          <p className="mt-8 text-center text-xs text-muted">© 2026 NEX-ALS · Second Brain. Todos os direitos reservados.</p>
        </div>
        <GoldWaves className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-28 w-full lg:hidden" />
      </main>
    </div>
  )
}
