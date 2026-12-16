'use client'

// Estado que sobrevive à navegação entre as telas: usuário, memória, histórico, provedores de IA,
// a conversa em andamento e o que está sendo ensinado.
import { useChat } from '@ai-sdk/react'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { parseChatError, type ChatFailure } from '@/lib/memorySummary'
import { api, errorText } from './api'
import type { AiProviderId, AiProviderOption, Conversation, CurrentUser, Fragment, Loaded } from './types'

const EMPTY = { data: null, error: null }

function useAppState() {
  const [user, setUser] = useState<Loaded<CurrentUser>>(EMPTY)
  const [memory, setMemory] = useState<Loaded<{ fragments: Fragment[]; limit: number | null }>>(EMPTY)
  const [history, setHistory] = useState<Loaded<Conversation[]>>(EMPTY)
  const [providers, setProviders] = useState<Loaded<AiProviderOption[]>>(EMPTY)
  const [provider, setProvider] = useState<AiProviderId>('deepseek')

  const refreshUser = useCallback(async () => {
    try { setUser({ data: (await api<{ user: CurrentUser }>('/api/auth/me')).user, error: null }) }
    catch (e) { setUser((p) => ({ ...p, error: errorText(e) })) }
  }, [])
  const refreshMemory = useCallback(async () => {
    try {
      const d = await api<{ fragments: Fragment[]; limit?: number | null }>('/api/fragments')
      setMemory({ data: { fragments: d.fragments, limit: d.limit ?? null }, error: null })
    } catch (e) { setMemory((p) => ({ ...p, error: errorText(e) })) }
  }, [])
  const refreshHistory = useCallback(async () => {
    try { setHistory({ data: (await api<{ conversations: Conversation[] }>('/api/history')).conversations, error: null }) }
    catch (e) { setHistory((p) => ({ ...p, error: errorText(e) })) }
  }, [])
  const refreshProviders = useCallback(async () => {
    try {
      const d = await api<{ providers: AiProviderOption[]; selectedProvider: AiProviderId }>('/api/ai/providers')
      setProviders({ data: d.providers, error: null }); setProvider(d.selectedProvider)
    } catch (e) { setProviders((p) => ({ ...p, error: errorText(e) })) }
  }, [])
  useEffect(() => { refreshUser(); refreshMemory(); refreshHistory(); refreshProviders() }, [refreshUser, refreshMemory, refreshHistory, refreshProviders])

  return useMemo(() => ({
    user, setUser, memory, setMemory, history, setHistory, providers, provider, setProvider,
    refreshUser, refreshMemory, refreshHistory, refreshProviders,
  }), [user, memory, history, providers, provider, refreshUser, refreshMemory, refreshHistory, refreshProviders])
}

function useChatState(app: ReturnType<typeof useAppState>) {
  const { provider, refreshHistory } = app
  const [failure, setFailure] = useState<ChatFailure | null>(null)
  const [answered, setAnswered] = useState(false)
  const [stopped, setStopped] = useState(false)
  const chat = useChat({
    api: '/api/query',
    keepLastMessageOnError: true,
    onError: (err) => setFailure(parseChatError(err.message)),
    onFinish: () => {
      setAnswered(true)
      // A conversa é gravada pelo servidor logo depois da resposta.
      setTimeout(refreshHistory, 1500)
    },
  })
  const { append, reload, messages, setMessages, stop: abort } = chat
  const begin = () => { setFailure(null); setStopped(false) }

  return {
    messages, input: chat.input, setInput: chat.setInput,
    busy: chat.status === 'submitted' || chat.status === 'streaming', streaming: chat.status === 'streaming',
    failure, answered, stopped,
    ask: (question: string) => { begin(); void append({ role: 'user', content: question }, { body: { provider } }) },
    retry: (with_: AiProviderId = provider) => {
      begin()
      if (with_ !== provider) app.setProvider(with_)
      if (messages.length) void reload({ body: { provider: with_ } })
    },
    stop: () => { abort(); setStopped(true) },
    clear: () => { abort(); setMessages([]); begin() },
  }
}

export type LearnStatus = { tone: 'success' | 'error'; text: string } | null
type LearnJob = 'text' | 'file' | 'audio' | 'url' | 'youtube'

function useLearnState({ refreshMemory }: ReturnType<typeof useAppState>) {
  const [text, setText] = useState('')
  const [source, setSource] = useState('')
  const [url, setUrl] = useState('')
  const [youtube, setYoutube] = useState('')
  const [busy, setBusy] = useState<Partial<Record<LearnJob, boolean>>>({})
  const [status, setStatus] = useState<LearnStatus>(null)

  const run = async (job: LearnJob, work: () => Promise<string>): Promise<LearnStatus> => {
    setBusy((b) => ({ ...b, [job]: true })); setStatus(null)
    let result: LearnStatus
    try { result = { tone: 'success', text: await work() }; void refreshMemory() }
    catch (e) { result = { tone: 'error', text: errorText(e) } }
    setStatus(result); setBusy((b) => ({ ...b, [job]: false }))
    return result
  }
  const upload = (path: string, file: File) => {
    const body = new FormData(); body.append('file', file)
    return api<{ saved: number; fileName: string; chars?: number }>(path, { method: 'POST', body })
  }
  const n = (v: number) => `${v} fragmento${v === 1 ? '' : 's'}`

  return {
    text, setText, source, setSource, url, setUrl, youtube, setYoutube, busy, status, setStatus,
    teach: () => run('text', async () => {
      const d = await api<{ saved: number; topics?: string[] }>('/api/ingest', { method: 'POST', json: { text, source: source.trim() || 'anotacao manual', sourceType: 'text' } })
      setText(''); setSource('')
      return `Aprendi! ${n(d.saved)} criado${d.saved === 1 ? '' : 's'}.${d.topics?.length ? ` Tópicos: ${d.topics.join(', ')}.` : ''}`
    }),
    sendFile: (file: File) => run('file', async () => { const d = await upload('/api/upload', file); return `"${d.fileName}" processado! ${d.saved} fragmentos.` }),
    sendAudio: (file: File) => run('audio', async () => { const d = await upload('/api/ingest/audio', file); return `"${d.fileName}" transcrito! ${d.chars?.toLocaleString('pt-BR')} caracteres → ${n(d.saved)}.` }),
    sendUrl: () => run('url', async () => { const d = await api<{ saved: number; title: string }>('/api/ingest/url', { method: 'POST', json: { url: url.trim() } }); setUrl(''); return `"${d.title}" processado! ${n(d.saved)}.` }),
    sendYoutube: () => run('youtube', async () => { const d = await api<{ saved: number }>('/api/ingest/youtube', { method: 'POST', json: { url: youtube.trim() } }); setYoutube(''); return `Transcrição processada! ${n(d.saved)}.` }),
  }
}

const App = createContext<ReturnType<typeof useAppState> | null>(null)
const Chat = createContext<ReturnType<typeof useChatState> | null>(null)
const Learn = createContext<ReturnType<typeof useLearnState> | null>(null)

function required<V>(v: V | null): V {
  if (!v) throw new Error('Tela fora do AppProvider')
  return v
}
export const useApp = () => required(useContext(App))
export const useConversation = () => required(useContext(Chat))
export const useLearn = () => required(useContext(Learn))

export function AppProvider({ children }: { children: React.ReactNode }) {
  const app = useAppState()
  return <App.Provider value={app}><Sessions app={app}>{children}</Sessions></App.Provider>
}
// Separado para que cada palavra da resposta não redesenhe quem só usa useApp().
function Sessions({ app, children }: { app: ReturnType<typeof useAppState>; children: React.ReactNode }) {
  const chat = useChatState(app)
  const learn = useLearnState(app)
  return <Learn.Provider value={learn}><Chat.Provider value={chat}>{children}</Chat.Provider></Learn.Provider>
}

export async function logout() {
  try { await fetch('/api/auth/logout', { method: 'POST' }) } finally { window.location.href = '/login' }
}
