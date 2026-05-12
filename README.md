# Second Brain 🧠

> Uma mente artificial pessoal que aprende o que você ensina e lembra tudo quando você perguntar.

**Você ensina. Ela fragmenta. Você pergunta. Ela lembra.**

---

## O que é

O Second Brain não é um buscador de arquivos. É uma base de conhecimento semântica:

- Você **ensina** com texto, voz ou arquivos (PDF, TXT, MD)
- O sistema quebra em fragmentos e gera vetores semânticos (embeddings)
- Quando você **pergunta**, ele busca por *significado* — não por palavra-chave
- O Claude sintetiza uma resposta usando todos os fragmentos relevantes, citando as fontes

---

## Requisitos

- [Node.js 18+](https://nodejs.org)
- Chave de API da [OpenAI](https://platform.openai.com) (embeddings)
- Chave de API da [Anthropic](https://console.anthropic.com) (respostas)
- Google Chrome (para reconhecimento de voz)

---

## Instalação

```bash
# 1. Clonar o repositório
git clone https://github.com/fasterdrible-lab/SECOND-BRAIN.git
cd SECOND-BRAIN

# 2. Instalar dependências
npm install

# 3. Criar o arquivo de configuração
cp .env.example .env.local
```

Edite `.env.local` e preencha suas chaves:

```
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
```

```bash
# 4. Iniciar
npm run dev
```

Acesse **http://localhost:3000**

---

## Como usar

### 📚 Aba Aprender — ensinar algo novo

**Por texto:**
1. Cole um texto, trecho de livro, anotação ou ideia no campo grande
2. (Opcional) Preencha a fonte: nome do livro, URL, título do artigo
3. Clique em **"Ensinar ao Second Brain"**

**Por voz:**
1. Clique no ícone 🎤 ao lado do campo de texto
2. Fale naturalmente em português
3. O texto aparece automaticamente — revise e clique em Ensinar

**Por arquivo:**
1. Arraste um arquivo `.pdf`, `.txt` ou `.md` para a área pontilhada
2. Ou clique na área e selecione o arquivo
3. O sistema processa e extrai os fragmentos automaticamente

---

### 🔍 Aba Perguntar — consultar o conhecimento

Escreva ou fale sua pergunta em linguagem natural:

> "Me conta tudo que você sabe sobre marketing digital"  
> "Qual a diferença entre liderança e gestão?"  
> "Tem alguma conexão entre psicologia e vendas?"  
> "O que aprendi sobre produtividade?"

O Second Brain busca os fragmentos mais relevantes e sintetiza uma resposta citando as fontes.

> ⚠️ A base precisa ter conteúdo ensinado antes. Comece pela aba Aprender.

---

### 🧩 Aba Memória — ver o que foi aprendido

- Lista todos os fragmentos armazenados com fonte e data
- Botão **"Limpar tudo"** apaga toda a base (requer confirmação dupla)

---

### ⚙️ Aba Config — configurações e sobre

- Manual do usuário completo
- Informações sobre infraestrutura (VPS, banco de dados)
- Melhorias planejadas e sugestões de evolução

---

## Onde ficam seus dados

```
OneDrive\SECON BRAIN\.secrets\
├── .env.local        # Chaves de API
└── data\
    └── knowledge.json  # Toda a sua base de conhecimento
```

Os dados ficam **fora do projeto** e são sincronizados automaticamente pelo OneDrive. Nunca são enviados ao GitHub.

---

## Estrutura do projeto

```
C:\second-brain-app\
├── src/app/          # Interface (4 abas)
├── src/app/api/      # Backend (ingest, query, upload, fragments)
├── src/lib/          # Lógica de embeddings, busca e armazenamento
├── src/types/        # TypeScript interfaces
└── .env.example      # Template de configuração
```

---

## Perguntas frequentes

**A voz funciona em qualquer navegador?**  
Não. Use o **Google Chrome**. O reconhecimento de voz usa a Web Speech API, disponível apenas no Chrome.

**O que é um fragmento?**  
Um pedaço de texto (≈300–400 palavras) gerado automaticamente ao ensinar. O sistema quebra textos longos em fragmentos menores para ter buscas mais precisas.

**Meus dados vão para algum servidor externo?**  
O texto é enviado para a API da OpenAI para gerar os embeddings e para a API da Anthropic para sintetizar respostas. Os fragmentos ficam armazenados localmente no seu OneDrive.

**Posso usar só com OpenAI (sem Anthropic)?**  
Não na versão atual — a síntese de respostas usa Claude. Mas é fácil adaptar para usar GPT-4o.
