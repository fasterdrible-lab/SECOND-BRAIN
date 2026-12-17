// Limites de curto prazo por rota (Tarefa 1.7). Janela deslizante em memória (rateLimit.ts).
// Cotas diárias das APIs pagas ficam em usageQuota.ts.
const MIN = 60_000

export const LIMITS = {
  /** Login: só tentativas ERRADAS contam. Por IP (vários e-mails) e por e-mail (vários IPs). */
  loginFailuresPerIp: { max: 20, windowMs: 15 * MIN },
  loginFailuresPerEmail: { max: 10, windowMs: 15 * MIN },
  /** Cadastro e recuperação: toda tentativa conta, por IP. */
  registerPerIp: { max: 5, windowMs: 60 * MIN },
  recoverPerIp: { max: 5, windowMs: 60 * MIN },
  /** Troca de senha com a senha atual errada, por usuário. */
  passwordFailuresPerUser: { max: 5, windowMs: 15 * MIN },
  /** Perguntas à IA, por usuário. */
  queryPerUser: { max: 30, windowMs: MIN },
  /** Texto colado, por usuário. */
  ingestPerUser: { max: 20, windowMs: MIN },
  /** Arquivo, URL e YouTube (somados), por usuário. */
  importPerUser: { max: 20, windowMs: MIN },
  /** Áudio (transcrição paga), por usuário. */
  audioPerUser: { max: 5, windowMs: 10 * MIN },
  /** Falas da conversa por voz (transcrição curta, paga), por usuário. */
  voicePerUser: { max: 20, windowMs: MIN },
  /** Trechos falados pela voz natural (uma resposta tem vários), por usuário. */
  speakPerUser: { max: 60, windowMs: MIN },
} as const
