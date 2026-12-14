import { describe, expect, it } from 'vitest'
import { parseCaptionXml } from '@/lib/youtubeTranscript'

describe('parseCaptionXml', () => {
  it('lê o formato srv1 (<text start dur>) e decodifica entidades', () => {
    const xml = '<transcript><text start="0.5" dur="2.1">Ol&amp;aacute; &quot;mundo&quot; &#39;ok&#39;</text><text start="2.6" dur="1">segunda &lt;linha&gt;</text></transcript>'
    expect(parseCaptionXml(xml)).toEqual([
      { text: 'Ol&aacute; "mundo" \'ok\'', start: 0.5, duration: 2.1 },
      { text: 'segunda <linha>', start: 2.6, duration: 1 },
    ])
  })

  it('lê o formato srv3 (<p t d> em milissegundos) e remove tags internas', () => {
    const xml = '<timedtext format="3"><body><p t="1500" d="2000"><s>Ação</s> rápida</p></body></timedtext>'
    expect(parseCaptionXml(xml)).toEqual([{ text: 'Ação rápida', start: 1.5, duration: 2 }])
  })

  it('ignora trechos vazios e devolve [] para XML sem legendas', () => {
    expect(parseCaptionXml('<transcript><text start="1" dur="1">   </text></transcript>')).toEqual([])
    expect(parseCaptionXml('<html>erro</html>')).toEqual([])
  })
})
