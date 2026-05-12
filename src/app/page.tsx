"use client";

import { useChat } from "ai/react";
import { useState } from "react";
import { PROVIDERS } from "@/lib/providers";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function ChatPage() {
  const [provider, setProvider] = useState(PROVIDERS[0].id);
  const [modelId, setModelId] = useState(PROVIDERS[0].models[0].id);
  const [useVault, setUseVault] = useState(true);
  const [queryText, setQueryText] = useState("");

  const currentProvider = PROVIDERS.find((p) => p.id === provider)!;

  const { messages, input, handleInputChange, handleSubmit, isLoading, error } =
    useChat({
      api: "/api/chat",
      body: { provider, modelId, useVault, vaultQuery: queryText },
    });

  function onProviderChange(pid: string) {
    const p = PROVIDERS.find((p) => p.id === pid)!;
    setProvider(pid);
    setModelId(p.models[0].id);
  }

  return (
    <div className="flex flex-col h-screen bg-gray-950 text-gray-100">
      <header className="flex items-center gap-4 px-6 py-3 border-b border-gray-800 bg-gray-900">
        <span className="text-lg font-bold tracking-tight">⚡ Second Brain</span>
        <div className="flex items-center gap-2 ml-auto">
          <select
            className="bg-gray-800 text-sm rounded px-2 py-1 border border-gray-700 focus:outline-none"
            value={provider}
            onChange={(e) => onProviderChange(e.target.value)}
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select
            className="bg-gray-800 text-sm rounded px-2 py-1 border border-gray-700 focus:outline-none"
            value={modelId}
            onChange={(e) => setModelId(e.target.value)}
          >
            {currentProvider.models.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
          <label className="flex items-center gap-1 text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={useVault}
              onChange={(e) => setUseVault(e.target.checked)}
              className="accent-violet-500"
            />
            <span className="text-gray-400">Vault</span>
          </label>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4">
        {messages.length === 0 && (
          <div className="text-center text-gray-600 mt-20">
            <p className="text-4xl mb-3">🧠</p>
            <p className="text-lg font-semibold text-gray-400">Second Brain Chat</p>
            <p className="text-sm mt-1">Escolha a IA, ative o Vault e comece a conversar.</p>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed ${
              m.role === "user" ? "bg-violet-600 text-white" : "bg-gray-800 text-gray-100"
            }`}>
              {m.role === "user" ? m.content : (
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
                  code({ children, className }) {
                    const isBlock = className?.includes("language-");
                    return isBlock ? (
                      <pre className="bg-gray-900 rounded p-3 overflow-x-auto my-2 text-xs"><code>{children}</code></pre>
                    ) : (
                      <code className="bg-gray-700 rounded px-1 text-xs">{children}</code>
                    );
                  },
                }}>
                  {m.content}
                </ReactMarkdown>
              )}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-gray-800 rounded-2xl px-4 py-3 text-sm text-gray-400 animate-pulse">
              {currentProvider.models.find((m) => m.id === modelId)?.name} esta pensando...
            </div>
          </div>
        )}
        {error && <div className="text-center text-red-400 text-sm">Erro: {error.message}</div>}
      </div>

      <form onSubmit={handleSubmit} className="px-4 pb-5 pt-3 border-t border-gray-800 bg-gray-900">
        <div className="flex gap-2 max-w-3xl mx-auto">
          <input
            value={input}
            onChange={(e) => { handleInputChange(e); setQueryText(e.target.value); }}
            placeholder={useVault ? "Pergunte algo - o vault sera consultado..." : "Digite sua mensagem..."}
            disabled={isLoading}
            className="flex-1 bg-gray-800 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 disabled:opacity-50 placeholder-gray-500"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="bg-violet-600 hover:bg-violet-500 disabled:opacity-40 rounded-xl px-5 py-3 text-sm font-medium transition-colors"
          >
            Enviar
          </button>
        </div>
        {useVault && (
          <p className="text-center text-xs text-gray-600 mt-2">
            Vault ativo - contexto do Obsidian sera incluido nas respostas
          </p>
        )}
      </form>
    </div>
  );
}
