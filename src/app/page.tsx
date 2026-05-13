'use client'

import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import dynamic from 'next/dynamic'
import { useChat } from '@ai-sdk/react'

const TopicGraph = dynamic(() => import('./components/TopicGraph'), { ssr: false })
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

type Tab = 'aprender' | 'perguntar' | 'historico' | 'fragmentos' | 'grafo' | 'config'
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
  const [isUploadingAudio, setIsUploadingAudio] = useState(false)
  const audioInputRef = useRef<HTMLInputElement>(null)
  const [urlInput, setUrlInput] = useState('')
  const [isIngestingUrl, setIsIngestingUrl] = useState(false)
  const [youtubeInput, setYoutubeInput] = useState('')
  const [isIngestingYoutube, setIsIngestingYoutube] = useState(false)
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

  const { messages, input, handleInputChange, handleSubmit, isLoading, setInput, setMessages } = useChat({
    api: '/api/query',
    streamProtocol: 'text',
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
      let data: { saved?: number; topics?: string[]; error?: string } = {}
      try { data = await res.json() } catch { /* non-JSON */ }
      if (res.ok) {
        const tagLine = data.topics?.length ? ` Tópicos: ${data.topics.join(', ')}.` : ''
        setIngestStatus({ type: 'success', message: `Aprendi! Criei ${data.saved} fragmento${data.saved !== 1 ? 's' : ''} de conhecimento.${tagLine}` })
        setTeachText('')
        setTeachSource('')
        refreshCount()
      } else {
        setIngestStatus({ type: 'error', message: data.error ?? `Erro do servidor (${res.status})` })
      }
    } catch (err) {
      setIngestStatus({ type: 'error', message: `Erro de rede: ${err instanceof Error ? err.message : String(err)}` })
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
      let data: { saved?: number; fileName?: string; topics?: string[]; error?: string } = {}
      try { data = await res.json() } catch { /* non-JSON */ }
      if (res.ok) {
        const tagLine = data.topics?.length ? ` Tópicos: ${data.topics.join(', ')}.` : ''
        setIngestStatus({ type: 'success', message: `"${data.fileName}" processado! ${data.saved} fragmentos criados.${tagLine}` })
        refreshCount()
      } else {
        setIngestStatus({ type: 'error', message: data.error ?? `Erro do servidor (${res.status})` })
      }
    } catch {
      setIngestStatus({ type: 'error', message: 'Erro ao enviar arquivo.' })
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // Upload audio → Whisper
  const handleAudioUpload = async (file: File) => {
    setIsUploadingAudio(true)
    setIngestStatus(null)
    const formData = new FormData()
    formData.append('file', file)
    try {
      const res = await fetch('/api/ingest/audio', { method: 'POST', body: formData })
      let data: { saved?: number; fileName?: string; topics?: string[]; chars?: number; error?: string } = {}
      try { data = await res.json() } catch { /* non-JSON */ }
      if (res.ok) {
        const tagLine = data.topics?.length ? ` Tópicos: ${data.topics.join(', ')}.` : ''
        setIngestStatus({ type: 'success', message: `"${data.fileName}" transcrito! ${data.chars?.toLocaleString('pt-BR')} caracteres → ${data.saved} fragmentos.${tagLine}` })
        refreshCount()
      } else {
        setIngestStatus({ type: 'error', message: data.error ?? `Erro do servidor (${res.status})` })
      }
    } catch {
      setIngestStatus({ type: 'error', message: 'Erro ao enviar áudio.' })
    } finally {
      setIsUploadingAudio(false)
    }
  }

  // Ingest URL
  const handleIngestUrl = async () => {
    if (!urlInput.trim() || isIngestingUrl) return
    setIsIngestingUrl(true)
    setIngestStatus(null)
    try {
      const res = await fetch('/api/ingest/url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim() }),
      })
      let data: { saved?: number; title?: string; topics?: string[]; error?: string } = {}
      try { data = await res.json() } catch { /* non-JSON */ }
      if (res.ok) {
        const tagLine = data.topics?.length ? ` Tópicos: ${data.topics.join(', ')}.` : ''
        setIngestStatus({ type: 'success', message: `"${data.title}" processado! ${data.saved} fragmentos criados.${tagLine}` })
        setUrlInput('')
        refreshCount()
      } else {
        setIngestStatus({ type: 'error', message: data.error ?? `Erro do servidor (${res.status})` })
      }
    } catch (err) {
      setIngestStatus({ type: 'error', message: `Erro de rede: ${err instanceof Error ? err.message : String(err)}` })
    } finally {
      setIsIngestingUrl(false)
    }
  }

  // Ingest YouTube
  const handleIngestYoutube = async () => {
    if (!youtubeInput.trim() || isIngestingYoutube) return
    setIsIngestingYoutube(true)
    setIngestStatus(null)
    try {
      const res = await fetch('/api/ingest/youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: youtubeInput.trim() }),
      })
      let data: { saved?: number; videoId?: string; topics?: string[]; error?: string } = {}
      try { data = await res.json() } catch { /* non-JSON */ }
      if (res.ok) {
        const tagLine = data.topics?.length ? ` Tópicos: ${data.topics.join(', ')}.` : ''
        setIngestStatus({ type: 'success', message: `Transcrição do vídeo processada! ${data.saved} fragmentos criados.${tagLine}` })
        setYoutubeInput('')
        refreshCount()
      } else {
        setIngestStatus({ type: 'error', message: data.error ?? `Erro do servidor (${res.status})` })
      }
    } catch (err) {
      setIngestStatus({ type: 'error', message: `Erro de rede: ${err instanceof Error ? err.message : String(err)}` })
    } finally {
      setIsIngestingYoutube(false)
    }
  }

  // History tab
  type Conversation = { id: string; question: string; answer: string; createdAt: string }
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [confirmClearHistory, setConfirmClearHistory] = useState(false)
  const [deletingConvId, setDeletingConvId] = useState<string | null>(null)
  const [expandedConvId, setExpandedConvId] = useState<string | null>(null)
  const [historySearch, setHistorySearch] = useState('')
  const [historyDateFilter, setHistoryDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('all')

  const filteredConversations = useMemo(() => {
    const now = new Date()
    return conversations.filter((c) => {
      if (historySearch.trim()) {
        const q = historySearch.toLowerCase()
        if (!c.question.toLowerCase().includes(q) && !c.answer.toLowerCase().includes(q)) return false
      }
      if (historyDateFilter !== 'all') {
        const d = new Date(c.createdAt)
        if (historyDateFilter === 'today') {
          if (d.toDateString() !== now.toDateString()) return false
        } else if (historyDateFilter === 'week') {
          const weekAgo = new Date(now); weekAgo.setDate(now.getDate() - 7)
          if (d < weekAgo) return false
        } else if (historyDateFilter === 'month') {
          const monthAgo = new Date(now); monthAgo.setMonth(now.getMonth() - 1)
          if (d < monthAgo) return false
        }
      }
      return true
    })
  }, [conversations, historySearch, historyDateFilter])

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true)
    try {
      const res = await fetch('/api/history')
      const data = await res.json() as { conversations: Conversation[] }
      setConversations(data.conversations ?? [])
    } finally {
      setLoadingHistory(false)
    }
  }, [])

  useEffect(() => {
    if (tab === 'historico') loadHistory()
  }, [tab, loadHistory])

  const handleClearHistory = async () => {
    if (!confirmClearHistory) { setConfirmClearHistory(true); return }
    await fetch('/api/history', { method: 'DELETE' })
    setConversations([])
    setConfirmClearHistory(false)
  }

  const handleDeleteConversation = async (id: string) => {
    setDeletingConvId(id)
    try {
      await fetch(`/api/history/${id}`, { method: 'DELETE' })
      setConversations((prev) => prev.filter((c) => c.id !== id))
    } finally {
      setDeletingConvId(null)
    }
  }

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    window.location.href = '/login'
  }

  // Fragments tab
  const [fragments, setFragments] = useState<{ id: string; text: string; source: string; sourceType: string; createdAt: string }[]>([])
  const [loadingFragments, setLoadingFragments] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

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

  const handleDeleteFragment = async (id: string) => {
    setDeletingId(id)
    try {
      await fetch(`/api/fragments/${id}`, { method: 'DELETE' })
      setFragments((prev) => prev.filter((f) => f.id !== id))
      setFragmentCount((prev) => (prev !== null ? prev - 1 : null))
    } finally {
      setDeletingId(null)
    }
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
          <button
            onClick={handleLogout}
            className="text-xs text-gray-600 hover:text-gray-400 ml-2 px-2 py-1 rounded-lg hover:bg-gray-900 transition-all"
            title="Sair"
          >
            🔒 Sair
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto w-full px-6 pt-5 shrink-0">
        <div className="flex gap-1 bg-gray-900 p-1 rounded-xl w-fit border border-gray-800">
          {(
            [
              { id: 'aprender', icon: '📚', label: 'Aprender' },
              { id: 'perguntar', icon: '🔍', label: 'Perguntar' },
              { id: 'historico', icon: '📜', label: 'Histórico' },
              { id: 'fragmentos', icon: '🧩', label: 'Memoria' },
              { id: 'grafo', icon: '🕸️', label: 'Grafo' },
              { id: 'config', icon: '⚙️', label: 'Config' },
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
              <p className="text-gray-400 text-sm mt-1">Cole texto, fale por voz, cole um link, video do YouTube ou faca upload de um arquivo.</p>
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

            <button
              type="button"
              onClick={() => { setTeachText(''); setTeachSource(''); setIngestStatus(null) }}
              className="w-full py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-gray-200 text-sm font-medium rounded-xl border border-gray-700 transition-all"
            >
              🔄 Limpar tela
            </button>

            <div className="flex items-center gap-3">
              <div className="flex-1 border-t border-gray-800" />
              <span className="text-xs text-gray-600">ou cole um link</span>
              <div className="flex-1 border-t border-gray-800" />
            </div>

            <div className="flex gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleIngestUrl() }}
                placeholder="https://exemplo.com/artigo"
                className="flex-1 bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-gray-100 placeholder-gray-600 focus:outline-none focus:border-violet-500 transition-colors"
                disabled={isIngestingUrl}
              />
              <button
                onClick={handleIngestUrl}
                disabled={isIngestingUrl || !urlInput.trim()}
                className="px-5 py-3 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all shrink-0"
              >
                {isIngestingUrl ? '⟳' : '🌐'}
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 border-t border-gray-800" />
              <span className="text-xs text-gray-600">ou cole um link do YouTube</span>
              <div className="flex-1 border-t border-gray-800" />
            </div>

            <div className="flex gap-2">
              <input
                type="url"
                value={youtubeInput}
                onChange={(e) => setYoutubeInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleIngestYoutube() }}
                placeholder="https://youtube.com/watch?v=..."
                className="flex-1 bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-gray-100 placeholder-gray-600 focus:outline-none focus:border-red-500 transition-colors"
                disabled={isIngestingYoutube}
              />
              <button
                onClick={handleIngestYoutube}
                disabled={isIngestingYoutube || !youtubeInput.trim()}
                className="px-5 py-3 bg-red-700 hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all shrink-0"
              >
                {isIngestingYoutube ? '⟳' : '▶️'}
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 border-t border-gray-800" />
              <span className="text-xs text-gray-600">ou envie um arquivo</span>
              <div className="flex-1 border-t border-gray-800" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div
                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                  isUploading ? 'border-violet-500 bg-violet-900/10' : 'border-gray-700 hover:border-violet-500'
                }`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFileUpload(f) }}
              >
                <div className="text-3xl mb-1.5">{isUploading ? '⟳' : '📄'}</div>
                <p className="text-gray-400 text-sm">{isUploading ? 'Processando...' : 'Texto / PDF'}</p>
                <p className="text-gray-600 text-xs mt-1">.txt · .md · .pdf</p>
                <input ref={fileInputRef} type="file" accept=".txt,.md,.pdf" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f) }} />
              </div>

              <div
                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                  isUploadingAudio ? 'border-orange-500 bg-orange-900/10' : 'border-gray-700 hover:border-orange-500'
                }`}
                onClick={() => audioInputRef.current?.click()}
              >
                <div className="text-3xl mb-1.5">{isUploadingAudio ? '⟳' : '🎙️'}</div>
                <p className="text-gray-400 text-sm">{isUploadingAudio ? 'Transcrevendo...' : 'Áudio / Vídeo'}</p>
                <p className="text-gray-600 text-xs mt-1">.mp3 · .m4a · .wav · .mp4</p>
                <input ref={audioInputRef} type="file" accept=".mp3,.mp4,.m4a,.wav,.webm,.ogg,.flac" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleAudioUpload(f); if (audioInputRef.current) audioInputRef.current.value = '' }} />
              </div>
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
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-white">Pergunte ao seu Second Brain</h2>
                <p className="text-gray-400 text-sm mt-1">Ele busca tudo que aprendeu e sintetiza uma resposta com as fontes.</p>
              </div>
              {messages.length > 0 && (
                <button
                  onClick={() => setMessages([])}
                  className="shrink-0 text-xs px-4 py-2 rounded-lg border border-gray-700 text-gray-500 hover:border-red-700 hover:text-red-400 transition-all"
                >
                  🔄 Limpar conversa
                </button>
              )}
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

        {/* HISTORICO */}
        {tab === 'historico' && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-white">Histórico de Perguntas</h2>
                <p className="text-gray-400 text-sm mt-1">
                  {filteredConversations.length !== conversations.length
                    ? `${filteredConversations.length} de ${conversations.length} conversa${conversations.length !== 1 ? 's' : ''}.`
                    : conversations.length > 0 ? `${conversations.length} conversa${conversations.length !== 1 ? 's' : ''} salva${conversations.length !== 1 ? 's' : ''}.` : 'Nenhuma conversa ainda.'}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={loadHistory} className="text-xs px-3 py-2 rounded-lg border border-gray-700 text-gray-500 hover:text-gray-300 hover:border-gray-600 transition-all">
                  🔄
                </button>
                {conversations.length > 0 && (
                  <button onClick={handleClearHistory}
                    className={`text-xs px-4 py-2 rounded-lg border transition-all ${confirmClearHistory ? 'bg-red-600 border-red-500 text-white' : 'border-gray-700 text-gray-500 hover:border-red-700 hover:text-red-400'}`}>
                    {confirmClearHistory ? 'Confirmar' : 'Limpar tudo'}
                  </button>
                )}
              </div>
            </div>

            {conversations.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Buscar por palavra-chave..."
                  className="flex-1 bg-gray-900 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-violet-500 transition-colors"
                />
                <div className="flex gap-1 bg-gray-900 border border-gray-700 rounded-xl p-1">
                  {(['all', 'today', 'week', 'month'] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setHistoryDateFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${historyDateFilter === f ? 'bg-violet-600 text-white' : 'text-gray-500 hover:text-gray-300'}`}
                    >
                      {f === 'all' ? 'Tudo' : f === 'today' ? 'Hoje' : f === 'week' ? '7 dias' : '30 dias'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loadingHistory && <p className="text-gray-500 text-sm">Carregando histórico...</p>}

            {!loadingHistory && conversations.length === 0 && (
              <div className="text-center py-16 text-gray-600">
                <div className="text-5xl mb-4">📜</div>
                <p>Nenhuma pergunta ainda. Vá para Perguntar!</p>
              </div>
            )}

            {!loadingHistory && conversations.length > 0 && filteredConversations.length === 0 && (
              <div className="text-center py-10 text-gray-600">
                <p>Nenhuma conversa encontrada com esses filtros.</p>
                <button onClick={() => { setHistorySearch(''); setHistoryDateFilter('all') }} className="mt-2 text-xs text-violet-400 hover:text-violet-300">Limpar filtros</button>
              </div>
            )}

            <div className="space-y-3">
              {filteredConversations.map((c) => (
                <div key={c.id} className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      onClick={() => setExpandedConvId(expandedConvId === c.id ? null : c.id)}
                      className="flex-1 text-left"
                    >
                      <p className="text-violet-300 font-medium text-sm leading-snug">{c.question}</p>
                      <p className="text-xs text-gray-600 mt-1">{new Date(c.createdAt).toLocaleString('pt-BR')}</p>
                    </button>
                    <button
                      onClick={() => handleDeleteConversation(c.id)}
                      disabled={deletingConvId === c.id}
                      className="shrink-0 text-xs px-2.5 py-1 rounded-lg border border-gray-700 text-gray-600 hover:border-red-700 hover:text-red-400 disabled:opacity-40 transition-all"
                    >
                      {deletingConvId === c.id ? '...' : '🗑️'}
                    </button>
                  </div>
                  {expandedConvId === c.id && (
                    <div className="mt-3 pt-3 border-t border-gray-800 prose prose-invert prose-sm max-w-none text-gray-300">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{c.answer}</ReactMarkdown>
                    </div>
                  )}
                  {expandedConvId !== c.id && (
                    <p className="mt-2 text-gray-600 text-xs line-clamp-2">{c.answer}</p>
                  )}
                </div>
              ))}
            </div>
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
              <div className="flex gap-2 shrink-0">
                <a
                  href="/api/vault/export?format=json"
                  download
                  className="text-xs px-3 py-2 rounded-lg border border-gray-700 text-gray-500 hover:border-violet-600 hover:text-violet-400 transition-all"
                  title="Exportar como JSON"
                >
                  ⬇️ JSON
                </a>
                <a
                  href="/api/vault/export?format=markdown"
                  download
                  className="text-xs px-3 py-2 rounded-lg border border-gray-700 text-gray-500 hover:border-violet-600 hover:text-violet-400 transition-all"
                  title="Exportar como Markdown"
                >
                  ⬇️ MD
                </a>
                <button onClick={handleClear}
                  className={`text-xs px-4 py-2 rounded-lg border transition-all ${
                    confirmClear ? 'bg-red-600 border-red-500 text-white' : 'border-gray-700 text-gray-500 hover:border-red-700 hover:text-red-400'
                  }`}>
                  {confirmClear ? 'Confirmar limpeza' : 'Limpar tudo'}
                </button>
              </div>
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
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex gap-3 text-xs text-gray-600">
                      <span>📌 {f.source}</span>
                      <span>{new Date(f.createdAt).toLocaleDateString('pt-BR')}</span>
                      <span className="capitalize">{f.sourceType}</span>
                    </div>
                    <button
                      onClick={() => handleDeleteFragment(f.id)}
                      disabled={deletingId === f.id}
                      className="shrink-0 text-xs px-2.5 py-1 rounded-lg border border-gray-700 text-gray-600 hover:border-red-700 hover:text-red-400 disabled:opacity-40 transition-all"
                    >
                      {deletingId === f.id ? '...' : '🗑️'}
                    </button>
                  </div>
                </div>
              ))}
              {fragments.length > 50 && (
                <p className="text-xs text-gray-600 text-center">Mostrando 50 de {fragments.length} fragmentos.</p>
              )}
            </div>
          </div>
        )}

        {/* CONFIG */}
        {tab === 'config' && (
          <div className="space-y-8 pb-10">

            {/* SOBRE */}
            <section className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-violet-600 rounded-xl flex items-center justify-center">
                  <span className="text-white font-bold">SB</span>
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Second Brain</h2>
                  <p className="text-xs text-gray-500">v0.1.0 · Personal Knowledge Base</p>
                </div>
              </div>
              <p className="text-gray-400 text-sm leading-relaxed">
                Uma mente artificial pessoal que aprende o que voce ensina e lembra tudo quando voce perguntar.
                Voce ensina com texto, voz ou arquivos. Ela fragmenta, vetoriza e conecta semanticamente.
                Quando voce pergunta, ela busca por significado — nao por palavra-chave — e sintetiza uma resposta citando as fontes.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {['Next.js 16', 'TypeScript', 'OpenAI Embeddings', 'Claude Sonnet', 'MariaDB', 'Busca Semantica'].map((t) => (
                  <span key={t} className="text-xs bg-gray-800 text-gray-400 px-3 py-1 rounded-full border border-gray-700">{t}</span>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-gray-800 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-gray-600">Versao</span>
                  <p className="text-gray-300 mt-0.5">0.1.0</p>
                </div>
                <div>
                  <span className="text-gray-600">Fragmentos</span>
                  <p className="text-gray-300 mt-0.5">{fragmentCount ?? '—'} armazenados</p>
                </div>
                <div>
                  <span className="text-gray-600">Repositorio</span>
                  <p className="text-gray-300 mt-0.5 break-all">
                    <a href="https://github.com/fasterdrible-lab/SECOND-BRAIN" target="_blank" rel="noopener noreferrer"
                      className="text-violet-400 hover:text-violet-300">github.com/fasterdrible-lab/SECOND-BRAIN</a>
                  </p>
                </div>
                <div>
                  <span className="text-gray-600">Infraestrutura</span>
                  <p className="text-gray-300 mt-0.5">VPS · MariaDB · Vercel</p>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-gray-800">
                <p className="text-xs text-gray-600 text-center">
                  Copyright &copy; 2026{' '}
                  <span className="text-gray-500 font-medium">HEXAGON TECNOLOGIA</span>.
                  {' '}Todos os direitos reservados.
                </p>
              </div>
            </section>

            {/* MANUAL DO USUARIO */}
            <section>
              <h3 className="text-lg font-bold text-white mb-4">📖 Manual do Usuario</h3>
              <div className="space-y-4">

                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                  <h4 className="text-violet-400 font-semibold mb-2">📚 Aba Aprender — como ensinar</h4>
                  <div className="text-gray-400 text-sm space-y-2">
                    <p><span className="text-gray-200 font-medium">Texto:</span> Cole qualquer texto no campo grande — artigo, anotacao, trecho de livro, ideia. Coloque a fonte (nome do livro, URL, etc.) e clique em Ensinar.</p>
                    <p><span className="text-gray-200 font-medium">Voz:</span> Clique no microfone 🎤 e fale naturalmente em portugues. O texto aparece automaticamente. Ideal para capturar ideias rapidas.</p>
                    <p><span className="text-gray-200 font-medium">Arquivo:</span> Arraste ou clique na area pontilhada. Formatos aceitos: .txt, .md, .pdf. O sistema quebra o conteudo em fragmentos automaticamente.</p>
                    <p className="text-xs text-gray-600 border-t border-gray-800 pt-2 mt-2">💡 Quanto mais voce ensina, mais rica fica a busca. Ensine em pequenas sessoes frequentes.</p>
                  </div>
                </div>

                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                  <h4 className="text-violet-400 font-semibold mb-2">🔍 Aba Perguntar — como consultar</h4>
                  <div className="text-gray-400 text-sm space-y-2">
                    <p><span className="text-gray-200 font-medium">Linguagem natural:</span> Escreva ou fale como se estivesse conversando. Nao precisa de palavras exatas — a busca e por significado.</p>
                    <p><span className="text-gray-200 font-medium">Exemplos de perguntas:</span></p>
                    <ul className="list-disc list-inside space-y-1 text-gray-500 text-xs ml-2">
                      <li>"Me conta tudo que voce sabe sobre marketing digital"</li>
                      <li>"Qual a diferenca entre lideranca e gestao que aprendi?"</li>
                      <li>"Tem alguma conexao entre psicologia e vendas?"</li>
                      <li>"O que aprendi sobre produtividade esse mes?"</li>
                    </ul>
                    <p><span className="text-gray-200 font-medium">Fontes citadas:</span> O Second Brain sempre indica de onde veio cada informacao na resposta.</p>
                    <p className="text-xs text-gray-600 border-t border-gray-800 pt-2 mt-2">⚠️ Se a base estiver vazia, va para Aprender primeiro. A qualidade da resposta depende do que foi ensinado.</p>
                  </div>
                </div>

                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                  <h4 className="text-violet-400 font-semibold mb-2">🧩 Aba Memoria — sua base de conhecimento</h4>
                  <div className="text-gray-400 text-sm space-y-2">
                    <p>Visualize todos os fragmentos armazenados — cada pedaco de texto que o sistema aprendeu, com fonte e data.</p>
                    <p><span className="text-gray-200 font-medium">Limpar tudo:</span> Apaga toda a base de conhecimento. Exige confirmacao dupla. Irreversivel.</p>
                    <p className="text-xs text-gray-600 border-t border-gray-800 pt-2 mt-2">💾 Os dados ficam em: OneDrive/SECON BRAIN/.secrets/data/knowledge.json — com backup automatico pelo OneDrive.</p>
                  </div>
                </div>

              </div>
            </section>

            {/* VPS + BANCO */}
            <section>
              <h3 className="text-lg font-bold text-white mb-4">🖥️ Infraestrutura — VPS e Banco de Dados</h3>
              <div className="bg-gray-900 border border-violet-900/40 rounded-xl p-5 space-y-4">
                <p className="text-sm text-gray-300">
                  Voce tem uma <span className="text-violet-400 font-medium">VPS</span> e um <span className="text-violet-400 font-medium">banco de dados</span>. A resposta e: <span className="text-green-400 font-semibold">sim, vale muito a pena migrar</span>.
                </p>

                <div className="grid grid-cols-1 gap-3 text-sm">
                  <div className="bg-gray-800/50 rounded-lg p-4">
                    <p className="text-white font-medium mb-1">Situacao atual (local)</p>
                    <ul className="text-gray-400 text-xs space-y-1">
                      <li>• knowledge.json no OneDrive — funciona, mas lento com milhares de fragmentos</li>
                      <li>• Busca por cosine similarity em memoria RAM — O(n) linear</li>
                      <li>• Acessivel so na maquina local</li>
                      <li>• Sem historico de conversas</li>
                    </ul>
                  </div>
                  <div className="bg-violet-900/20 border border-violet-800/30 rounded-lg p-4">
                    <p className="text-white font-medium mb-1">Com VPS + PostgreSQL + pgvector</p>
                    <ul className="text-green-400 text-xs space-y-1">
                      <li>✓ Acesso de qualquer dispositivo (celular, tablet, outro PC)</li>
                      <li>✓ Busca vetorial indexada — muito mais rapida com milhares de fragmentos</li>
                      <li>✓ Historico de perguntas e respostas salvo</li>
                      <li>✓ Backup real do banco, nao depende do OneDrive</li>
                      <li>✓ Permite usuarios multiplos no futuro</li>
                    </ul>
                  </div>
                </div>

                <div>
                  <p className="text-gray-400 text-xs font-medium mb-2">Tabelas necessarias no PostgreSQL:</p>
                  <pre className="bg-gray-950 text-green-400 text-xs rounded-lg p-4 overflow-x-auto leading-relaxed">{`-- Habilitar extensao vetorial
CREATE EXTENSION IF NOT EXISTS vector;

-- Fragmentos de conhecimento
CREATE TABLE fragments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  text        TEXT NOT NULL,
  source      TEXT NOT NULL,
  source_type TEXT NOT NULL,
  embedding   vector(1536),
  topics      TEXT[],
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Indice para busca vetorial rapida
CREATE INDEX ON fragments
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- Historico de perguntas
CREATE TABLE query_history (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question   TEXT NOT NULL,
  answer     TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);`}</pre>
                </div>

                <div>
                  <p className="text-gray-400 text-xs font-medium mb-2">O que muda no backend:</p>
                  <ul className="text-gray-400 text-xs space-y-1">
                    <li>• <code className="text-violet-300">knowledge.ts</code> → substitui por cliente PostgreSQL (<code className="text-violet-300">pg</code> ou Supabase)</li>
                    <li>• <code className="text-violet-300">search.ts</code> → substitui por query SQL com operador pgvector <code className="text-violet-300">&lt;=&gt;</code></li>
                    <li>• Deploy: <code className="text-violet-300">npm run build && npm start</code> na VPS com PM2 ou Docker</li>
                  </ul>
                </div>
              </div>
            </section>

            {/* MELHORIAS */}
            <section>
              <h3 className="text-lg font-bold text-white mb-4">🚀 Melhorias Sugeridas</h3>
              <div className="space-y-3">
                {[
                  { priority: 'Alta', color: 'text-red-400', icon: '🔴', items: [
                    'Migrar para PostgreSQL + pgvector na VPS (busca 100x mais rapida)',
                    'Salvar historico de perguntas e respostas',
                    'Autenticacao simples (senha unica) para acesso remoto seguro',
                  ]},
                  { priority: 'Media', color: 'text-yellow-400', icon: '🟡', items: [
                    'Ingestao de URLs — colar link, sistema le e aprende o conteudo',
                    'Ingestao de YouTube — colar link de video, extrai transcricao',
                    'Auto-tagging de topicos por LLM ao ingerar cada fragmento',
                    'PWA — instalar no celular como app nativo',
                  ]},
                  { priority: 'Baixa', color: 'text-green-400', icon: '🟢', items: [
                    'Exportar base de conhecimento como JSON ou Markdown',
                    'Grafo visual de conexoes entre topicos (react-force-graph)',
                    'Filtrar perguntas por data, fonte ou topico',
                    'Transcricao de audio longo (reunioes, podcasts) via Whisper API',
                  ]},
                ].map(({ priority, color, icon, items }) => (
                  <div key={priority} className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                    <p className={`text-sm font-semibold ${color} mb-2`}>{icon} Prioridade {priority}</p>
                    <ul className="space-y-1">
                      {items.map((item) => (
                        <li key={item} className="text-gray-400 text-xs flex gap-2">
                          <span className="text-gray-600 shrink-0">—</span>{item}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

          </div>
        )}

        {/* GRAFO */}
        {tab === 'grafo' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-white">🕸️ Grafo de Tópicos</h2>
                <p className="text-xs text-gray-500 mt-1">Cada nó é um tópico. As arestas ligam tópicos que aparecem juntos nos mesmos fragmentos.</p>
              </div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden">
              <TopicGraph />
            </div>
            <div className="flex gap-4 text-xs text-gray-600">
              <span>● Tamanho do nó = número de fragmentos</span>
              <span>● Espessura da aresta = força da co-ocorrência</span>
              <span>● Partículas = conexão ativa</span>
            </div>
          </div>
        )}

      </main>
    </div>
  )
}
