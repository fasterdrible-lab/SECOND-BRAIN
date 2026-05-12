import fs from 'fs'
import path from 'path'
import type { Fragment, KnowledgeBase } from '@/types/knowledge'

const DATA_DIR = path.join(process.cwd(), 'data')
const KB_PATH = path.join(DATA_DIR, 'knowledge.json')

export function readKnowledge(): KnowledgeBase {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })
  if (!fs.existsSync(KB_PATH)) return { fragments: [], lastUpdated: new Date().toISOString() }
  try {
    return JSON.parse(fs.readFileSync(KB_PATH, 'utf-8')) as KnowledgeBase
  } catch {
    return { fragments: [], lastUpdated: new Date().toISOString() }
  }
}

export function writeKnowledge(kb: KnowledgeBase): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.writeFileSync(KB_PATH, JSON.stringify(kb, null, 2), 'utf-8')
}

export function saveFragments(fragments: Fragment[]): void {
  const kb = readKnowledge()
  kb.fragments.push(...fragments)
  kb.lastUpdated = new Date().toISOString()
  writeKnowledge(kb)
}

export function clearKnowledge(): void {
  writeKnowledge({ fragments: [], lastUpdated: new Date().toISOString() })
}
