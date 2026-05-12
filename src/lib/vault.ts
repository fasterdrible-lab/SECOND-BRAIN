import fs from "fs";
import path from "path";
import matter from "gray-matter";

const VAULT_PATH =
  process.env.VAULT_PATH || "C:\\Users\\phpos\\OneDrive\\SECON BRAIN";

export function getAllNotes(): { filePath: string; title: string; content: string; data: Record<string, unknown> }[] {
  const notes: { filePath: string; title: string; content: string; data: Record<string, unknown> }[] = [];

  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.name.endsWith(".md")) {
        try {
          const raw = fs.readFileSync(fullPath, "utf-8");
          const { data, content } = matter(raw);
          const title = (data.title as string) || entry.name.replace(".md", "");
          notes.push({ filePath: fullPath, title, content, data });
        } catch {
          // skip unreadable files
        }
      }
    }
  }

  walk(VAULT_PATH);
  return notes;
}

export function readVaultContext(query: string, maxChars = 8000): string {
  const notes = getAllNotes();
  const q = query.toLowerCase();

  const relevant = notes
    .filter((n) => {
      const text = (n.title + " " + n.content).toLowerCase();
      return q.split(" ").some((word) => word.length > 3 && text.includes(word));
    })
    .slice(0, 6);

  if (relevant.length === 0) return "";

  let ctx = "";
  for (const note of relevant) {
    const snippet = note.content.slice(0, 1200);
    ctx += `### ${note.title}\n${snippet}\n\n`;
    if (ctx.length > maxChars) break;
  }

  return ctx;
}

export function listVaultFiles(): { name: string; path: string }[] {
  return getAllNotes().map((n) => ({
    name: n.title,
    path: n.filePath.replace(VAULT_PATH, "").replace(/\\/g, "/"),
  }));
}
