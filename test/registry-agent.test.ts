import { describe, expect, it, vi } from 'vitest';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { register } from '../src/runtime/registry';

describe('process registry agent metadata', () => {
  it('persists the selected agent when registering a process', async () => {
    const dir = join(tmpdir(), `lark-registry-agent-${Date.now()}`);
    const path = join(dir, 'processes.json');
    vi.spyOn(process, 'kill').mockImplementation(() => true);

    try {
      const entry = await register({
        appId: 'cli_xxx',
        tenant: 'feishu',
        configPath: '/tmp/config.json',
        version: '0.0.0-test',
        agentId: 'codex',
        agentName: 'Codex CLI',
      }, path);

      expect(entry.agentId).toBe('codex');
      expect(entry.agentName).toBe('Codex CLI');

      const stored = JSON.parse(await readFile(path, 'utf8')) as {
        entries: Array<{ agentId?: string; agentName?: string }>;
      };
      expect(stored.entries[0]?.agentId).toBe('codex');
      expect(stored.entries[0]?.agentName).toBe('Codex CLI');
    } finally {
      vi.restoreAllMocks();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
