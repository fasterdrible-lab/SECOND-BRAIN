// Formatos de documento aceitos (sem dependências: usado também no seletor de arquivos da tela).
export const DOCUMENT_KINDS = {
  pdf: 'pdf', txt: 'text', md: 'text', markdown: 'text', csv: 'text',
  docx: 'docx', odt: 'odt', html: 'html', htm: 'html',
} as const
export type UploadKind = typeof DOCUMENT_KINDS[keyof typeof DOCUMENT_KINDS]
/** Para o atributo `accept` do <input type="file">. */
export const DOCUMENT_ACCEPT = Object.keys(DOCUMENT_KINDS).map((e) => `.${e}`).join(',')
