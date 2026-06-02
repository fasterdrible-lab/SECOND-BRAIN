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
type AiProviderOption = { id: AiProviderId; label: string; model: string; configured: boolean }

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognitionInstance
    webkitSpeechRecognition: new () => SpeechRecognitionInstance
  }
}
interface SpeechRecognitionInstance extends EventTarget {
  lang: string; continuous: boolean; interimResults: boolean
  start(): void; stop(): void
  onstart: (() => void) | null; onend: (() => void) | null
  onresult: ((e: SpeechRecognitionEvent) => void) | null; onerror: (() => void) | null
}
interface SpeechRecognitionEvent {
  results: { [index: number]: { [index: number]: { transcript: string } } }
}

export default function Home() {
  const [tab, setTab] = useState<Tab>('aprender')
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
  const [fragmentCount, setFragmentCount] = useState<number | null>(null)

  const refreshCount = useCallback(async () => {
    try {
      const res = await fetch('/api/fragments')
      const data = await res.json() as { total: number }
      setFragmentCount(data.total)
    } catch { /* nao bloqueia */ }
  }, [])

  useEffect(() => { refreshCount() }, [refreshCount])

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
    setProfileSaving(true); setProfileMsg(null)
    try {
      const res = await fetch('/api/auth/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: profileName.trim() }) })
      const data = await res.json() as { error?: string }
      if (res.ok) { setCurrentUser((u) => u ? { ...u, name: profileName.trim() } : u); setProfileMsg({ type: 'success', text: 'Nome atualizado com sucesso!' }) }
      else { setProfileMsg({ type: 'error', text: data.error ?? 'Erro ao salvar' }) }
    } catch { setProfileMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setProfileSaving(false) }
  }

  const handleChangePassword = async () => {
    if (newPw.length < 8) { setPwMsg({ type: 'error', text: 'Nova senha deve ter ao menos 8 caracteres' }); return }
    if (newPw !== confirmPw) { setPwMsg({ type: 'error', text: 'As senhas não coincidem' }); return }
    setPwSaving(true); setPwMsg(null)
    try {
      const res = await fetch('/api/auth/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }) })
      const data = await res.json() as { error?: string }
      if (res.ok) { setPwMsg({ type: 'success', text: 'Senha alterada com sucesso!' }); setCurrentPw(''); setNewPw(''); setConfirmPw(''); setShowPasswordForm(false) }
      else { setPwMsg({ type: 'error', text: data.error ?? 'Erro ao alterar senha' }) }
    } catch { setPwMsg({ type: 'error', text: 'Erro de rede' }) }
    finally { setPwSaving(false) }
  }

  const loadManagedUsers = useCallback(async () => {
    if (currentUser?.role !== 'admin') return
    setUsersLoading(true); setUsersMsg(null)
    try {
      const res = await fetch('/api/admin/users')
      const data = await res.json() as { users?: ManagedUser[]; error?: string }
      if (res.ok) { setManagedUsers(data.users ?? []) }
      else { setUsersMsg({ type: 'error', text: data.error ?? 'Erro ao carregar usuarios' }) }
    } catch { setUsersMsg({ type: 'error', text: 'Erro de rede ao carregar usuarios' }) }
    finally { setUsersLoading(false) }
  }, [currentUser?.role])

  useEffect(() => {
    if (tab === 'config' && currentUser?.role === 'admin' && usersSectionOpen) loadManagedUsers()
  }, [tab, currentUser?.role, usersSectionOpen, loadManagedUsers])

  const updateManagedUser = async (userId: string, body: Record<string, string>, successText: string) => {
    setUserActionId(userId); setUsersMsg(null)
    try {
      const res = await fetch(`/api/admin/users/${userId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json() as { error?: string }
      if (res.ok) { setUsersMsg({ type: 'success', text: successText }); await loadManagedUsers() }
      else { setUsersMsg({ type: 'error', text: data.error ?? 'Nao foi possivel atualizar usuario' }) }
    } catch { setUsersMsg({ type: 'error', text: 'Erro de rede ao atualizar usuario' }) }
    finally { setUserActionId(null) }
  }

  const resetManagedUserPassword = async (user: ManagedUser) => {
    const password = window.prompt(`Nova senha para ${user.name} (minimo 8 caracteres):`)
    if (password === null) return
    if (password.length < 8) { setUsersMsg({ type: 'error', text: 'A nova senha deve ter pelo menos 8 caracteres' }); return }
    await updateManagedUser(user.id, { password }, 'Senha redefinida com sucesso.')
  }

  const deleteManagedUser = async (user: ManagedUser) => {
    const confirmed = window.confirm(`Excluir permanentemente o usuario ${user.name}? Essa acao apaga historico e fragmentos vinculados.`)
    if (!confirmed) return
    setUserActionId(user.id); setUsersMsg(null)
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { method: 'DELETE', headers: { 'x-user-id': currentUser?.id ?? '' } })
      const data = await res.json() as { error?: string }
      if (res.ok) { setUsersMsg({ type: 'success', text: 'Usuario excluido com sucesso.' }); await loadManagedUsers() }
      else { setUsersMsg({ type: 'error', text: data.error ?? 'Nao foi possivel excluir usuario' }) }
    } catch { setUsersMsg({ type: 'error', text: 'Erro de rede ao excluir usuario' }) }
    finally { setUserActionId(null) }
  }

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
      const data = await res.json() as { providers?: AiProviderOption[]; selectedProvider?: AiProviderId }
      setProviderOptions(data.providers ?? [])
      if (data.selectedProvider) setSelectedProvider(data.selectedProvider)
    } catch { /* nao bloqueia */ }
  }, [])

  useEffect(() => { loadAiProviders() }, [loadAiProviders])

  const configuredProviders = useMemo(() => providerOptions.filter((p) => p.configured), [providerOptions])
  const activeProvider = providerOptions.find((p) => p.id === selectedProvider)
  const activeProviderLabel = activeProvider?.label ?? (selectedProvider === 'openai' ? 'OpenAI' : 'DeepSeek')

  const getNextProviderId = useCallback((currentProvider: AiProviderId) => {
    if (configuredProviders.length < 2) return null
    const idx = configuredProviders.findIndex((p) => p.id === currentProvider)
    return configuredProviders[(idx + 1) % configuredProviders.length].id
  }, [configuredProviders])

  const { messages, input, handleInputChange, handleSubmit, isLoading, setInput, setMessages, append, reload } = useChat({
    api: '/api/query',
    body: { provider: selectedProvider },
    streamProtocol: 'text',
    keepLastMessageOnError: true,
    onError: (err) => {
      let message = `${activeProviderLabel} falhou ao consultar o Second Brain.`
      try { const parsed = JSON.parse(err.message) as { error?: string }; message = parsed.error ?? message } catch { /* safe */ }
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
    const next = getNextProviderId(selectedProvider)
    if (!next) { setQueryError('Nao ha outra API configurada para alternar.'); return }
    setSelectedProvider(next); setQueryError(null)
  }

  const handleSwitchProviderAndRetry = async () => {
    const next = getNextProviderId(selectedProvider)
    if (!next) { setQueryError('Nao ha outra API configurada para tentar novamente.'); return }
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')
    const question = lastUser?.content || lastQueryText
    if (!question.trim()) { setQueryError('Nao encontrei a ultima pergunta para tentar novamente.'); return }
    setSelectedProvider(next); setQueryError(null)
    if (messages.at(-1)?.role === 'user') { await reload({ body: { provider: next } }); return }
    await append({ role: 'user', content: question }, { body: { provider: next } })
  }

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, isLoading])

  const startVoice = useCallback((onResult: (text: string) => void, setListening: (v: boolean) => void) => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('Reconhecimento de voz nao suportado. Use o Google Chrome.'); return
    }
    const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition
    const rec = new SR()
    rec.lang = 'pt-BR'; rec.continuous = false; rec.interimResults = false
    rec.onstart = () => setListening(true)
    rec.onend = () => setListening(false)
    rec.onerror = () => setListening(false)
    rec.onresult = (e) => onResult(e.results[0][0].transcript)
    rec.start()
  }, [])

  const handleIngest = async () => {
    if (!teachText.trim() || isIngesting) return
    setIsIngesting(true); setIngestStatus(null)
    try {
      const res = await fetch('/api/ingest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: teachText, source: teachSource.trim() || 'anotacao manual', sourceType: 'text' }) })
      let data: { saved?: number; topics?: string[]; error?: string } = {}
      try { data = await res.json() } catch { /* non-JSON */ }
      if (res.ok) {
        const tagLine = data.topics?.length ? ` Tópicos: ${data.topics.join(', ')}.` : ''
        setIngestStatus({ type: 'success', message: `Aprendi! Criei ${data.saved} fragmento${data.saved !== 1 ? 's' : ''} de conhecimento.${tagLine}` })
        setTeachText(''); setTeachSource(''); refreshCount()
      } else { setIngestStatus({ type: 'error', message: data.error ?? `Erro do servidor (${res.status})` }) }
    } catch (err) { setIngestStatus({ type: 'error', message: `Erro de rede: ${err instanceof Error ? err.message : String(err)}` }) }
    finally { setIsIngesting(false) }
  }

  const handleFileUpload = async (file: File) => {
    setIsUploading(true); setIngestStatus(null)
    const formData = new FormData(); formData.append('file', file)
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData })
      let data: { saved?: number; fileName?: string; topics?: string[]; error?: string } = {}
      try { data = await res.json() } catch { /* non-JSON */ }
      if (res.ok) {
        const tagLine = data.topics?.length ? ` Tópicos: ${data.topics.join(', ')}.` : ''
        setIngestStatus({ type: 'success', message: `"${data.fileName}" processado! ${data.saved} fragmentos criados.${tagLine}` }); refreshCount()
      } else { setIngestStatus({ type: 'error', message: data.error ?? `Erro do servidor (${res.status})` }) }
    } catch { setIngestStatus({ type: 'error', message: 'Erro ao enviar arquivo.' }) }
    finally { setIsUploading(false); if (fileInputRef.current) fileInputRef.current.value = '' }
  }

  const handleAudioUpload = async (file: File) => {
    setIsUploadingAudio(true); setIngestStatus(null)
    const formData = new FormData(); formData.append('file', file)
    try {
      const res = await fetch('/api/ingest/audio', { method: 'POST', body: formData })
      let data: { saved?: number; fileName?: string; topics?: string[]; chars?: number; error?: string } = {}
      try { data = await res.json() } catch { /* non-JSON */ }
      if (res.ok) {
        const tagLine = data.topics?.length ? ` Tópicos: ${data.topics.join(', ')}.` : ''
        setIngestStatus({ type: 'success', message: `"${data.fileName}" transcrito! ${data.chars?.toLocaleString('pt-BR')} caracteres → ${data.saved} fragmentos.${tagLine}` }); refreshCount()
      } else { setIngestStatus({ type: 'error', message: data.error ?? `Erro do servidor (${res.status})` }) }
    } catch { setIngestStatus({ type: 'error', message: 'Erro ao enviar áudio.' }) }
    finally { setIsUploadingAudio(false) }
  }

  const handleIngestUrl = async () => {
    if (!urlInput.trim() || isIngestingUrl) return
    setIsIngestingUrl(true); setIngestStatus(null)
    try {
      const res = await fetch('/api/ingest/url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: urlInput.trim() }) })
      let data: { saved?: number; title?: string; topics?: string[]; error?: string } = {}
      try { data = await res.json() } catch { /* non-JSON */ }
      if (res.ok) {
        const tagLine = data.topics?.length ? ` Tópicos: ${data.topics.join(', ')}.` : ''
        setIngestStatus({ type: 'success', message: `"${data.title}" processado! ${data.saved} fragmentos criados.${tagLine}` }); setUrlInput(''); refreshCount()
      } else { setIngestStatus({ type: 'error', message: data.error ?? `Erro do servidor (${res.status})` }) }
    } catch (err) { setIngestStatus({ type: 'error', message: `Erro de rede: ${err instanceof Error ? err.message : String(err)}` }) }
    finally { setIsIngestingUrl(false) }
  }

  const handleIngestYoutube = async () => {
    if (!youtubeInput.trim() || isIngestingYoutube) return
    setIsIngestingYoutube(true); setIngestStatus(null)
    try {
      const res = await fetch('/api/ingest/youtube', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: youtubeInput.trim() }) })
      let data: { saved?: number; videoId?: string; topics?: string[]; error?: string } = {}
      try { data = await res.json() } catch { /* non-JSON */ }
      if (res.ok) {
        const tagLine = data.topics?.length ? ` Tópicos: ${data.topics.join(', ')}.` : ''
        setIngestStatus({ type: 'success', message: `Transcrição do vídeo processada! ${data.saved} fragmentos criados.${tagLine}` }); setYoutubeInput(''); refreshCount()
      } else { setIngestStatus({ type: 'error', message: data.error ?? `Erro do servidor (${res.status})` }) }
    } catch (err) { setIngestStatus({ type: 'error', message: `Erro de rede: ${err instanceof Error ? err.message : String(err)}` }) }
    finally { setIsIngestingYoutube(false) }
  }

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
      if (historySearch.trim()) { const q = historySearch.toLowerCase(); if (!c.question.toLowerCase().includes(q) && !c.answer.toLowerCase().includes(q)) return false }
      if (historyDateFilter !== 'all') {
        const d = new Date(c.createdAt)
        if (historyDateFilter === 'today' && d.toDateString() !== now.toDateString()) return false
        if (historyDateFilter === 'week') { const wa = new Date(now); wa.setDate(now.getDate() - 7); if (d < wa) return false }
        if (historyDateFilter === 'month') { const ma = new Date(now); ma.setMonth(now.getMonth() - 1); if (d < ma) return false }
      }
      return true
    })
  }, [conversations, historySearch, historyDateFilter])

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true)
    try { const res = await fetch('/api/history'); const data = await res.json() as { conversations: Conversation[] }; setConversations(data.conversations ?? []) }
    finally { setLoadingHistory(false) }
  }, [])

  useEffect(() => { if (tab === 'historico') loadHistory() }, [tab, loadHistory])

  const handleClearHistory = async () => {
    if (!confirmClearHistory) { setConfirmClearHistory(true); return }
    await fetch('/api/history', { method: 'DELETE' }); setConversations([]); setConfirmClearHistory(false)
  }

  const handleDeleteConversation = async (id: string) => {
    setDeletingConvId(id)
    try { await fetch(`/api/history/${id}`, { method: 'DELETE' }); setConversations((prev) => prev.filter((c) => c.id !== id)) }
    finally { setDeletingConvId(null) }
  }

  const handleLogout = async () => { await fetch('/api/auth/logout', { method: 'POST' }); window.location.href = '/login' }

  const [fragments, setFragments] = useState<{ id: string; text: string; source: string; sourceType: string; createdAt: string }[]>([])
  const [loadingFragments, setLoadingFragments] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const loadFragments = useCallback(async () => {
    setLoadingFragments(true)
    try { const res = await fetch('/api/fragments'); const data = await res.json() as { fragments: typeof fragments }; setFragments(data.fragments) }
    finally { setLoadingFragments(false) }
  }, [])

  useEffect(() => { if (tab === 'fragmentos') loadFragments() }, [tab, loadFragments])

  const handleClear = async () => {
    if (!confirmClear) { setConfirmClear(true); return }
    await fetch('/api/fragments', { method: 'DELETE' }); setFragments([]); setFragmentCount(0); setConfirmClear(false)
  }

  const handleDeleteFragment = async (id: string) => {
    setDeletingId(id)
    try { await fetch(`/api/fragments/${id}`, { method: 'DELETE' }); setFragments((prev) => prev.filter((f) => f.id !== id)); setFragmentCount((prev) => (prev !== null ? prev - 1 : null)) }
    finally { setDeletingId(null) }
  }

  // ─── RENDER ───────────────────────────────────────────────────────────────

  const tabs: { id: Tab; label: string }[] = [
    { id: 'aprender',   label: 'Aprender' },
    { id: 'perguntar',  label: 'Perguntar' },
    { id: 'historico',  label: 'Histórico' },
    { id: 'fragmentos', label: 'Memória' },
    { id: 'grafo',      label: 'Grafo' },
    { id: 'config',     label: 'Config' },
  ]

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'linear-gradient(160deg, #080612 0%, #0D0A24 50%, #080612 100%)', backgroundAttachment: 'fixed' }}>

      {/* ── HEADER ─────────────────────────────────────────────────────── */}
      <header
        className="shrink-0 px-6 py-3.5"
        style={{ background: 'rgba(8,6,18,0.88)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}
      >
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <svg width="34" height="34" viewBox="0 0 34 34" fill="none" className="flex-shrink-0">
            <polygon points="17,2 30,9 30,25 17,32 4,25 4,9" stroke="#D9A441" strokeWidth="1.2" fill="rgba(217,164,65,0.10)" />
            <polygon points="17,7 25,12 25,22 17,27 9,22 9,12" stroke="rgba(217,164,65,0.28)" strokeWidth="0.8" fill="rgba(217,164,65,0.04)" />
            <text x="17" y="21" textAnchor="middle" fill="#D9A441" fontSize="8" fontWeight="700" fontFamily="inherit" letterSpacing="0.3">SB</text>
          </svg>
          <div>
            <h1 className="text-sm font-bold leading-tight" style={{ color: '#F8F8FC' }}>Second Brain</h1>
            <p className="text-xs leading-none mt-0.5" style={{ color: 'rgba(248,248,252,0.38)' }}>sua mente artificial pessoal</p>
          </div>
          {fragmentCount !== null && (
            <span className="badge-gold ml-auto">{fragmentCount} fragmento{fragmentCount !== 1 ? 's' : ''}</span>
          )}
          <button
            onClick={handleLogout}
            className="text-xs px-3 py-1.5 rounded-lg transition-all hover:bg-[rgba(255,255,255,0.06)]"
            style={{ color: 'rgba(248,248,252,0.38)', border: '1px solid rgba(255,255,255,0.08)' }}
          >
            Sair
          </button>
        </div>
      </header>

      {/* ── TABS ───────────────────────────────────────────────────────── */}
      <div className="max-w-4xl mx-auto w-full px-6 pt-5 shrink-0">
        <div
          className="flex gap-0.5 p-1 rounded-xl w-fit overflow-x-auto"
          style={{ background: 'rgba(13,10,36,0.82)', border: '1px solid rgba(255,255,255,0.07)', backdropFilter: 'blur(12px)' }}
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className="px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap"
              style={tab === t.id
                ? { background: 'linear-gradient(135deg, #D9A441 0%, #F2C879 100%)', color: '#080612', fontWeight: 600 }
                : { color: 'rgba(248,248,252,0.50)' }
              }
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── MAIN ───────────────────────────────────────────────────────── */}
      <main className="max-w-4xl mx-auto w-full px-6 py-6 flex-1 flex flex-col">

        {/* ══ APRENDER ═══════════════════════════════════════════════════ */}
        {tab === 'aprender' && (
          <div className="space-y-4 fade-up">
            <div>
              <h2 className="text-xl font-semibold tracking-tight" style={{ color: '#F8F8FC' }}>Ensine algo novo</h2>
              <p className="text-sm mt-1" style={{ color: 'rgba(248,248,252,0.50)' }}>Cole texto, fale por voz, cole um link, vídeo do YouTube ou faça upload de um arquivo.</p>
            </div>

            <div className="relative">
              <textarea
                value={teachText}
                onChange={(e) => setTeachText(e.target.value)}
                placeholder="O que você quer ensinar? Cole um texto, transcrição, ideia, conceito..."
                rows={7}
                className="sb-input"
                style={{ paddingRight: '52px' }}
              />
              <button
                type="button"
                onClick={() => startVoice((t) => setTeachText((prev) => (prev ? prev + '\n' + t : t)), setIsListeningTeach)}
                className="absolute bottom-3 right-3 w-9 h-9 rounded-xl flex items-center justify-center transition-all text-base"
                style={isListeningTeach
                  ? { background: 'rgba(248,113,113,0.20)', border: '1px solid rgba(248,113,113,0.40)', color: '#F87171' }
                  : { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)', color: 'rgba(248,248,252,0.50)' }
                }
                title={isListeningTeach ? 'Gravando...' : 'Falar'}
              >
                🎤
              </button>
            </div>

            <input
              type="text"
              value={teachSource}
              onChange={(e) => setTeachSource(e.target.value)}
              placeholder="Fonte (opcional): nome do livro, artigo, reunião..."
              className="sb-input"
            />

            <div className="flex gap-3">
              <button onClick={handleIngest} disabled={isIngesting || !teachText.trim()} className="btn-gold flex-1">
                {isIngesting ? 'Aprendendo…' : '🧠 Ensinar ao Second Brain'}
              </button>
              <button
                type="button"
                onClick={() => { setTeachText(''); setTeachSource(''); setIngestStatus(null) }}
                className="btn-outline px-4"
              >
                Limpar
              </button>
            </div>

            <div className="sb-divider">ou cole um link</div>

            <div className="flex gap-2">
              <input type="url" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleIngestUrl() }} placeholder="https://exemplo.com/artigo" className="sb-input" disabled={isIngestingUrl} />
              <button onClick={handleIngestUrl} disabled={isIngestingUrl || !urlInput.trim()} className="btn-gold px-5 shrink-0">
                {isIngestingUrl ? '…' : '🌐'}
              </button>
            </div>

            <div className="sb-divider">ou cole um link do YouTube</div>

            <div className="flex gap-2">
              <input type="url" value={youtubeInput} onChange={(e) => setYoutubeInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleIngestYoutube() }} placeholder="https://youtube.com/watch?v=..." className="sb-input" disabled={isIngestingYoutube} />
              <button onClick={handleIngestYoutube} disabled={isIngestingYoutube || !youtubeInput.trim()} className="btn-outline px-5 shrink-0"
                style={!isIngestingYoutube && youtubeInput.trim() ? { borderColor: 'rgba(248,113,113,0.40)', color: '#F87171' } : {}}>
                {isIngestingYoutube ? '…' : '▶️'}
              </button>
            </div>

            <div className="sb-divider">ou envie um arquivo</div>

            <div className="grid grid-cols-2 gap-3">
              <div
                className={`sb-dropzone${isUploading ? ' active' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFileUpload(f) }}
              >
                <div className="text-2xl mb-2">{isUploading ? '⌛' : '📄'}</div>
                <p className="text-sm font-medium" style={{ color: 'rgba(248,248,252,0.70)' }}>{isUploading ? 'Processando...' : 'Texto / PDF'}</p>
                <p className="text-xs mt-1" style={{ color: 'rgba(248,248,252,0.35)' }}>.txt · .md · .pdf</p>
                <input ref={fileInputRef} type="file" accept=".txt,.md,.pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f) }} />
              </div>
              <div
                className={`sb-dropzone${isUploadingAudio ? ' active' : ''}`}
                onClick={() => audioInputRef.current?.click()}
                style={isUploadingAudio ? { borderColor: 'rgba(217,164,65,0.55)', background: 'rgba(217,164,65,0.06)' } : {}}
              >
                <div className="text-2xl mb-2">{isUploadingAudio ? '⌛' : '🎙️'}</div>
                <p className="text-sm font-medium" style={{ color: 'rgba(248,248,252,0.70)' }}>{isUploadingAudio ? 'Transcrevendo...' : 'Áudio / Vídeo'}</p>
                <p className="text-xs mt-1" style={{ color: 'rgba(248,248,252,0.35)' }}>.mp3 · .m4a · .wav · .mp4</p>
                <input ref={audioInputRef} type="file" accept=".mp3,.mp4,.m4a,.wav,.webm,.ogg,.flac" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleAudioUpload(f); if (audioInputRef.current) audioInputRef.current.value = '' }} />
              </div>
            </div>

            {ingestStatus && (
              <p className={ingestStatus.type === 'success' ? 'sb-success' : 'sb-error'}>
                {ingestStatus.message}
              </p>
            )}
          </div>
        )}

        {/* ══ PERGUNTAR ══════════════════════════════════════════════════ */}
        {tab === 'perguntar' && (
          <div className="flex flex-col flex-1 gap-5 fade-up">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight" style={{ color: '#F8F8FC' }}>Pergunte ao seu Second Brain</h2>
                <p className="text-sm mt-1" style={{ color: 'rgba(248,248,252,0.50)' }}>Busca semântica — entende significado, não palavras exatas.</p>
              </div>
              <div className="flex flex-wrap justify-end gap-2 shrink-0">
                <span className="badge-gold self-center">{activeProviderLabel}</span>
                <button type="button" onClick={handleSwitchProvider} disabled={isLoading || configuredProviders.length < 2} className="btn-outline text-xs px-3 py-1.5">
                  Trocar API
                </button>
                {messages.length > 0 && (
                  <button type="button" onClick={() => setMessages([])} className="btn-outline text-xs px-3 py-1.5"
                    style={{ borderColor: 'rgba(248,113,113,0.30)', color: 'rgba(248,113,113,0.75)' }}>
                    Limpar
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto min-h-0 pb-2">
              {messages.length === 0 && !queryError && (
                <div className="text-center py-16 fade-up">
                  <div className="text-5xl mb-4 opacity-60">🧠</div>
                  <p className="text-sm" style={{ color: 'rgba(248,248,252,0.40)' }}>Nenhuma pergunta ainda.</p>
                  <p className="text-xs mt-2" style={{ color: 'rgba(248,248,252,0.28)' }}>Ex: "Me conta tudo sobre marketing" · "O que aprendi sobre liderança?"</p>
                </div>
              )}

              {queryError && (
                <div className="sb-warning">
                  <div className="sb-prose"><ReactMarkdown remarkPlugins={[remarkGfm]}>{queryError}</ReactMarkdown></div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={handleSwitchProviderAndRetry} disabled={isLoading || configuredProviders.length < 2} className="btn-gold text-xs px-4 py-2">
                      Trocar API e tentar novamente
                    </button>
                    <button type="button" onClick={handleSwitchProvider} disabled={isLoading || configuredProviders.length < 2} className="btn-gold-outline text-xs px-4 py-2">
                      Apenas trocar API
                    </button>
                  </div>
                </div>
              )}

              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {m.role === 'user' ? (
                    <div
                      className="max-w-[82%] px-4 py-3 rounded-2xl text-sm"
                      style={{ background: 'rgba(217,164,65,0.13)', border: '1px solid rgba(217,164,65,0.22)', color: '#F8F8FC' }}
                    >
                      {m.content}
                    </div>
                  ) : (
                    <div className="max-w-[88%] px-4 py-3 rounded-2xl sb-card" style={{ borderLeft: '2px solid rgba(183,141,255,0.35)' }}>
                      <div className="sb-prose"><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown></div>
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="flex justify-start">
                  <div className="px-5 py-4 rounded-2xl sb-card flex gap-2 items-center">
                    {[0, 160, 320].map((d) => (
                      <div key={d} className="w-2 h-2 rounded-full dot-pulse" style={{ background: '#D9A441', animationDelay: `${d}ms` }} />
                    ))}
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
                  className="sb-input"
                  style={{ paddingRight: '44px' }}
                />
                <button
                  type="button"
                  onClick={() => startVoice((t) => setInput(t), setIsListeningQuery)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-base transition-all"
                  style={{ color: isListeningQuery ? '#F87171' : 'rgba(248,248,252,0.35)' }}
                >
                  🎤
                </button>
              </div>
              <button type="submit" disabled={isLoading || !input.trim()} className="btn-gold px-5">
                Perguntar
              </button>
            </form>
          </div>
        )}

        {/* ══ HISTÓRICO ══════════════════════════════════════════════════ */}
        {tab === 'historico' && (
          <div className="space-y-5 fade-up">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight" style={{ color: '#F8F8FC' }}>Histórico de Perguntas</h2>
                <p className="text-sm mt-1" style={{ color: 'rgba(248,248,252,0.50)' }}>
                  {filteredConversations.length !== conversations.length
                    ? `${filteredConversations.length} de ${conversations.length} conversa${conversations.length !== 1 ? 's' : ''}.`
                    : conversations.length > 0 ? `${conversations.length} conversa${conversations.length !== 1 ? 's' : ''} salva${conversations.length !== 1 ? 's' : ''}.` : 'Nenhuma conversa ainda.'}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={loadHistory} className="btn-outline text-xs px-3 py-1.5">↺</button>
                {conversations.length > 0 && (
                  <button onClick={handleClearHistory} className={`text-xs px-4 py-1.5 rounded-lg border transition-all ${confirmClearHistory ? 'bg-[rgba(248,113,113,0.15)] border-[rgba(248,113,113,0.40)] text-[#F87171]' : 'btn-outline'}`}>
                    {confirmClearHistory ? 'Confirmar' : 'Limpar tudo'}
                  </button>
                )}
              </div>
            </div>

            {conversations.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input type="text" value={historySearch} onChange={(e) => setHistorySearch(e.target.value)} placeholder="Buscar por palavra-chave..." className="sb-input flex-1 py-2.5" />
                <div className="flex gap-1 p-1 rounded-xl" style={{ background: 'rgba(13,10,36,0.70)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  {(['all', 'today', 'week', 'month'] as const).map((f) => (
                    <button key={f} onClick={() => setHistoryDateFilter(f)} className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                      style={historyDateFilter === f ? { background: 'linear-gradient(135deg, #D9A441, #F2C879)', color: '#080612', fontWeight: 600 } : { color: 'rgba(248,248,252,0.45)' }}>
                      {f === 'all' ? 'Tudo' : f === 'today' ? 'Hoje' : f === 'week' ? '7 dias' : '30 dias'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loadingHistory && <p className="text-sm" style={{ color: 'rgba(248,248,252,0.45)' }}>Carregando histórico…</p>}

            {!loadingHistory && conversations.length === 0 && (
              <div className="text-center py-16" style={{ color: 'rgba(248,248,252,0.35)' }}>
                <div className="text-5xl mb-4 opacity-50">📜</div>
                <p className="text-sm">Nenhuma pergunta ainda. Vá para Perguntar!</p>
              </div>
            )}

            {!loadingHistory && conversations.length > 0 && filteredConversations.length === 0 && (
              <div className="text-center py-10" style={{ color: 'rgba(248,248,252,0.40)' }}>
                <p className="text-sm">Nenhuma conversa encontrada com esses filtros.</p>
                <button onClick={() => { setHistorySearch(''); setHistoryDateFilter('all') }} className="mt-2 text-xs hover:underline" style={{ color: '#D9A441' }}>Limpar filtros</button>
              </div>
            )}

            <div className="space-y-3">
              {filteredConversations.map((c) => (
                <div key={c.id} className="sb-card sb-card-hover p-4">
                  <div className="flex items-start justify-between gap-3">
                    <button onClick={() => setExpandedConvId(expandedConvId === c.id ? null : c.id)} className="flex-1 text-left">
                      <p className="text-sm font-medium leading-snug" style={{ color: '#D9A441' }}>{c.question}</p>
                      <p className="text-xs mt-1" style={{ color: 'rgba(248,248,252,0.35)' }}>{new Date(c.createdAt).toLocaleString('pt-BR')}</p>
                    </button>
                    <button onClick={() => handleDeleteConversation(c.id)} disabled={deletingConvId === c.id} className="btn-danger-outline shrink-0">
                      {deletingConvId === c.id ? '…' : '🗑'}
                    </button>
                  </div>
                  {expandedConvId === c.id ? (
                    <div className="mt-3 pt-3 sb-prose" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{c.answer}</ReactMarkdown>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs line-clamp-2" style={{ color: 'rgba(248,248,252,0.38)' }}>{c.answer}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ FRAGMENTOS ═════════════════════════════════════════════════ */}
        {tab === 'fragmentos' && (
          <div className="space-y-5 fade-up">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight" style={{ color: '#F8F8FC' }}>Memória do Second Brain</h2>
                <p className="text-sm mt-1" style={{ color: 'rgba(248,248,252,0.50)' }}>
                  {fragmentCount !== null ? `${fragmentCount} fragmentos armazenados.` : 'Carregando...'}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <a href="/api/vault/export?format=json" download className="btn-outline text-xs px-3 py-1.5" style={{ textDecoration: 'none' }}>⬇ JSON</a>
                <a href="/api/vault/export?format=markdown" download className="btn-outline text-xs px-3 py-1.5" style={{ textDecoration: 'none' }}>⬇ MD</a>
                <button onClick={handleClear} className={`text-xs px-4 py-1.5 rounded-lg border transition-all ${confirmClear ? 'bg-[rgba(248,113,113,0.15)] border-[rgba(248,113,113,0.40)] text-[#F87171]' : 'btn-outline'}`}>
                  {confirmClear ? 'Confirmar limpeza' : 'Limpar tudo'}
                </button>
              </div>
            </div>

            {loadingFragments && <p className="text-sm" style={{ color: 'rgba(248,248,252,0.45)' }}>Carregando fragmentos…</p>}

            {!loadingFragments && fragments.length === 0 && (
              <div className="text-center py-16" style={{ color: 'rgba(248,248,252,0.35)' }}>
                <div className="text-5xl mb-4 opacity-50">🧩</div>
                <p className="text-sm">Nenhum fragmento ainda. Vá para Aprender!</p>
              </div>
            )}

            <div className="space-y-2.5">
              {fragments.slice(0, 50).map((f) => (
                <div key={f.id} className="sb-card sb-card-hover px-4 py-3.5">
                  <p className="text-sm leading-relaxed line-clamp-3" style={{ color: 'rgba(248,248,252,0.80)' }}>{f.text}</p>
                  <div className="flex items-center justify-between gap-3 mt-2.5">
                    <div className="flex gap-3 text-xs items-center" style={{ color: 'rgba(248,248,252,0.38)' }}>
                      <span style={{ color: '#D9A441' }}>📌 {f.source}</span>
                      <span>{new Date(f.createdAt).toLocaleDateString('pt-BR')}</span>
                      <span className="capitalize">{f.sourceType}</span>
                    </div>
                    <button onClick={() => handleDeleteFragment(f.id)} disabled={deletingId === f.id} className="btn-danger-outline shrink-0">
                      {deletingId === f.id ? '…' : '🗑'}
                    </button>
                  </div>
                </div>
              ))}
              {fragments.length > 50 && (
                <p className="text-xs text-center py-2" style={{ color: 'rgba(248,248,252,0.35)' }}>Mostrando 50 de {fragments.length} fragmentos.</p>
              )}
            </div>
          </div>
        )}

        {/* ══ GRAFO ══════════════════════════════════════════════════════ */}
        {tab === 'grafo' && (
          <div className="space-y-4 fade-up">
            <div>
              <h2 className="text-xl font-semibold tracking-tight" style={{ color: '#F8F8FC' }}>Grafo de Tópicos</h2>
              <p className="text-xs mt-1" style={{ color: 'rgba(248,248,252,0.45)' }}>Cada nó é um tópico. As arestas ligam tópicos que aparecem juntos nos mesmos fragmentos.</p>
            </div>
            <div className="sb-card overflow-hidden" style={{ minHeight: '480px' }}>
              <TopicGraph />
            </div>
            <div className="flex flex-wrap gap-5 text-xs" style={{ color: 'rgba(248,248,252,0.38)' }}>
              <span>● Tamanho do nó = número de fragmentos</span>
              <span>● Espessura da aresta = força da co-ocorrência</span>
              <span>● Partículas = conexão ativa</span>
            </div>
          </div>
        )}

        {/* ══ CONFIG ═════════════════════════════════════════════════════ */}
        {tab === 'config' && (
          <div className="space-y-6 pb-10 fade-up">

            {/* Perfil */}
            {currentUser && (
              <section className="sb-card p-6 space-y-5">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 text-lg font-bold"
                    style={{ background: 'linear-gradient(135deg, #D9A441, #F2C879)', color: '#080612' }}>
                    {currentUser.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm truncate" style={{ color: '#F8F8FC' }}>{currentUser.name}</p>
                    <p className="text-xs truncate mt-0.5" style={{ color: 'rgba(248,248,252,0.50)' }}>{currentUser.email}</p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className={currentUser.plan === 'pro' ? 'badge-gold' : 'badge-muted'}>
                        {currentUser.plan === 'pro' ? 'PRO' : 'FREE'}
                      </span>
                      <span className="text-xs" style={{ color: 'rgba(248,248,252,0.40)' }}>
                        {currentUser.plan === 'free' ? `${fragmentCount ?? 0} / 500 fragmentos` : `${fragmentCount ?? 0} fragmentos (ilimitado)`}
                      </span>
                    </div>
                  </div>
                </div>

                {currentUser.plan === 'free' && fragmentCount !== null && (
                  <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.08)' }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.min((fragmentCount / 500) * 100, 100)}%`, background: 'linear-gradient(90deg, #D9A441, #F2C879)' }} />
                  </div>
                )}

                <div className="space-y-4 pt-1" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(248,248,252,0.55)' }}>Nome de exibição</label>
                    <div className="flex gap-2">
                      <input type="text" value={profileName} onChange={(e) => setProfileName(e.target.value)} className="sb-input flex-1 py-2.5" />
                      <button onClick={handleSaveName} disabled={profileSaving || profileName === currentUser.name || !profileName.trim()} className="btn-gold px-4 text-sm">
                        {profileSaving ? '…' : 'Salvar'}
                      </button>
                    </div>
                    {profileMsg && <p className={`text-xs mt-1.5 ${profileMsg.type === 'success' ? 'text-hex-success' : 'text-hex-danger'}`}>{profileMsg.text}</p>}
                  </div>

                  <button onClick={() => { setShowPasswordForm((v) => !v); setPwMsg(null) }} className="text-sm font-medium hover:underline" style={{ color: '#D9A441' }}>
                    {showPasswordForm ? '▲ Fechar' : '🔑 Alterar senha'}
                  </button>

                  {showPasswordForm && (
                    <div className="space-y-2.5">
                      {(['Senha atual', 'Nova senha (mín. 8 caracteres)', 'Confirmar nova senha'] as const).map((label, i) => (
                        <div key={i}>
                          <input type="password" placeholder={label}
                            value={i === 0 ? currentPw : i === 1 ? newPw : confirmPw}
                            onChange={(e) => i === 0 ? setCurrentPw(e.target.value) : i === 1 ? setNewPw(e.target.value) : setConfirmPw(e.target.value)}
                            className="sb-input py-2.5" />
                        </div>
                      ))}
                      {pwMsg && <p className={`text-xs ${pwMsg.type === 'success' ? 'text-hex-success' : 'text-hex-danger'}`}>{pwMsg.text}</p>}
                      <button onClick={handleChangePassword} disabled={pwSaving || !currentPw || !newPw || !confirmPw} className="btn-gold w-full">
                        {pwSaving ? 'Salvando…' : 'Alterar senha'}
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ borderTop: '1px solid rgba(255,255,255,0.07)', paddingTop: '16px' }}>
                  <button onClick={handleLogout} className="btn-outline w-full"
                    style={{ borderColor: 'rgba(248,113,113,0.25)', color: 'rgba(248,113,113,0.70)' }}>
                    🔒 Sair da conta
                  </button>
                </div>
              </section>
            )}

            {/* Gerenciamento de usuários */}
            <section className="sb-card overflow-hidden">
              <button
                type="button"
                onClick={() => setUsersSectionOpen((open) => !open)}
                className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left transition-colors"
                style={{ borderBottom: usersSectionOpen ? '1px solid rgba(255,255,255,0.07)' : 'none' }}
                aria-expanded={usersSectionOpen}
              >
                <div>
                  <h2 className="text-base font-semibold" style={{ color: '#F8F8FC' }}>Gerenciamento de usuários</h2>
                  <p className="text-xs mt-0.5" style={{ color: 'rgba(248,248,252,0.45)' }}>
                    {currentUser?.role === 'admin' ? 'Abra para gerenciar usuários, planos e permissões.' : 'Somente administradores têm acesso.'}
                  </p>
                </div>
                <span style={{ color: 'rgba(248,248,252,0.40)', fontSize: '18px' }}>{usersSectionOpen ? '▾' : '▸'}</span>
              </button>

              {usersSectionOpen && (
                <div className="p-6 space-y-5">
                  {currentUser?.role !== 'admin' ? (
                    <p className="text-sm sb-card p-4" style={{ color: 'rgba(248,248,252,0.55)' }}>
                      Sua conta não tem permissão de administração.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs" style={{ color: 'rgba(248,248,252,0.50)' }}>Permita, desative ou exclua contas sem sair desta página.</p>
                        <button onClick={loadManagedUsers} disabled={usersLoading} className="btn-outline text-xs px-3 py-1.5">
                          {usersLoading ? 'Atualizando…' : 'Atualizar'}
                        </button>
                      </div>

                      {usersMsg && <p className={`text-sm ${usersMsg.type === 'success' ? 'text-hex-success' : 'text-hex-danger'}`}>{usersMsg.text}</p>}

                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                              {['Nome', 'Email', 'Perfil', 'Plano', 'Status', 'Ações'].map((h) => (
                                <th key={h} className="text-left py-2.5 pr-4 text-xs font-medium uppercase tracking-wide" style={{ color: 'rgba(248,248,252,0.40)' }}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {managedUsers.map((user) => (
                              <tr key={user.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                                <td className="py-3 pr-4 font-medium text-sm" style={{ color: '#F8F8FC' }}>{user.name}</td>
                                <td className="py-3 pr-4 text-xs" style={{ color: 'rgba(248,248,252,0.55)' }}>{user.email}</td>
                                <td className="py-3 pr-4">
                                  <select value={user.role} onChange={(e) => updateManagedUser(user.id, { role: e.target.value }, 'Perfil atualizado.')}
                                    disabled={userActionId === user.id || user.id === currentUser?.id}
                                    className="sb-input py-1.5 text-xs" style={{ padding: '6px 10px', width: 'auto' }}>
                                    <option value="admin">Admin</option>
                                    <option value="user">Usuário</option>
                                  </select>
                                </td>
                                <td className="py-3 pr-4">
                                  <select value={user.plan} onChange={(e) => updateManagedUser(user.id, { plan: e.target.value }, 'Plano atualizado.')}
                                    disabled={userActionId === user.id}
                                    className="sb-input py-1.5 text-xs" style={{ padding: '6px 10px', width: 'auto' }}>
                                    <option value="free">Free</option>
                                    <option value="pro">Pro</option>
                                  </select>
                                </td>
                                <td className="py-3 pr-4">
                                  <span className={user.status === 'active' ? 'badge-success' : user.status === 'pending' ? 'badge-warning' : 'badge-muted'}>
                                    {user.status === 'active' ? 'Ativo' : user.status === 'pending' ? 'Aguardando' : 'Desativado'}
                                  </span>
                                </td>
                                <td className="py-3 pr-4">
                                  <div className="flex flex-wrap gap-1.5">
                                    {user.status === 'pending' && (
                                      <button onClick={() => updateManagedUser(user.id, { status: 'active' }, 'Usuário permitido.')} disabled={userActionId === user.id} className="btn-gold text-xs px-3 py-1.5">
                                        Permitir
                                      </button>
                                    )}
                                    {user.status !== 'disabled' && user.id !== currentUser?.id && (
                                      <button onClick={() => updateManagedUser(user.id, { status: 'disabled' }, 'Usuário desativado.')} disabled={userActionId === user.id} className="btn-danger-outline">
                                        Desativar
                                      </button>
                                    )}
                                    {user.status === 'disabled' && (
                                      <button onClick={() => updateManagedUser(user.id, { status: 'active' }, 'Usuário reativado.')} disabled={userActionId === user.id} className="btn-outline text-xs px-3 py-1.5">
                                        Reativar
                                      </button>
                                    )}
                                    <button onClick={() => resetManagedUserPassword(user)} disabled={userActionId === user.id} className="btn-gold-outline text-xs px-3 py-1.5">
                                      Senha
                                    </button>
                                    {user.id !== currentUser?.id && (
                                      <button onClick={() => deleteManagedUser(user)} disabled={userActionId === user.id} className="btn-danger-outline">
                                        Excluir
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {!usersLoading && managedUsers.length === 0 && (
                          <p className="py-8 text-center text-sm" style={{ color: 'rgba(248,248,252,0.40)' }}>Nenhum usuário encontrado.</p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </section>

            {/* Sobre */}
            <section className="sb-card p-6">
              <div className="flex items-center gap-3 mb-4">
                <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
                  <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" stroke="#D9A441" strokeWidth="1.2" fill="rgba(217,164,65,0.10)" />
                  <text x="20" y="25" textAnchor="middle" fill="#D9A441" fontSize="10" fontWeight="700" fontFamily="inherit">SB</text>
                </svg>
                <div>
                  <h2 className="text-base font-semibold" style={{ color: '#F8F8FC' }}>Second Brain</h2>
                  <p className="text-xs" style={{ color: 'rgba(248,248,252,0.40)' }}>v1.0.0 · Base de Conhecimento com IA</p>
                </div>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: 'rgba(248,248,252,0.65)' }}>
                Uma mente artificial pessoal que aprende o que você ensina e lembra tudo quando você perguntar.
                Ensine com texto, voz, arquivos, URLs, vídeos do YouTube ou áudios.
                O sistema fragmenta, vetoriza e conecta semanticamente — quando você pergunta, ele busca por significado.
              </p>
              <div className="mt-4 pt-4 grid grid-cols-2 gap-3 text-xs" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                <div><span style={{ color: 'rgba(248,248,252,0.40)' }}>Versão</span><p className="mt-0.5" style={{ color: 'rgba(248,248,252,0.70)' }}>1.0.0</p></div>
                <div><span style={{ color: 'rgba(248,248,252,0.40)' }}>Fragmentos</span><p className="mt-0.5" style={{ color: 'rgba(248,248,252,0.70)' }}>{fragmentCount ?? '—'} armazenados</p></div>
              </div>
              <p className="text-xs text-center mt-4 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.07)', color: 'rgba(248,248,252,0.28)' }}>
                © 2026 <span style={{ color: 'rgba(248,248,252,0.45)' }}>HEXAGON TECNOLOGIA</span>. Todos os direitos reservados.
              </p>
            </section>

          </div>
        )}

      </main>
    </div>
  )
}
