'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { useChat } from 'ai/react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

type Tab = 'aprender' | 'perguntar' | 'fragmentos'
type IngestStatus = { type: 'success' | 'error'; message: string } | null

// Web Speech API type
declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognitionInstance
    webkitSpeechRecognition: new () => SpeechRecognitionInstance
  }
}
interface SpeechRecognitionInstance extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  onstart: (() => void) | null
  onend: (() => void) | null
  onresult: ((e: SpeechRecognitionEvent) => void) | null
  onerror: (() => void) | null
}
interface SpeechRecognitionEvent {
  results: { [index: number]: { [index: number]: { transcript: string } } }
}

export default function Home() {
  const [tab, setTab] = useState<Tab>('aprender')

  // Teach mode
  const [teachText, setTeachText] = useState('')
  const [teachSource, setTeachSource] = useState('')
  const [isIngesting, setIsIngesting] = useState(false)
  const [ingestStatus, setIngestStatus] = useState<IngestStatus>(null)
  const [isListeningTeach, setIsListeningTeach] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Fragment stats
  const [fragmentCount, setFragmentCount] = useState<number | null>(null)

  const refreshCount = useCallback(async () => {
    try {
      const res = await fetch('/api/fragments')
      const data = await res.json() as { total: number }
      setFragmentCount(data.total)
    } catch { /* nao bloqueia */ }
  }, [])

  useEffect(() => { refreshCount() }, [refreshCount])

  // Query mode
  const [isListeningQuery, setIsListeningQuery] = useState(false)
  const [queryError, setQueryError] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const { messages, input, handleInputChange, handleSubmit, isLoading, setInput } = useChat({
    api: '/api/query',
    onError: (err) => {
      try {
        const parsed = JSON.parse(err.message) as { error?: string }
        setQueryError(parsed.error ?? 'Erro ao consultar o Second Brain.')
      } catch {
        setQueryError('Erro ao consultar o Second Brain.')
      }
    },
    onFinish: () => setQueryError(null),
  })

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  // Voice helper
  const startVoice = useCallback(
    (onResult: (text: string) => void, setListening: (v: boolean) => void) => {
      if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        alert('Reconhecimento de voz nao suportado. Use o Google Chrome.')
        return
      }
      const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition
      const rec = new SR()
      rec.lang = 'pt-BR'
      rec.continuous = false
      rec.interimResults = false
      rec.onstart = () => setListening(true)
      rec.onend = () => setListening(false)
      rec.onerror = () => setListening(false)
      rec.onresult = (e) => onResult(e.results[0][0].transcript)
      rec.start()
    },
    [],
  )

  // Ingest text
  const handleIngest = async () => {
    if (!teachText.trim() || isIngesting) return
    setIsIngesting(true)
    setIngestStatus(null)
    try {
      const res = await fetch('/api/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: teachText,
          source: teachSource.trim() || 'anotacao manual',
          sourceType: 'text',
        }),
      })
      const data = await res.json() as { saved?: number; error?: string }
      if (res.ok) {
        setIngestStatus({ type: 'success', message: `Aprendi! Criei ${data.saved} fragmento${data.saved !== 1 ? 's' : ''} de conhecimento.` })
        setTeachText('')
        setTeachSource('')
        refreshCount()
      } else {
        setIngestStatus({ type: 'error', message: data.error ?? 'Erro desconhecido' })
      }
    } catch {
      setIngestStatus({ type: 'error', message: 'Erro de conexao. Verifique sua chave OPENAI_API_KEY.' })
    } finally {
      setIsIngesting(false)
    }
  }

  // Upload file
  const handleFileUpload = async (file: File) => {
    setIsUploading(true)
    setIngestStatus(null)
    const formData = new FormData()
    formData.append('file', file)
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData })
      const data = await res.json() as { saved?: number; fileName?: string; error?: string }
      if (res.ok) {
        setIngestStatus({ type: 'success', message: `"${data.fileName}" processado! ${data.saved} fragmentos criados.` })
        refreshCount()
      } else {
        setIngestStatus({ type: 'error', message: data.error ?? 'Erro ao processar arquivo' })
      }
    } catch {
      setIngestStatus({ type: 'error', message: 'Erro ao enviar arquivo.' })
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // Fragments tab
  const [fragments, setFragments] = useState<{ id: string; text: string; source: string; sourceType: string; createdAt: string }[]>([])
  const [loadingFragments, setLoadingFragments] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)

  const loadFragments = useCallback(async () => {
    setLoadingFragments(true)
    try {
      const res = await fetch('/api/fragments')
      const data = await res.json() as { fragments: typeof fragments }
      setFragments(data.fragments)
    } finally {
      setLoadingFragments(false)
    }
  }, [])

  useEffect(() => {
    if (tab === 'fragmentos') loadFragments()
  }, [tab, loadFragments])

  const handleClear = async () => {
    if (!confirmClear) { setConfirmClear(true); return }
    await fetch('/api/fragments', { method: 'DELETE' })
    setFragments([])
    setFragmentCount(0)
    setConfirmClear(false)
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
      <header className="border-b border-gray-800 px-6 py-4 shrink-0">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <div className="w-9 h-9 bg-violet-600 rounded-xl flex items-center justify-center shadow-lg">
            <span className="text-white text-sm font-bold">SB</span>
          </div>
          <div>
            <h1 className="text-lg font-bold text-white leading-tight">Second Brain</h1>
            <p className="text-xs text-gray-500">sua mente artificial pessoal</p>
          </div>
          {fragmentCount !== null && (
            <span className="ml-auto text-xs text-gray-500 bg-gray-900 px-3 py-1 rounded-full border border-gray-800">
              {fragmentCount} fragmento{fragmentCount !== 1 ? 's' : ''} de conhecimento
            </span>
          )}
        </div>
      </header>

      <div className="max-w-4xl mx-auto w-full px-6 pt-5 shrink-0">
        <div className="flex gap-1 bg-gray-900 p-1 rounded-xl w-fit border border-gray-800">
          {(
            [
              { id: 'aprender', icon: '📚', label: 'Aprender' },
              { id: 'perguntar', icon: '🔍', label: 'Perguntar' },
              { id: 'fragmentos', icon: '🧩', label: 'Memoria' },
            ] as { id: Tab; icon: string; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${
                tab === t.id ? 'bg-violet-600 text-white shadow' : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-4xl mx-auto w-full px-6 py-6 flex-1 flex flex-col">

        {/* APRENDER */}
        {tab === 'aprender' && (
          <div className="space-y-5">
            <div>
              <h2 className="text-2xl font-bold text-white">Ensine algo novo</h2>
              <p className="text-gray-400 text-sm mt-1">Cole texto, fale por voz ou faca upload de um arquivo.</p>
            </div>

            <div className="relative">
              <textarea
                value={teachText}
                onChange={(e) => setTeachText(e.target.value)}
                placeholder="O que voce quer ensinar? Cole um texto, transcricao, ideia, conceito..."
                rows={7}
                className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 pr-14 text-gray-100 placeholder-gray-600 focus:outline-none focus:border-violet-500 resize-none transition-colors"
              />
              <button
                type="button"
                onClick={() => startVoice((t) => setTeachText((prev) => (prev ? prev + '\n' + t : t)), setIsListeningTeach)}
                className={`absolute bottom-3 right-3 p-2.5 rounded-xl transition-all ${
                  isListeningTeach ? 'bg-red-500 text-white animate-pulse' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}
              >
                🎤
              </button>
            </div>

            <input
              type="text"
              value={teachSource}
              onChange={(e) => setTeachSource(e.target.value)}
              placeholder="Fonte (opcional): nome do livro, artigo, reuniao..."
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-gray-100 placeholder-gray-600 focus:outline-none focus:border-violet-500 transition-colors"
            />

            <button
              onClick={handleIngest}
              disabled={isIngesting || !teachText.trim()}
              className="w-full py-3 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all"
            >
              {isIngesting ? 'Aprendendo...' : '🧠 Ensinar ao Second Brain'}
            </button>

            <div className="flex items-center gap-3">
              <div className="flex-1 border-t border-gray-800" />
              <span className="text-xs text-gray-600">ou envie um arquivo</span>
              <div className="flex-1 border-t border-gray-800" />
            </div>

            <div
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                isUploading ? 'border-violet-500 bg-violet-900/10' : 'border-gray-700 hover:border-violet-500'
              }`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFileUpload(f) }}
            >
              <div className="text-4xl mb-2">{isUploading ? '⟳' : '📄'}</div>
              <p className="text-gray-400 text-sm">{isUploading ? 'Processando arquivo...' : 'Arraste ou clique para selecionar'}</p>
              <p className="text-gray-600 text-xs mt-1">.txt · .md · .pdf</p>
              <input ref={fileInputRef} type="file" accept=".txt,.md,.pdf" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f) }} />
            </div>

            {ingestStatus && (
              <div className={`px-4 py-3 rounded-xl text-sm border ${
                ingestStatus.type === 'success'
                  ? 'bg-green-900/20 text-green-300 border-green-800/50'
                  : 'bg-red-900/20 text-red-300 border-red-800/50'
              }`}>
                {ingestStatus.type === 'success' ? '✅ ' : '❌ '}{ingestStatus.message}
              </div>
            )}
          </div>
        )}

        {/* PERGUNTAR */}
        {tab === 'perguntar' && (
          <div className="flex flex-col flex-1 gap-5">
            <div>
              <h2 className="text-2xl font-bold text-white">Pergunte ao seu Second Brain</h2>
              <p className="text-gray-400 text-sm mt-1">Ele busca tudo que aprendeu e sintetiza uma resposta com as fontes.</p>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto min-h-0 pb-2">
              {messages.length === 0 && !queryError && (
                <div className="text-center py-16">
                  <div className="text-6xl mb-4">🧠</div>
                  <p className="text-gray-500">Nenhuma pergunta ainda.</p>
                  <p className="text-xs text-gray-600 mt-2">Ex: "Me conta tudo sobre marketing" · "O que aprendi sobre lideranca?"</p>
                </div>
              )}

              {queryError && (
                <div className="bg-amber-900/20 border border-amber-800/50 text-amber-300 px-5 py-4 rounded-2xl text-sm">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{queryError}</ReactMarkdown>
                </div>
              )}

              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] px-5 py-4 rounded-2xl text-sm ${
                    m.role === 'user' ? 'bg-violet-600 text-white' : 'bg-gray-900 border border-gray-800 text-gray-100'
                  }`}>
                    {m.role === 'user' ? (
                      <p>{m.content}</p>
                    ) : (
                      <div className="prose prose-invert prose-sm max-w-none">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-gray-900 border border-gray-800 px-5 py-4 rounded-2xl">
                    <div className="flex gap-1.5">
                      {[0, 150, 300].map((d) => (
                        <div key={d} className="w-2 h-2 bg-violet-400 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSubmit} className="flex gap-3 shrink-0">
              <div className="relative flex-1">
                <input
                  value={input}
                  onChange={handleInputChange}
                  placeholder="O que quer saber? Pergunte em linguagem natural..."
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 pr-12 text-gray-100 placeholder-gray-600 focus:outline-none focus:border-violet-500 transition-colors"
                />
                <button type="button" onClick={() => startVoice((t) => setInput(t), setIsListeningQuery)}
                  className={`absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg transition-all ${
                    isListeningQuery ? 'text-red-400 animate-pulse' : 'text-gray-500 hover:text-gray-300'
                  }`}>
                  🎤
                </button>
              </div>
              <button type="submit" disabled={isLoading || !input.trim()}
                className="px-5 py-3 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all">
                Perguntar
              </button>
            </form>
          </div>
        )}

        {/* FRAGMENTOS */}
        {tab === 'fragmentos' && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-white">Memoria do Second Brain</h2>
                <p className="text-gray-400 text-sm mt-1">
                  {fragmentCount !== null ? `${fragmentCount} fragmentos armazenados.` : 'Carregando...'}
                </p>
              </div>
              <button onClick={handleClear}
                className={`shrink-0 text-xs px-4 py-2 rounded-lg border transition-all ${
                  confirmClear ? 'bg-red-600 border-red-500 text-white' : 'border-gray-700 text-gray-500 hover:border-red-700 hover:text-red-400'
                }`}>
                {confirmClear ? 'Confirmar limpeza' : 'Limpar tudo'}
              </button>
            </div>

            {loadingFragments && <p className="text-gray-500 text-sm">Carregando fragmentos...</p>}

            {!loadingFragments && fragments.length === 0 && (
              <div className="text-center py-16 text-gray-600">
                <div className="text-5xl mb-4">🧩</div>
                <p>Nenhum fragmento ainda. Va para Aprender!</p>
              </div>
            )}

            <div className="space-y-3">
              {fragments.slice(0, 50).map((f) => (
                <div key={f.id} className="bg-gray-900 border border-gray-800 rounded-xl px-4 py-3 space-y-1">
                  <p className="text-gray-300 text-sm leading-relaxed line-clamp-3">{f.text}</p>
                  <div className="flex gap-3 text-xs text-gray-600">
                    <span>📌 {f.source}</span>
                    <span>{new Date(f.createdAt).toLocaleDateString('pt-BR')}</span>
                    <span className="capitalize">{f.sourceType}</span>
                  </div>
                </div>
              ))}
              {fragments.length > 50 && (
                <p className="text-xs text-gray-600 text-center">Mostrando 50 de {fragments.length} fragmentos.</p>
              )}
            </div>
          </div>
        )}

      </main>
    </div>
  )
}
