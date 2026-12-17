# Pronúncia do nome SB

Escreve-se **SB**. Fala-se **Ess bi**, /ɛs bi/, como as letras S e B em inglês (decisão do proprietário, 2026-12-17).

**Status: opção 2 (pausa curta, "Ess·bi") escolhida de ouvido pelo proprietário em 2026-12-17. Publicado no mesmo dia (`9a236a2`), com autorização; falta ele ouvir no site.** Versão anterior: `C:/Program Files/Git/root/sb-releases/20261217-013355`

## Motor

| Item | Valor |
|---|---|
| Voz principal | Google Cloud Text-to-Speech, `pt-BR-Chirp3-HD-Aoede`, idioma `pt-BR`, MP3 |
| Voz reserva | Síntese do navegador (Web Speech), melhor voz `pt-BR` do aparelho |
| Reconhecimento | Groq, `whisper-large-v3-turbo`, idioma `pt` |

## Causa raiz

1. "SB" em português é lido "esse bê".
2. A correção anterior (`216ab86`) trocava SB por "éss bí". A Aoede **soletra** essa grafia: a transcrição do áudio foi "e acento agudo SSB". A correção piorou o som e foi publicada sem ninguém ouvir; os testes só conferiam a troca do texto.
3. Não era o prompt da IA, nem a voz reserva: a chave estava ativa e o Google já tinha gerado 446 caracteres.

## Amostras reais (2026-12-17)

Geradas no servidor com a chave do projeto. Cada áudio foi transcrito pelo Whisper e teve medida a sequência chiado do S → vogal → fechamento do B. **São indícios; não substituem ouvir.**

| Enviado à Aoede | Resultado medido |
|---|---|
| `éss bí`, `ésbi` | Soletrado ("e acento agudo…") |
| `SB`, `S B` | Vogal depois do S ("esse bê") |
| `Ess bi`, `Ess-bi` | Sobra vogal curta depois do S ("éssi bi") |
| `És bí`, `És bi` | S vira Z e cola ("ezbi") |
| SSML `<phoneme>` `ɛs bi` / `ɛs ˈbi` | Aceito, mas varia de uma amostra para outra |
| SSML `<lang en-US>` | Perde a segunda letra |
| `customPronunciations` `ɛs bi`, `ɛs.bi` | Fonética aceita; em geral "ezbi" |
| `customPronunciations` `ɛsˈbi`, `ˈɛs.ˈbi` | S curto, às vezes sonoro |
| `customPronunciations` com `ː` (vogal longa) | Recusado pelo Google (HTTP 400) |
| **`customPronunciations` `ɛssˈbi`** | **S limpo, sem vogal depois, "bi" separado, no começo, no meio e no fim da frase. Mesmo desenho da voz inglesa usada como referência** |

Para ouvir: `Telas/voz-sb/ouvir.html`, na pasta do proprietário (fora do Git).

## Pausa entre "Ess" e "bi"

O proprietário pediu uma pausa e escolheu a curta (0,1 s) entre três: sem pausa, curta e longa (`Telas/voz-sb/ouvir-pausa.html`).

O Google não faz pausa desse tamanho: hífen, reticências e `[pause short]` não criam pausa; vírgula, travessão e ponto criam 0,2 a 0,5 s; `<break>` com pronúncia própria é recusado (HTTP 400). Por isso pedimos com vírgula, e `src/lib/namePause.ts` encurta só aquele silêncio, achado pelo chiado do S e pela posição do nome no texto.

Conferência com 9 frases reais (10 nomes): 10 de 10 pausas encurtadas para cerca de 0,1 s; as outras pausas não mudaram. Se a pausa não for achada, o áudio toca como veio (pausa longa).

## Solução

Módulo único: `src/lib/assistantName.ts`.

- **Google:** o nome vira `Esss, Bii`, com as fonéticas `ˈɛss` e `ˈbi`. As palavras próprias evitam afetar outros "SB" da frase. Trechos com o nome vêm em WAV (cerca de 48 KB por segundo); os demais, em MP3.
- **Voz do aparelho:** recebe "Ess bi" por escrito, porque não aceita fonética.
- **Escuta:** "Esbi", "Ess bi", "S.B." etc. viram "SB" só quando a pessoa chama o assistente (começo ou fim da frase, cumprimento, "falar com o…").
- **Busca:** o chamado ("SB, …") sai do texto pesquisado. O histórico guarda a pergunta como foi feita.
- **IA:** o prompt informa que o nome é SB.
- Não são tratados como nome: USB, SBT, SB12, SB-12, SB/RJ, "SB 400".

Toda fala passa por `speakCloud` (`src/lib/cloudVoice.ts`) ou `speakDevice` (`src/app/components/useSpeech.ts`), e as duas usam o módulo. Hoje o SB fala em: leitura de resposta, conversa por voz, exemplo em Meu assistente SB e teste da chave.

Arquivos: os três acima, `namePause.ts`, `speechText.ts`, `settings/Voice.tsx`, e as rotas `admin/voice`, `voice/transcribe` e `query`.

## Testes

| Teste | Resultado |
|---|---|
| Vitest (texto, integração com Google e Groq simulados) | 566 + 3 falhas esperadas |
| Playwright, computador e celular (voz simulada) | 99 ok, 5 pulados |
| 5 frases de escuta, 4 vozes sintéticas, Whisper real | 19 de 20 com "SB" ou "S.B."; uma virou "OASB" ("Olá, SB") |
| Validação auditiva do proprietário | Opção 2 escolhida em 2026-12-17, sobre 3 amostras editadas; falta ouvir no site publicado |

## Limitações

- NÃO VERIFICADO: som da voz do aparelho com "Ess bi" (muda conforme o aparelho); reconhecimento com voz humana; PWA instalada (só o site em tamanho de celular).
- Depois de "o", como em "eu sou o SB", o som liga na vogal e o Whisper chegou a escrever "Wesby". A apresentação passou a ser "Eu sou SB".
- Um "SB" isolado com outro sentido será falado "Ess bi".
- Confirmações de aprendizado, avisos e mensagens de erro ainda não são falados pelo aplicativo. Quando forem, devem usar `useSpeech`.
- "Guarde essa informação" e "o que aprendi hoje" são transcritos certo, mas a conversa por voz só faz perguntas: ainda não grava na memória nem filtra por data.
