/** Frase central do produto (obrigatória na tela Perguntar e no login). */
export function Philosophy({ className }: { className?: string }) {
  return (
    <p className={`text-center italic leading-relaxed text-soft ${className ?? ''}`}>
      Eu não preciso lembrar onde guardei uma informação. Preciso apenas perguntar ao meu{' '}
      <strong className="font-semibold text-gold">segundo cérebro.</strong>
    </p>
  )
}
