# Second Brain AI — Chat com suas notas usando Inteligencia Artificial

Uma aplicacao web que conecta suas **notas pessoais do Obsidian** com os melhores modelos de IA: Claude (Anthropic), ChatGPT (OpenAI) e Gemini (Google).

---

## O que esse sistema faz? (para leigos)

Imagine que voce tem um **caderno digital** cheio de anotacoes, ideias, projetos e conhecimentos salvos no Obsidian. Agora imagine poder **conversar com esse caderno** — fazendo perguntas, pedindo resumos, solicitando analises — usando a inteligencia do ChatGPT ou Claude.

**E exatamente isso que esse sistema faz.**

### Exemplos praticos

| Situacao | O que voce pode perguntar |
|---|---|
| Anotou uma ideia de projeto meses atras | "Quais projetos de app eu tenho anotados?" |
| Tem notas de um livro que leu | "Me faca um resumo das ideias do livro X" |
| Tem projetos em andamento | "Quais sao os proximos passos do meu projeto?" |
| Quer comparar IAs | Troque entre Claude, GPT e Gemini na mesma conversa |

A IA **le suas notas automaticamente** antes de responder. Voce nao precisa copiar e colar nada.

---

## Como funciona (resumo simples)

```
Voce digita uma pergunta
       |
       v
O sistema busca as notas do seu Obsidian que tem a ver com o assunto
       |
       v
Manda a pergunta + as notas para a IA escolhida (Claude, GPT ou Gemini)
       |
       v
A IA responde levando em conta o que esta no seu caderno
       |
       v
A resposta aparece na tela em tempo real (como no ChatGPT)
```

O **Vault** e a pasta onde ficam suas notas no Obsidian. Quando voce ativa o botao "Vault" na interface, o sistema inclui automaticamente as notas relevantes na conversa com a IA.

---

## Pre-requisitos

- [Node.js](https://nodejs.org/) versao 18 ou superior
- [Git](https://git-scm.com/)
- [Obsidian](https://obsidian.md/) com um vault criado (opcional)
- Chave de API de pelo menos **uma** das IAs:
  - [Anthropic (Claude)](https://console.anthropic.com/) — recomendado para comecar
  - [OpenAI (ChatGPT)](https://platform.openai.com/api-keys)
  - [Google (Gemini)](https://aistudio.google.com/apikey)

---

## Instalacao passo a passo

### 1. Clonar o projeto
```bash
git clone https://github.com/fasterdrible-lab/SECOND-BRAIN.git
cd SECOND-BRAIN
```

### 2. Instalar dependencias
```bash
npm install
```

### 3. Criar o arquivo de configuracao

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

**Mac/Linux:**
```bash
cp .env.example .env.local
nano .env.local
```

Preencha o `.env.local` com suas chaves (so as que tiver):
```env
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
GOOGLE_GENERATIVE_AI_API_KEY=AIza...

# Caminho da pasta do seu vault Obsidian
VAULT_PATH=C:\Users\SEU_NOME\OneDrive\SECON BRAIN
```

**Como obter uma chave de API:**
- **Claude:** Acesse [console.anthropic.com](https://console.anthropic.com), crie uma conta e va em "API Keys"
- **ChatGPT:** Acesse [platform.openai.com/api-keys](https://platform.openai.com/api-keys) e clique em "Create new secret key"
- **Gemini:** Acesse [aistudio.google.com/apikey](https://aistudio.google.com/apikey) e clique em "Create API key"

### 4. Configurar o caminho do vault

No `.env.local`, altere `VAULT_PATH` para o caminho da sua pasta Obsidian:

```env
# Windows com OneDrive:
VAULT_PATH=C:\Users\SEU_USUARIO\OneDrive\SECON BRAIN

# Windows sem OneDrive:
VAULT_PATH=C:\Users\SEU_USUARIO\Documents\Second-Brain

# Mac:
VAULT_PATH=/Users/SEU_USUARIO/Documents/Second-Brain
```

### 5. Rodar o projeto

```bash
npm run dev
```

Acesse no navegador: **http://localhost:3000**

---

## Como usar a interface

**Barra superior**
- Seletor de IA: escolha entre Claude, ChatGPT ou Gemini
- Seletor de modelo: cada IA tem modelos mais rapidos ou mais inteligentes
- Checkbox "Vault": quando marcado, a IA le suas notas antes de responder

**Area de mensagens**
- Suas mensagens aparecem em roxo (lado direito)
- As respostas da IA aparecem em cinza (lado esquerdo), com formatacao de codigo e markdown

**Campo de texto**
- Digite sua pergunta e pressione Enviar
- Quando o Vault esta ativo, aparece um aviso confirmando que suas notas serao consultadas

---

## Estrutura de pastas

```
SECOND-BRAIN/
├── src/
│   ├── app/
│   │   ├── page.tsx              # Interface do chat (tela principal)
│   │   ├── layout.tsx            # Estrutura base da pagina
│   │   └── api/
│   │       ├── chat/route.ts     # Rota que processa as mensagens e chama a IA
│   │       └── vault/route.ts    # Rota que lista os arquivos do vault
│   └── lib/
│       ├── providers.ts          # Lista de IAs e modelos disponiveis
│       └── vault.ts              # Logica de leitura das notas Obsidian
├── .env.example                  # Modelo do arquivo de configuracao
├── DEVELOPMENT.md                # Manual tecnico para desenvolvedores
└── README.md                     # Este arquivo
```

---

## Perguntas frequentes

**A IA tem acesso a internet?**
Nao. Ela so tem acesso ao conteudo que voce digitou na conversa e as suas notas do vault.

**Minhas notas sao enviadas para servidores externos?**
Sim, apenas os trechos relevantes para a sua pergunta sao enviados a API da IA escolhida. Estao sujeitos as politicas de privacidade de cada empresa (Anthropic, OpenAI, Google).

**Posso usar sem o Obsidian?**
Sim. Desmarque o checkbox "Vault" e a IA funciona como um chat normal.

**O que acontece se eu nao preencher uma chave de API?**
O provider correspondente retorna erro ao ser selecionado. Os outros continuam funcionando normalmente.

**As conversas ficam salvas?**
Nao, por enquanto as conversas sao perdidas ao recarregar a pagina.

---

## Roadmap

- [ ] Historico de conversas persistente
- [ ] Selecao manual de nota especifica para contexto
- [ ] Busca semantica por embeddings (mais precisa)
- [ ] Salvar respostas da IA como notas no Obsidian
- [ ] Autenticacao para uso em rede local

---

## Manual tecnico

Para informacoes detalhadas sobre desenvolvimento, adicao de providers e troubleshooting, veja [DEVELOPMENT.md](./DEVELOPMENT.md).

---

Feito com Next.js, Vercel AI SDK e Obsidian.
