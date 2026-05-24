import { afterEach, describe, expect, it, vi } from 'vitest';

const runStartMock = vi.hoisted(() => vi.fn(async () => {}));
const serviceMocks = vi.hoisted(() => ({
  runServiceStart: vi.fn(async () => {}),
  runServiceStop: vi.fn(async () => {}),
  runServiceRestart: vi.fn(async () => {}),
  runServiceStatus: vi.fn(async () => {}),
  runServiceUnregister: vi.fn(async () => {}),
}));

vi.mock('../src/cli/commands/start', () => ({
  runStart: runStartMock,
}));

vi.mock('../src/cli/commands/service', () => serviceMocks);

async function importCliWithArgs(args: string[]): Promise<void> {
  const previousArgv = process.argv;
  process.argv = ['node', 'lark-channel-bridge', ...args];
  vi.resetModules();
  try {
    await import('../src/cli/index');
  } finally {
    process.argv = previousArgv;
  }
}

afterEach(() => {
  runStartMock.mockClear();
  for (const mock of Object.values(serviceMocks)) mock.mockClear();
});

describe('CLI agent option', () => {
  it('passes --agent to foreground run', async () => {
    await importCliWithArgs(['run', '--agent', 'codex', '--skip-check-lark-cli']);

    expect(runStartMock).toHaveBeenCalledWith(
      expect.objectContaining({ agent: 'codex', skipCheckLarkCli: true }),
    );
  });

  it('passes --agent to service start', async () => {
    await importCliWithArgs(['start', '--agent', 'codex', '--skip-check-lark-cli']);

    expect(serviceMocks.runServiceStart).toHaveBeenCalledWith(
      expect.objectContaining({ agent: 'codex', skipCheckLarkCli: true }),
    );
  });
});
