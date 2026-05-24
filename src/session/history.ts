import { createReadStream } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

export interface SessionSummary {
  sessionId: string;
  mtime: number;
  preview: string;
  lineCount: number;
}

export interface ListRecentSessionsOptions {
  agentId?: string;
  homeDir?: string;
}

function encodeCwd(cwd: string): string {
  return cwd.replace(/\//g, '-');
}

function claudeProjectDir(cwd: string, homeDir: string): string {
  return join(homeDir, '.claude', 'projects', encodeCwd(cwd));
}

/** Return the most recent `limit` jsonl sessions for the given cwd, newest first. */
export async function listRecentSessions(
  cwd: string,
  limit = 5,
  opts: ListRecentSessionsOptions = {},
): Promise<SessionSummary[]> {
  const homeDir = opts.homeDir ?? homedir();
  if (opts.agentId === 'codex') {
    return listCodexRecentSessions(cwd, limit, homeDir);
  }
  return listClaudeRecentSessions(cwd, limit, homeDir);
}

async function listClaudeRecentSessions(
  cwd: string,
  limit: number,
  homeDir: string,
): Promise<SessionSummary[]> {
  const dir = claudeProjectDir(cwd, homeDir);
  let files: string[];
  try {
    files = await readdir(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }

  const jsonls = files.filter((f) => f.endsWith('.jsonl'));
  const withStats = await Promise.all(
    jsonls.map(async (f) => {
      const path = join(dir, f);
      try {
        const st = await stat(path);
        return { file: f, path, mtime: st.mtimeMs };
      } catch {
        return null;
      }
    }),
  );

  const sorted = withStats
    .filter((x): x is { file: string; path: string; mtime: number } => x !== null)
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, limit);

  return Promise.all(
    sorted.map(async (entry) => {
      const sessionId = entry.file.replace(/\.jsonl$/, '');
      const { preview, lineCount } = await summarize(entry.path);
      return { sessionId, mtime: entry.mtime, preview, lineCount };
    }),
  );
}

interface CodexIndexEntry {
  id: string;
  threadName?: string;
  updatedAtMs?: number;
}

async function listCodexRecentSessions(
  cwd: string,
  limit: number,
  homeDir: string,
): Promise<SessionSummary[]> {
  const root = join(homeDir, '.codex', 'sessions');
  const files = await findJsonlFiles(root);
  if (files.length === 0) return [];

  const index = await readCodexIndex(join(homeDir, '.codex', 'session_index.jsonl'));
  const summaries = await Promise.all(
    files.map(async (path) => {
      const meta = await readCodexSessionMeta(path);
      if (!meta || !sameCodexCwd(meta.cwd, cwd)) return null;
      const st = await stat(path).catch(() => null);
      const indexed = index.get(meta.id);
      const { preview, lineCount } = await summarizeCodex(path, indexed?.threadName);
      return {
        sessionId: meta.id,
        mtime: indexed?.updatedAtMs ?? st?.mtimeMs ?? 0,
        preview,
        lineCount,
      };
    }),
  );

  return summaries
    .filter((s): s is SessionSummary => s !== null)
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, limit);
}

function sameCodexCwd(a: string, b: string): boolean {
  const normalize = (value: string): string => {
    const resolved = resolve(value);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  };
  return normalize(a) === normalize(b);
}

async function findJsonlFiles(dir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }

  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return findJsonlFiles(path);
      return entry.isFile() && entry.name.endsWith('.jsonl') ? [path] : [];
    }),
  );
  return nested.flat();
}

async function readCodexIndex(path: string): Promise<Map<string, CodexIndexEntry>> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return new Map();
    throw err;
  }

  const out = new Map<string, CodexIndexEntry>();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const obj = JSON.parse(line) as {
        id?: unknown;
        thread_name?: unknown;
        updated_at?: unknown;
      };
      if (typeof obj.id !== 'string') continue;
      const updatedAtMs =
        typeof obj.updated_at === 'string' ? Date.parse(obj.updated_at) : Number.NaN;
      out.set(obj.id, {
        id: obj.id,
        ...(typeof obj.thread_name === 'string' ? { threadName: obj.thread_name } : {}),
        ...(Number.isFinite(updatedAtMs) ? { updatedAtMs } : {}),
      });
    } catch {
      /* malformed index line */
    }
  }
  return out;
}

async function readCodexSessionMeta(path: string): Promise<{ id: string; cwd: string } | null> {
  const stream = createReadStream(path, { encoding: 'utf8' });
  const rl = createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const line of rl) {
      if (!line.trim()) continue;
      try {
        const obj = JSON.parse(line) as {
          type?: unknown;
          payload?: { id?: unknown; cwd?: unknown };
        };
        if (obj.type !== 'session_meta') return null;
        const id = obj.payload?.id;
        const cwd = obj.payload?.cwd;
        if (typeof id === 'string' && typeof cwd === 'string') {
          return { id, cwd };
        }
        return null;
      } catch {
        return null;
      }
    }
    return null;
  } finally {
    rl.close();
    stream.destroy();
  }
}

async function summarizeCodex(
  path: string,
  fallbackPreview: string | undefined,
): Promise<{ preview: string; lineCount: number }> {
  const stream = createReadStream(path, { encoding: 'utf8' });
  const rl = createInterface({ input: stream });
  let preview = fallbackPreview ?? '';
  let lineCount = 0;
  try {
    for await (const line of rl) {
      lineCount++;
      if (!preview) {
        try {
          const obj = JSON.parse(line) as {
            type?: unknown;
            payload?: { type?: unknown; message?: unknown };
          };
          if (obj.type === 'event_msg' && obj.payload?.type === 'user_message') {
            const text = codexUserText(obj.payload.message);
            if (text) preview = text.slice(0, 80);
          }
        } catch {
          /* malformed line */
        }
      }
      if (lineCount > 20_000) break;
    }
  } finally {
    rl.close();
    stream.destroy();
  }
  return { preview: preview || '(空会话)', lineCount };
}

function codexUserText(message: unknown): string {
  if (typeof message === 'string') return message.trim();
  if (!message || typeof message !== 'object') return '';
  const text = (message as { text?: unknown }).text;
  return typeof text === 'string' ? text.trim() : '';
}

async function summarize(path: string): Promise<{ preview: string; lineCount: number }> {
  const stream = createReadStream(path, { encoding: 'utf8' });
  const rl = createInterface({ input: stream });
  let preview = '';
  let lineCount = 0;
  try {
    for await (const line of rl) {
      lineCount++;
      if (!preview && line.includes('"type":"user"')) {
        try {
          const obj = JSON.parse(line) as { type?: string; message?: { content?: unknown } };
          if (obj.type === 'user' && obj.message) {
            const text = extractUserText(obj.message.content);
            if (text) preview = text.slice(0, 80);
          }
        } catch {
          /* malformed line */
        }
      }
      // reading the whole file is fine — sessions are usually under 10k lines
      if (lineCount > 20_000) break;
    }
  } finally {
    rl.close();
    stream.destroy();
  }
  return { preview: preview || '(空会话)', lineCount };
}

function extractUserText(content: unknown): string {
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    for (const block of content) {
      if (
        block &&
        typeof block === 'object' &&
        (block as { type?: unknown }).type === 'text' &&
        typeof (block as { text?: unknown }).text === 'string'
      ) {
        return (block as { text: string }).text.trim();
      }
    }
  }
  return '';
}

/** Format a relative time like "3 小时前", "昨天", "3 天前". */
export function formatRelTime(mtime: number): string {
  const diffMs = Date.now() - mtime;
  const min = Math.floor(diffMs / 60_000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  if (day === 1) return '昨天';
  if (day < 30) return `${day} 天前`;
  const mo = Math.floor(day / 30);
  return `${mo} 个月前`;
}
