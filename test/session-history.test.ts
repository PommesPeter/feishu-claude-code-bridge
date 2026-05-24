import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listRecentSessions } from '../src/session/history';

describe('session history', () => {
  it('keeps the Claude history scan by default', async () => {
    const root = await makeTempHome();
    const cwd = '/work/repo';
    const dir = join(root, '.claude', 'projects', '-work-repo');
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, 'claude-session.jsonl'),
      '{"type":"user","message":{"content":[{"type":"text","text":"fix the failing test"}]}}\n',
      'utf8',
    );

    const sessions = await listRecentSessions(cwd, 5, { homeDir: root });

    expect(sessions).toEqual([
      expect.objectContaining({
        sessionId: 'claude-session',
        preview: 'fix the failing test',
        lineCount: 1,
      }),
    ]);
  });

  it('lists Codex sessions for the current cwd when requested', async () => {
    const root = await makeTempHome();
    const cwd = 'C:\\work\\repo';
    const otherCwd = 'C:\\work\\other';
    await mkdir(join(root, '.codex', 'sessions', '2026', '05', '23'), { recursive: true });
    await writeFile(
      join(root, '.codex', 'session_index.jsonl'),
      [
        JSON.stringify({
          id: '019e53bf-e53f-7ff2-8a97-63790b8de50c',
          thread_name: 'Fix bridge resume history',
          updated_at: '2026-05-23T07:32:31.340Z',
        }),
        JSON.stringify({
          id: '019e53ff-aaaa-7ff2-8a97-63790b8de50c',
          thread_name: 'Wrong workspace',
          updated_at: '2026-05-23T07:33:31.340Z',
        }),
      ].join('\n') + '\n',
      'utf8',
    );
    await writeFile(
      join(root, '.codex', 'sessions', '2026', '05', '23', 'rollout-2026-05-23T15-32-25-019e53bf-e53f-7ff2-8a97-63790b8de50c.jsonl'),
      [
        JSON.stringify({
          timestamp: '2026-05-23T07:32:30.902Z',
          type: 'session_meta',
          payload: { id: '019e53bf-e53f-7ff2-8a97-63790b8de50c', cwd },
        }),
        JSON.stringify({
          timestamp: '2026-05-23T07:32:31.000Z',
          type: 'event_msg',
          payload: { type: 'user_message', message: 'please check resume list' },
        }),
      ].join('\n') + '\n',
      'utf8',
    );
    await writeFile(
      join(root, '.codex', 'sessions', '2026', '05', '23', 'rollout-2026-05-23T15-33-25-019e53ff-aaaa-7ff2-8a97-63790b8de50c.jsonl'),
      JSON.stringify({
        timestamp: '2026-05-23T07:33:30.902Z',
        type: 'session_meta',
        payload: { id: '019e53ff-aaaa-7ff2-8a97-63790b8de50c', cwd: otherCwd },
      }) + '\n',
      'utf8',
    );

    const sessions = await listRecentSessions(cwd, 5, {
      agentId: 'codex',
      homeDir: root,
    });

    expect(sessions).toEqual([
      expect.objectContaining({
        sessionId: '019e53bf-e53f-7ff2-8a97-63790b8de50c',
        preview: 'Fix bridge resume history',
        lineCount: 2,
      }),
    ]);
  });

  it('matches Codex sessions when Windows path separators differ', async () => {
    const root = await makeTempHome();
    const bridgeCwd = 'C:\\Users\\me/Workspace/repo';
    const codexCwd = 'C:\\Users\\me\\Workspace\\repo';
    await mkdir(join(root, '.codex', 'sessions', '2026', '05', '23'), { recursive: true });
    await writeFile(
      join(root, '.codex', 'sessions', '2026', '05', '23', 'rollout-2026-05-23T15-32-25-019e53bf-e53f-7ff2-8a97-63790b8de50c.jsonl'),
      [
        JSON.stringify({
          timestamp: '2026-05-23T07:32:30.902Z',
          type: 'session_meta',
          payload: { id: '019e53bf-e53f-7ff2-8a97-63790b8de50c', cwd: codexCwd },
        }),
        JSON.stringify({
          timestamp: '2026-05-23T07:32:31.000Z',
          type: 'event_msg',
          payload: { type: 'user_message', message: 'same workspace, different separators' },
        }),
      ].join('\n') + '\n',
      'utf8',
    );

    const sessions = await listRecentSessions(bridgeCwd, 5, {
      agentId: 'codex',
      homeDir: root,
    });

    expect(sessions).toEqual([
      expect.objectContaining({
        sessionId: '019e53bf-e53f-7ff2-8a97-63790b8de50c',
        preview: 'same workspace, different separators',
      }),
    ]);
  });
});

async function makeTempHome(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'lark-channel-history-'));
}
