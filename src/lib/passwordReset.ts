// Recuperação de senha por e-mail: link de uso único, válido por 30 minutos.
// No banco fica só o SHA-256 do token; quem lê o banco não consegue usar o link.
import { createHash, randomBytes } from 'node:crypto'
import type mysql from 'mysql2/promise'
import { getUserByEmail, updateUserPassword } from './auth'
import { db } from './db'
import { revokeAllSessions } from './sessions'

export const RESET_TTL_MINUTES = 30
const hash = (token: string) => createHash('sha256').update(token).digest('hex')

let ready = false
async function ensureTable() {
  if (ready) return
  await db().execute(`
    CREATE TABLE IF NOT EXISTS sb_password_resets (
      token_hash CHAR(64)    NOT NULL PRIMARY KEY,
      user_id    VARCHAR(36) NOT NULL,
      expires_at DATETIME    NOT NULL,
      used_at    DATETIME    NULL,
      created_at DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_user (user_id)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `)
  ready = true
}

/** Cria o link para uma conta ATIVA com esse e-mail; senão, null (quem chama não revela a diferença). */
export async function createResetToken(email: string): Promise<{ token: string; name: string; email: string } | null> {
  const user = await getUserByEmail(email)
  if (!user || user.status !== 'active') return null
  await ensureTable()
  // Um link por vez: pedir de novo invalida o anterior. Limpa os vencidos há mais de um dia.
  await db().execute('DELETE FROM sb_password_resets WHERE user_id = ? AND used_at IS NULL', [user.id])
  await db().execute('DELETE FROM sb_password_resets WHERE expires_at < DATE_SUB(NOW(), INTERVAL 1 DAY)')
  const token = randomBytes(32).toString('base64url')
  await db().execute('INSERT INTO sb_password_resets (token_hash, user_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))', [hash(token), user.id, RESET_TTL_MINUTES])
  return { token, name: user.name, email: user.email }
}

/** Troca a senha se o link for válido; marca o link como usado e encerra todas as sessões da conta. */
export async function resetPassword(token: string, newPassword: string): Promise<boolean> {
  await ensureTable()
  const h = hash(token)
  // Marca como usado primeiro (atômico): dois pedidos com o mesmo link não trocam a senha duas vezes.
  const [res] = await db().execute<mysql.ResultSetHeader>(
    'UPDATE sb_password_resets SET used_at = NOW() WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()', [h])
  if (res.affectedRows !== 1) return false
  const [rows] = await db().query<mysql.RowDataPacket[]>(
    "SELECT r.user_id FROM sb_password_resets r JOIN sb_users u ON u.id = r.user_id WHERE r.token_hash = ? AND u.status = 'active'", [h])
  if (!rows[0]) return false
  const userId = String(rows[0].user_id)
  await updateUserPassword(userId, newPassword)
  await revokeAllSessions(userId, 'password_reset')
  return true
}

export function resetEmail(name: string, link: string) {
  const first = name.trim().split(/\s+/)[0] || 'olá'
  const text = `Olá, ${first}!\n\nRecebemos um pedido para redefinir a senha da sua conta no Second Brain.\nPara criar uma nova senha, abra este link (vale por ${RESET_TTL_MINUTES} minutos e só pode ser usado uma vez):\n\n${link}\n\nSe não foi você, ignore este e-mail: sua senha continua a mesma.\n\nSecond Brain`
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
  const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#1f2937">
<h2 style="color:#b7791f">Second Brain</h2>
<p>Olá, ${esc(first)}!</p>
<p>Recebemos um pedido para redefinir a senha da sua conta no Second Brain.</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#F5B942;color:#0A111D;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">Criar nova senha</a></p>
<p style="font-size:13px;color:#6b7280">O link vale por ${RESET_TTL_MINUTES} minutos e só pode ser usado uma vez. Se não foi você, ignore este e-mail: sua senha continua a mesma.</p>
</div>`
  return { subject: 'Redefinir sua senha do Second Brain', text, html }
}
