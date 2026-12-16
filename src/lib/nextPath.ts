// Para onde voltar depois do login (?next=). Só caminhos internos: nunca outro site.
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/')) return '/'
  try {
    const base = 'https://interno.invalid'
    const u = new URL(value, base)
    // "//site.com" muda a origem; "/.//site.com" vira o caminho "//site.com", que o navegador leria como outro site.
    if (u.origin !== base || u.pathname.startsWith('//')) return '/'
    if (/^\/(login|register|api)(\/|$)/.test(u.pathname)) return '/'
    u.searchParams.delete('_rsc') // parâmetro interno do Next
    return u.pathname + u.search
  } catch {
    return '/'
  }
}
