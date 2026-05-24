'use client'

import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import dynamic from 'next/dynamic'
import { useChat } from '@ai-sdk/react'

const TopicGraph = dynamic(() => import('./components/TopicGraph'), { ssr: false })
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

type Tab = 'aprender' | 'perguntar' | 'historico' | 'fragmentos' | 'grafo' | 'config'
type IngestStatus = { type: 'success' | 'error'; message: string } | null
type AiProviderId = 'deepseek' | 'openai'
type AiProviderOption = {
  id: AiProviderId
  label: string
  model: string
  configured: boolean
}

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

  // Current user profile
  type CurrentUser = { id: string; name: string; email: string; plan: string; role: string; status: string; createdAt: string }
  type ManagedUser = CurrentUser
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null)
  const [profileName, setProfileName] = useState('')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [pwMsg, setPwMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [pwSaving, setPwSaving] = useState(false)
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersMsg, setUsersMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [userActionId, setUserActionId] = useState<string | null>(null)
  const [usersSectionOpen, setUsersSectionOpen] = useState(false)

  const loadCurrentUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me')
      if (!res.ok) return
      const data = await res.json() as { user: CurrentUser }
      setCurrentUser(data.user)
      setProfileName(data.user.name)
    } catch { /* nao bloqueia */ }
  }, [])

  useEffect(() => { loadCurrentUser() }, [loadCurrentUser])

  const handleSaveName = async () => {
    if (!profileName.trim() || profileSaving) return
    setProfileSaving(true)
    setProfileMsg(null)
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: profileName.trim() }),
      })
      const data = await res.json() as { error?: string }
      if (res.ok) {
        setCurrentUser((u) => u ? { ...u, name: profileName.trim() } : u)
        setProfileMsg({ type: 'success', text: 'Nome atualizado com sucesso!' })
      } else {
        setProfileMsg({ type: 'error', text: data.error ?? 'Erro ao salvar' })
      }
    } catch {
      setProfileMsg({ type: 'error', text: 'Erro de rede' })
    } finally {
      setProfileSaving(false)
    }
  }

  const handleChangePassword = async () => {
    if (newPw.length < 8) { setPwMsg({ type: 'error', text: 'Nova senha deve ter ao menos 8 caracteres' }); return }
    if (newPw !== confirmPw) { setPwMsg({ type: 'error', text: 'As senhas não coincidem' }); return }
    setPwSaving(true)
    setPwMsg(null)
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      })
      const data = await res.json() as { error?: string }
      if (res.ok) {
        setPwMsg({ type: 'success', text: 'Senha alterada com sucesso!' })
        setCurrentPw(''); setNewPw(''); setConfirmPw('')
        setShowPasswordForm(false)
      } else {
        setPwMsg({ type: 'error', text: data.error ?? 'Erro ao alterar senha' })
      }
    } catch {
      setPwMsg({ type: 'error', text: 'Erro de rede' })
    } finally {
      setPwSaving(false)
    }
  }

  const loadManagedUsers = useCallback(async () => {
    if (currentUser?.role !== 'admin') return
    setUsersLoading(true)
    setUsersMsg(null)
    try {
      const res = await fetch('/api/admin/users')
      const data = await res.json() as { users?: ManagedUser[]; error?: string }
      if (res.ok) {
        setManagedUsers(data.users ?? [])
      } else {
        setUsersMsg({ type: 'error', text: data.error ?? 'Erro ao carregar usuarios' })
      }
    } catch {
      setUsersMsg({ type: 'error', text: 'Erro de rede ao carregar usuarios' })
    } finally {
      setUsersLoading(false)
    }
  }, [currentUser?.role])

  useEffect(() => {
    if (tab === 'config' && currentUser?.role === 'admin' && usersSectionOpen) {
      loadManagedUsers()
    }
  }, [tab, currentUser?.role, usersSectionOpen, loadManagedUsers])

  const updateManagedUser = async (userId: string, body: Record<string, string>, successText: string) => {
    setUserActionId(userId)
    setUsersMsg(null)
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json() as { error?: string }
      if (res.ok) {
        setUsersMsg({ type: 'success', text: successText })
        await loadManagedUsers()
      } else {
        setUsersMsg({ type: 'error', text: data.error ?? 'Nao foi possivel atualizar usuario' })
      }
    } catch {
      setUsersMsg({ type: 'error', text: 'Erro de rede ao atualizar usuario' })
    } finally {
      setUserActionId(null)
    }
  }

  const resetManagedUserPassword = async (user: ManagedUser) => {
    const password = window.prompt(`Nova senha para ${user.name} (minimo 8 caracteres):`)
    if (password === null) return
    if (password.length < 8) {
      setUsersMsg({ type: 'error', text: 'A nova senha deve ter pelo menos 8 caracteres' })
      return
    }
    await updateManagedUser(user.id, { password }, 'Senha redefinida com sucesso.')
  }

  const deleteManagedUser = async (user: ManagedUser) => {
    const confirmed = window.confirm(`Excluir permanentemente o usuario ${user.name}? Essa acao apaga historico e fragmentos vinculados.`)
    if (!confirmed) return

    setUserActionId(user.id)
    setUsersMsg(null)
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'DELETE',
        headers: { 'x-user-id': currentUser?.id ?? '' },
      })
      const data = await res.json() as { error?: string }
      if (res.ok) {
        setUsersMsg({ type: 'success', text: 'Usuario excluido com sucesso.' })
        await loadManagedUsers()
      } else {
        setUsersMsg({ type: 'error', text: data.error ?? 'Nao foi possivel excluir usuario' })
      }
    } catch {
      setUsersMsg({ type: 'error', text: 'Erro de rede ao excluir usuario' })
    } finally {
      setUserActionId(null)
    }
  }

  // Query mode
  const [isListeningQuery, setIsListeningQuery] = useState(false)
  const [queryError, setQueryError] = useState<string | null>(null)
  const [selectedProvider, setSelectedProvider] = useState<AiProviderId>('deepseek')
  const [providerOptions, setProviderOptions] = useState<AiProviderOption[]>([])
  const [lastQueryText, setLastQueryText] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const loadAiProviders = useCallback(async () => {
    try {
      const res = await fetch('/api/ai/providers')
      if (!res.ok) return
      const data = await res.json() as {
        providers?: AiProviderOption[]
        selectedProvider?: AiProviderId
      }
      setProviderOptions(data.providers ?? [])
      if (data.selectedProvider) setSelectedProvider(data.selectedProvider)
    } catch { /* nao bloqueia */ }
  }, [])

  useEffect(() => { loadAiProviders() }, [loadAiProviders])

  const configuredProviders = useMemo(
    () => providerOptions.filter((provider) => provider.configured),
    [providerOptions],
  )

  const activeProvider = providerOptions.find((provider) => provider.id === selectedProvider)
  const activeProviderLabel = activeProvider?.label ?? (selectedProvider === 'openai' ? 'OpenAI' : 'DeepSeek')

  const getNextProviderId = useCallback((currentProvider: AiProviderId) => {
    if (configuredProviders.length < 2) return null
    const currentIndex = configuredProviders.findIndex((provider) => provider.id === currentProvider)
    return configuredProviders[(currentIndex + 1) % configuredProviders.length].id
  }, [configuredProviders])

  const { messages, input, handleInputChange, handleSubmit, isLoading, setInput, setMessages, append, reload } = useChat({
    api: '/api/query',
    body: { provider: selectedProvider },
    streamProtocol: 'text',
    keepLastMessageOnError: true,
    onError: (err) => {
      let message = `${activeProviderLabel} falhou ao consultar o Second Brain.`
      try {
        const parsed = JSON.parse(err.message) as { error?: string }
        message = parsed.error ?? message
      } catch {
        // Mantem a mensagem segura e amigavel.
      }
      setQueryError(message)
    },
    onFinish: () => setQueryError(null),
  })

  const handleQuerySubmit = (event?: { preventDefault?: () => void }) => {
    if (input.trim()) setLastQueryText(input.trim())
    setQueryError(null)
    handleSubmit(event, { body: { provider: selectedProvider } })
  }

  const handleSwitchProvider = () => {
    const nextProvider = getNextProviderId(selectedProvider)
    if (!nextProvider) {
      setQueryError('Nao ha outra API configurada para alternar.')
      return
    }

    setSelectedProvider(nextProvider)
    setQueryError(null)
  }

  const handleSwitchProviderAndRetry = async () => {
    const nextProvider = getNextProviderId(selectedProvider)
    if (!nextProvider) {
      setQueryError('Nao ha outra API configurada para tentar novamente.')
      return
    }

    const lastUserMessage = [...messages].reverse().find((message) => message.role === 'user')
    const question = lastUserMessage?.content || lastQueryText

    if (!question.trim()) {
      setQueryError('Nao encontrei a ultima pergunta para tentar novamente.')
      return
    }

    setSelectedProvider(nextProvider)
    setQueryError(null)

    if (messages.at(-1)?.role === 'user') {
      await reload({ body: { provider: nextProvider } })
      return
    }

    await append({ role: 'user', content: question }, { body: { provider: nextProvider } })
  }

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
              <div className="flex flex-wrap justify-end gap-2">
                <div className="shrink-0 rounded-lg border border-gray-800 bg-gray-900 px-3 py-2 text-xs text-gray-400">
                  <span className="text-gray-600">API</span>{' '}
                  <span className="font-semibold text-gray-200">{activeProviderLabel}</span>
                </div>
                <button
                  type="button"
                  onClick={handleSwitchProvider}
                  disabled={isLoading || configuredProviders.length < 2}
                  className="shrink-0 rounded-lg border border-gray-700 px-4 py-2 text-xs font-semibold text-gray-300 transition-all hover:border-violet-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Trocar API
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMessages([])}
                    className="shrink-0 text-xs px-4 py-2 rounded-lg border border-gray-700 text-gray-500 hover:border-red-700 hover:text-red-400 transition-all"
                  >
                    🔄 Limpar conversa
                  </button>
                )}
              </div>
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
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSwitchProviderAndRetry}
                      disabled={isLoading || configuredProviders.length < 2}
                      className="rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-gray-950 transition-all hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Trocar API e tentar novamente
                    </button>
                    <button
                      type="button"
                      onClick={handleSwitchProvider}
                      disabled={isLoading || configuredProviders.length < 2}
                      className="rounded-lg border border-amber-700/70 px-3 py-2 text-xs font-semibold text-amber-200 transition-all hover:border-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Apenas trocar API
                    </button>
                  </div>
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

            <form onSubmit={handleQuerySubmit} className="flex gap-3 shrink-0">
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

            {/* PERFIL */}
            {currentUser && (
              <section className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-5">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-violet-600 flex items-center justify-center shrink-0">
                    <span className="text-white text-2xl font-bold uppercase">{currentUser.name.charAt(0)}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-semibold text-lg truncate">{currentUser.name}</p>
                    <p className="text-gray-400 text-sm truncate">{currentUser.email}</p>
                    <div className="flex items-center gap-2 mt-1">
                      {currentUser.plan === 'pro' ? (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white">PRO</span>
                      ) : (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-gray-700 text-gray-300">FREE</span>
                      )}
                      <span className="text-xs text-gray-500">
                        {currentUser.plan === 'free'
                          ? `${fragmentCount ?? 0} / 500 fragmentos`
                          : `${fragmentCount ?? 0} fragmentos (ilimitado)`}
                      </span>
                    </div>
                  </div>
                </div>

                {currentUser.plan === 'free' && fragmentCount !== null && (
                  <div className="w-full bg-gray-800 rounded-full h-1.5">
                    <div
                      className="bg-violet-500 h-1.5 rounded-full transition-all"
                      style={{ width: `${Math.min((fragmentCount / 500) * 100, 100)}%` }}
                    />
                  </div>
                )}

                <div className="border-t border-gray-800 pt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-400 mb-1.5">Nome de exibição</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={profileName}
                        onChange={e => setProfileName(e.target.value)}
                        className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-violet-500"
                      />
                      <button
                        onClick={handleSaveName}
                        disabled={profileSaving || profileName === currentUser.name || !profileName.trim()}
                        className="px-4 py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
                      >
                        {profileSaving ? '...' : 'Salvar'}
                      </button>
                    </div>
                    {profileMsg && (
                      <p className={`text-xs mt-1.5 ${profileMsg.type === 'success' ? 'text-green-400' : 'text-red-400'}`}>{profileMsg.text}</p>
                    )}
                  </div>

                  <button
                    onClick={() => { setShowPasswordForm(v => !v); setPwMsg(null) }}
                    className="text-sm text-violet-400 hover:text-violet-300 font-medium"
                  >
                    {showPasswordForm ? '▲ Fechar' : '🔑 Alterar senha'}
                  </button>

                  {showPasswordForm && (
                    <div className="space-y-2.5 pt-1">
                      <input
                        type="password"
                        placeholder="Senha atual"
                        value={currentPw}
                        onChange={e => setCurrentPw(e.target.value)}
                        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-violet-500"
                      />
                      <input
                        type="password"
                        placeholder="Nova senha (mín. 8 caracteres)"
                        value={newPw}
                        onChange={e => setNewPw(e.target.value)}
                        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-violet-500"
                      />
                      <input
                        type="password"
                        placeholder="Confirmar nova senha"
                        value={confirmPw}
                        onChange={e => setConfirmPw(e.target.value)}
                        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-violet-500"
                      />
                      {pwMsg && (
                        <p className={`text-xs ${pwMsg.type === 'success' ? 'text-green-400' : 'text-red-400'}`}>{pwMsg.text}</p>
                      )}
                      <button
                        onClick={handleChangePassword}
                        disabled={pwSaving || !currentPw || !newPw || !confirmPw}
                        className="w-full py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-lg transition-colors"
                      >
                        {pwSaving ? 'Salvando...' : 'Alterar senha'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="border-t border-gray-800 pt-4">
                  <button
                    onClick={handleLogout}
                    className="w-full py-2.5 bg-gray-800 hover:bg-red-900/30 border border-gray-700 hover:border-red-700 text-gray-400 hover:text-red-400 text-sm font-medium rounded-xl transition-all"
                  >
                    🔒 Sair da conta
                  </button>
                </div>
              </section>
            )}

            <section className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4">
              <button
                type="button"
                onClick={() => setUsersSectionOpen((open) => !open)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-gray-800 bg-gray-950 px-4 py-3 text-left transition-colors hover:border-violet-500/60"
                aria-expanded={usersSectionOpen}
              >
                <div>
                  <h2 className="text-xl font-bold text-white">Gerenciamento de usuarios</h2>
                  <p className="text-sm text-gray-500 mt-1">
                    {currentUser?.role === 'admin'
                      ? 'Abra para permitir usuarios, ajustar perfil e redefinir senhas.'
                      : 'Somente administradores podem acessar os controles de liberação e permissões.'}
                  </p>
                </div>
                <span className="text-2xl text-gray-400">{usersSectionOpen ? '▾' : '▸'}</span>
              </button>

              {usersSectionOpen && (
                <div className="space-y-5">
                  {currentUser?.role !== 'admin' ? (
                    <div className="rounded-xl border border-gray-800 bg-gray-950 px-4 py-4 text-sm text-gray-400">
                      Sua conta atual não tem permissão de administração. Entre com um usuário `admin` para ver os controles de
                      liberação, perfil e senha dos demais usuários.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-gray-500">
                          Permita novos usuarios, ajuste perfil e redefina senha sem deixar a pagina longa.
                        </p>
                        <button
                          onClick={loadManagedUsers}
                          disabled={usersLoading}
                          className="px-3 py-2 rounded-lg border border-gray-700 text-sm text-gray-300 hover:border-violet-500 hover:text-white disabled:opacity-40"
                        >
                          {usersLoading ? 'Atualizando...' : 'Atualizar'}
                        </button>
                      </div>

                      {usersMsg && (
                        <p className={`text-sm ${usersMsg.type === 'success' ? 'text-green-400' : 'text-red-400'}`}>{usersMsg.text}</p>
                      )}

                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-gray-800 text-left text-xs uppercase tracking-wide text-gray-500">
                              <th className="py-3 pr-4">Nome</th>
                              <th className="py-3 pr-4">Email</th>
                              <th className="py-3 pr-4">Perfil</th>
                              <th className="py-3 pr-4">Plano</th>
                              <th className="py-3 pr-4">Status</th>
                              <th className="py-3 pr-4">Acoes</th>
                            </tr>
                          </thead>
                          <tbody>
                            {managedUsers.map((user) => (
                              <tr key={user.id} className="border-b border-gray-800/70 text-gray-300">
                                <td className="py-3 pr-4 font-medium text-white">{user.name}</td>
                                <td className="py-3 pr-4 text-gray-400">{user.email}</td>
                                <td className="py-3 pr-4">
                                  <select
                                    value={user.role}
                                    onChange={(e) => updateManagedUser(user.id, { role: e.target.value }, 'Perfil atualizado.')}
                                    disabled={userActionId === user.id || user.id === currentUser?.id}
                                    className="bg-gray-800 border border-gray-700 rounded-lg px-2 py-1.5 text-gray-200 disabled:opacity-50"
                                  >
                                    <option value="admin">Admin</option>
                                    <option value="user">Usuario</option>
                                  </select>
                                </td>
                                <td className="py-3 pr-4">
                                  <select
                                    value={user.plan}
                                    onChange={(e) => updateManagedUser(user.id, { plan: e.target.value }, 'Plano atualizado.')}
                                    disabled={userActionId === user.id}
                                    className="bg-gray-800 border border-gray-700 rounded-lg px-2 py-1.5 text-gray-200 disabled:opacity-50"
                                  >
                                    <option value="free">Free</option>
                                    <option value="pro">Pro</option>
                                  </select>
                                </td>
                                <td className="py-3 pr-4">
                                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                    user.status === 'active'
                                      ? 'bg-green-500/15 text-green-300'
                                      : user.status === 'pending'
                                        ? 'bg-yellow-500/15 text-yellow-300'
                                        : 'bg-red-500/15 text-red-300'
                                  }`}>
                                    {user.status === 'active' ? 'Ativo' : user.status === 'pending' ? 'Aguardando' : 'Desativado'}
                                  </span>
                                </td>
                                <td className="py-3 pr-4">
                                  <div className="flex flex-wrap gap-2">
                                    {user.status === 'pending' && (
                                      <button
                                        onClick={() => updateManagedUser(user.id, { status: 'active' }, 'Usuario permitido com sucesso.')}
                                        disabled={userActionId === user.id}
                                        className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
                                      >
                                        Permitir usuario
                                      </button>
                                    )}
                                    {user.status !== 'disabled' && user.id !== currentUser?.id && (
                                      <button
                                        onClick={() => updateManagedUser(user.id, { status: 'disabled' }, 'Usuario desativado.')}
                                        disabled={userActionId === user.id}
                                        className="rounded-lg border border-gray-700 px-3 py-1.5 text-xs font-semibold text-gray-300 hover:border-red-700 hover:text-red-300 disabled:opacity-40"
                                      >
                                        Desativar
                                      </button>
                                    )}
                                    {user.status === 'disabled' && (
                                      <button
                                        onClick={() => updateManagedUser(user.id, { status: 'active' }, 'Usuario reativado.')}
                                        disabled={userActionId === user.id}
                                        className="rounded-lg border border-gray-700 px-3 py-1.5 text-xs font-semibold text-gray-300 hover:border-green-700 hover:text-green-300 disabled:opacity-40"
                                      >
                                        Reativar
                                      </button>
                                    )}
                                    <button
                                      onClick={() => resetManagedUserPassword(user)}
                                      disabled={userActionId === user.id}
                                      className="rounded-lg border border-gray-700 px-3 py-1.5 text-xs font-semibold text-gray-300 hover:border-violet-500 hover:text-white disabled:opacity-40"
                                    >
                                      Redefinir senha
                                    </button>
                                    {user.id !== currentUser?.id && (
                                      <button
                                        onClick={() => deleteManagedUser(user)}
                                        disabled={userActionId === user.id}
                                        className="rounded-lg border border-red-900/70 px-3 py-1.5 text-xs font-semibold text-red-300 hover:border-red-500 hover:bg-red-950/30 disabled:opacity-40"
                                      >
                                        Excluir usuario
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {!usersLoading && managedUsers.length === 0 && (
                          <p className="py-8 text-center text-sm text-gray-500">Nenhum usuario encontrado.</p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </section>

            {/* SOBRE */}
            <section className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-violet-600 rounded-xl flex items-center justify-center">
                  <span className="text-white font-bold">SB</span>
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Second Brain</h2>
                  <p className="text-xs text-gray-500">v1.0.0 · Base de Conhecimento Pessoal com IA</p>
                </div>
              </div>
              <p className="text-gray-400 text-sm leading-relaxed">
                Uma mente artificial pessoal que aprende o que você ensina e lembra tudo quando você perguntar.
                Ensine com texto, voz, arquivos, URLs, vídeos do YouTube ou áudios.
                O sistema fragmenta, vetoriza e conecta semanticamente. Quando você pergunta, ele busca por significado — não por palavra-chave — e sintetiza uma resposta citando as fontes.
              </p>
              <div className="mt-4 pt-4 border-t border-gray-800 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-gray-600">Versão</span>
                  <p className="text-gray-300 mt-0.5">1.0.0</p>
                </div>
                <div>
                  <span className="text-gray-600">Fragmentos</span>
                  <p className="text-gray-300 mt-0.5">{fragmentCount ?? '—'} armazenados</p>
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
              <h3 className="text-lg font-bold text-white mb-4">📖 Manual do Usuário</h3>
              <div className="space-y-4">

                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                  <h4 className="text-violet-400 font-semibold mb-3">📚 Aprender — como ensinar o sistema</h4>
                  <div className="text-gray-400 text-sm space-y-3">
                    <div>
                      <p className="text-gray-200 font-medium mb-1">✍️ Texto livre</p>
                      <p>Cole qualquer conteúdo no campo de texto — artigo, anotação, trecho de livro, ideia, resumo de reunião. Preencha a fonte (nome do livro, site, etc.) e clique em <span className="text-violet-300">Ensinar</span>.</p>
                    </div>
                    <div>
                      <p className="text-gray-200 font-medium mb-1">🎤 Voz</p>
                      <p>Clique no microfone e fale naturalmente em português. O texto é transcrito automaticamente. Ideal para capturar ideias rápidas sem digitar.</p>
                    </div>
                    <div>
                      <p className="text-gray-200 font-medium mb-1">📄 Arquivo (Texto / PDF)</p>
                      <p>Clique no card <span className="text-violet-300">Texto / PDF</span> ou arraste o arquivo. Formatos aceitos: <code className="text-xs bg-gray-800 px-1 rounded">.txt</code> <code className="text-xs bg-gray-800 px-1 rounded">.md</code> <code className="text-xs bg-gray-800 px-1 rounded">.pdf</code>. O conteúdo é quebrado em fragmentos automaticamente.</p>
                    </div>
                    <div>
                      <p className="text-gray-200 font-medium mb-1">🎙️ Áudio / Vídeo</p>
                      <p>Clique no card <span className="text-orange-300">Áudio / Vídeo</span> para enviar um arquivo de áudio ou vídeo. O sistema usa a IA Whisper para transcrever o conteúdo completo e ingeri-lo. Formatos aceitos: <code className="text-xs bg-gray-800 px-1 rounded">.mp3</code> <code className="text-xs bg-gray-800 px-1 rounded">.m4a</code> <code className="text-xs bg-gray-800 px-1 rounded">.wav</code> <code className="text-xs bg-gray-800 px-1 rounded">.mp4</code> <code className="text-xs bg-gray-800 px-1 rounded">.webm</code>. Limite: 25 MB.</p>
                    </div>
                    <div>
                      <p className="text-gray-200 font-medium mb-1">🌐 URL</p>
                      <p>Cole um link de qualquer site no campo com o ícone <span className="text-violet-300">🌐</span> e clique em <span className="text-violet-300">Ingerir URL</span>. O sistema acessa a página, extrai o texto principal (ignora menus e publicidade) e aprende o conteúdo.</p>
                    </div>
                    <div>
                      <p className="text-gray-200 font-medium mb-1">▶️ YouTube</p>
                      <p>Cole o link de um vídeo do YouTube no campo com o ícone <span className="text-red-400">▶️</span>. O sistema baixa a transcrição oficial do vídeo (em português quando disponível) e a ingere como conhecimento.</p>
                    </div>
                    <p className="text-xs text-gray-600 border-t border-gray-800 pt-2 mt-1">💡 Após cada ingestão, tópicos são gerados automaticamente por IA para categorizar o conteúdo — visíveis na aba <span className="text-violet-400">Grafo</span>.</p>
                  </div>
                </div>

                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                  <h4 className="text-violet-400 font-semibold mb-3">🔍 Perguntar — como consultar o conhecimento</h4>
                  <div className="text-gray-400 text-sm space-y-3">
                    <p>Escreva ou fale qualquer pergunta em linguagem natural. A busca é semântica — o sistema entende o significado, não depende de palavras exatas.</p>
                    <div>
                      <p className="text-gray-200 font-medium mb-1">Exemplos de perguntas eficazes</p>
                      <ul className="space-y-1 text-gray-500 text-xs ml-2">
                        <li>— "Me conta tudo que você sabe sobre marketing digital"</li>
                        <li>— "Qual a diferença entre liderança e gestão que aprendi?"</li>
                        <li>— "Tem alguma conexão entre psicologia e vendas?"</li>
                        <li>— "O que aprendi sobre produtividade esse mês?"</li>
                        <li>— "Resuma o conteúdo do livro X"</li>
                      </ul>
                    </div>
                    <p>O Second Brain sempre cita as fontes na resposta — você sabe de onde veio cada informação.</p>
                    <p className="text-xs text-gray-600 border-t border-gray-800 pt-2">⚠️ A qualidade da resposta depende do que foi ensinado. Se a base estiver vazia, vá para a aba Aprender primeiro.</p>
                  </div>
                </div>

                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                  <h4 className="text-violet-400 font-semibold mb-3">📜 Histórico — revisitar conversas</h4>
                  <div className="text-gray-400 text-sm space-y-2">
                    <p>Todas as perguntas e respostas são salvas automaticamente. Clique em qualquer pergunta para expandir a resposta completa.</p>
                    <p><span className="text-gray-200 font-medium">Filtros disponíveis:</span> busca por palavra-chave no campo de texto + filtro por período (Hoje / 7 dias / 30 dias / Tudo).</p>
                    <p><span className="text-gray-200 font-medium">Excluir:</span> use o ícone 🗑️ ao lado de cada conversa para apagar individualmente, ou <span className="text-red-400">Limpar tudo</span> para apagar todas (requer confirmação).</p>
                  </div>
                </div>

                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                  <h4 className="text-violet-400 font-semibold mb-3">🧩 Memória — base de conhecimento</h4>
                  <div className="text-gray-400 text-sm space-y-2">
                    <p>Visualize todos os fragmentos armazenados — cada pedaço de texto que o sistema aprendeu, com fonte, tipo e data.</p>
                    <p><span className="text-gray-200 font-medium">Exportar:</span> botões <span className="text-violet-300">⬇️ JSON</span> e <span className="text-violet-300">⬇️ MD</span> no topo da aba para baixar toda a base em formato JSON ou Markdown.</p>
                    <p><span className="text-gray-200 font-medium">Limpar tudo:</span> apaga toda a base de conhecimento. Exige confirmação dupla. Irreversível — exporte antes se necessário.</p>
                  </div>
                </div>

                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                  <h4 className="text-violet-400 font-semibold mb-3">🕸️ Grafo — mapa visual de tópicos</h4>
                  <div className="text-gray-400 text-sm space-y-2">
                    <p>Visualize as conexões entre os tópicos da sua base de conhecimento como uma rede interativa.</p>
                    <ul className="space-y-1 text-gray-500 text-xs ml-2">
                      <li>— Cada <span className="text-gray-300">esfera</span> é um tópico gerado automaticamente pela IA</li>
                      <li>— O <span className="text-gray-300">tamanho</span> da esfera indica quantos fragmentos têm aquele tópico</li>
                      <li>— As <span className="text-gray-300">linhas</span> ligam tópicos que aparecem juntos nos mesmos fragmentos</li>
                      <li>— As <span className="text-gray-300">partículas</span> animadas indicam conexões mais fortes</li>
                    </ul>
                    <p>Use o scroll para zoom e arraste os nós para reorganizar. Passe o mouse sobre um nó para ver a contagem de fragmentos.</p>
                  </div>
                </div>

                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                  <h4 className="text-violet-400 font-semibold mb-3">⚙️ Configurações — perfil e usuários</h4>
                  <div className="text-gray-400 text-sm space-y-2">
                    <p>Na aba Configurações, você pode atualizar seu nome, trocar sua senha e encerrar a sessão com segurança.</p>
                    <p>Se sua conta for <span className="text-gray-200 font-medium">admin</span>, o gerenciamento de usuários aparece como menu suspenso para manter a tela mais compacta.</p>
                    <p>Nesse menu, é possível permitir usuários pendentes, desativar ou reativar contas, alterar o perfil entre usuário e admin, ajustar o plano, redefinir senha e excluir contas com segurança.</p>
                    <p>Contas sem permissão administrativa veem apenas a mensagem de bloqueio e não acessam os controles internos.</p>
                  </div>
                </div>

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
