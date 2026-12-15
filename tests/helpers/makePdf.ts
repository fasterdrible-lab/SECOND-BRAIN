// Gera PDFs mínimos e válidos (texto em Helvetica, uma linha por página) para os testes de upload.
// Sem dependências: monta os objetos e a tabela xref com os deslocamentos corretos.
export function makePdf(pages: string[], opts: { encrypt?: boolean } = {}): Buffer {
  const objs: string[] = []
  const n = pages.length
  // 1: catálogo, 2: árvore de páginas, 3: fonte, depois pares (página, conteúdo)
  objs.push('<< /Type /Catalog /Pages 2 0 R >>')
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`)
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  pages.forEach((text, i) => {
    const contentRef = 5 + i * 2
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentRef} 0 R >>`)
    const safe = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
    const stream = `BT /F1 12 Tf 72 720 Td (${safe}) Tj ET`
    objs.push(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`)
  })
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'))
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  if (opts.encrypt) {
    // Dicionário /Encrypt fictício: o leitor exige senha (suficiente para o teste de PDF protegido).
    offsets.push(Buffer.byteLength(out, 'latin1'))
    out += `${objs.length + 1} 0 obj\n<< /Filter /Standard /V 1 /R 2 /O (${'x'.repeat(32)}) /U (${'y'.repeat(32)}) /P -4 >>\nendobj\n`
  }
  const total = offsets.length + 1
  const xref = Buffer.byteLength(out, 'latin1')
  out += `xref\n0 ${total}\n0000000000 65535 f \n`
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`
  const encrypt = opts.encrypt ? ` /Encrypt ${objs.length + 1} 0 R /ID [<00112233445566778899aabbccddeeff> <00112233445566778899aabbccddeeff>]` : ''
  out += `trailer\n<< /Size ${total} /Root 1 0 R${encrypt} >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}
