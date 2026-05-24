import { describe, expect, it, vi } from 'vitest';
import type { CommandContext } from '../src/commands';

const historyMock = vi.hoisted(() => ({
  listRecentSessions: vi.fn(async () => []),
  formatRelTime: vi.fn(() => '刚刚'),
}));

vi.mock('../src/session/history', () => historyMock);

import { tryHandleCommand } from '../src/commands';

describe('/resume agent history selection', () => {
  it('uses the currently selected agent when listing sessions', async () => {
    const ctx = makeContext('codex');

    await tryHandleCommand(ctx);

    expect(historyMock.listRecentSessions).toHaveBeenCalledWith('C:\\work\\repo', 5, {
      agentId: 'codex',
    });
  });

  it('preserves Claude history behavior for the default agent', async () => {
    const ctx = makeContext('claude');

    await tryHandleCommand(ctx);

    expect(historyMock.listRecentSessions).toHaveBeenCalledWith('C:\\work\\repo', 5, {
      agentId: 'claude',
    });
  });
});

function makeContext(agentId: 'claude' | 'codex'): CommandContext {
  historyMock.listRecentSessions.mockClear();
  return {
    channel: { send: vi.fn(async () => ({ messageId: 'om_card' })) },
    msg: {
      messageId: 'om_user',
      chatId: 'oc_chat',
      chatType: 'group',
      senderId: 'ou_user',
      content: '/resume',
      rawContentType: 'text',
      resources: [],
      mentions: [],
      mentionAll: false,
      mentionedBot: true,
      createTime: Date.now(),
    },
    scope: 'oc_chat',
    chatMode: 'group',
    sessions: { getRaw: vi.fn(() => undefined) },
    workspaces: { cwdFor: vi.fn(() => 'C:\\work\\repo') },
    agent: {
      id: agentId,
      displayName: agentId === 'codex' ? 'Codex CLI' : 'Claude Code',
      isAvailable: vi.fn(),
      run: vi.fn(),
    },
    activeRuns: {},
    controls: {
      configPath: 'config.json',
      cfg: {},
      processId: 'proc',
      restart: vi.fn(),
      exit: vi.fn(),
    },
  } as unknown as CommandContext;
}
