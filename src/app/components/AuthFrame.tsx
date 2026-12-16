// Moldura das telas de acesso (login, cadastro, recuperação): marca à esquerda, formulário à direita;
// no celular, uma coluna só.
import { NeuralLines } from './NeuralLines'
import { Philosophy } from './Philosophy'

export function AuthFrame({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative flex flex-col items-center justify-center overflow-hidden px-6 pb-2 pt-10 text-center lg:border-r lg:border-line lg:bg-surface lg:p-12">
        <NeuralLines className="absolute inset-0 hidden h-full w-full opacity-60 [mask-image:radial-gradient(ellipse_at_center,transparent_42%,black_75%)] lg:block" />
        <div className="relative flex flex-col items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Second Brain" width={208} height={208} className="h-24 w-24 rounded-full shadow-[0_0_44px_rgb(245_185_66/0.22)] lg:h-52 lg:w-52" />
          <p className="mt-5 hidden text-4xl font-bold tracking-tight lg:block">Second <span className="text-gold">Brain</span></p>
          <div className="mt-6 hidden max-w-md lg:block"><Philosophy className="text-lg" /></div>
        </div>
      </section>

      <main className="flex flex-col items-center justify-center px-5 py-8 sm:px-8">
        <div className="sb-up w-full max-w-[400px]">
          <h1 className="text-center text-2xl font-semibold lg:text-left">{title}</h1>
          {subtitle && <p className="mt-2 text-center text-sm leading-relaxed text-muted lg:text-left">{subtitle}</p>}
          <div className="mt-7">{children}</div>
          <div className="mt-10 lg:hidden"><Philosophy className="text-sm" /></div>
          <p className="mt-10 text-center text-xs text-muted lg:text-left">© 2026 NEX-ALS · Second Brain. Todos os direitos reservados.</p>
        </div>
      </main>
    </div>
  )
}
