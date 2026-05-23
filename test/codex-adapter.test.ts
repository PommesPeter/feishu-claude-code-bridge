import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';

const spawnMock = vi.hoisted(() => vi.fn());

vi.mock('node:child_process', () => ({
  spawn: spawnMock,
}));

const { CodexAdapter } = await import('../src/agent/codex/adapter');

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const items: T[] = [];
  for await (const item of iterable) items.push(item);
  return items;
}

function makeChild() {
  const child = new EventEmitter() as EventEmitter & {
    stdin: PassThrough;
    stdout: PassThrough;
    stderr: PassThrough;
    pid?: number;
    exitCode: number | null;
    signalCode: NodeJS.Signals | null;
    kill: ReturnType<typeof vi.fn>;
  };
  child.stdin = new PassThrough();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.pid = 1234;
  child.exitCode = null;
  child.signalCode = null;
  child.kill = vi.fn((signal?: NodeJS.Signals | number) => {
    child.signalCode = typeof signal === 'string' ? signal : 'SIGTERM';
    child.emit('exit', null, child.signalCode);
    return true;
  });
  return child;
}

describe('CodexAdapter', () => {
  it('checks availability with codex --version', async () => {
    const child = makeChild();
    spawnMock.mockReturnValueOnce(child);

    const available = new CodexAdapter().isAvailable();
    child.emit('exit', 0, null);

    expect(await available).toBe(true);
    expect(spawnMock).toHaveBeenCalledWith('codex', ['--version'], { stdio: 'ignore' });
  });

  it('starts a new codex exec run with json output and bypass permissions', async () => {
    const child = makeChild();
    const stdinChunks: Buffer[] = [];
    child.stdin.on('data', (chunk: Buffer) => stdinChunks.push(chunk));
    spawnMock.mockReturnValueOnce(child);

    const run = new CodexAdapter().run({ prompt: 'say hi', cwd: 'C:/repo' });
    child.stdout.end(JSON.stringify({
      type: 'thread.started',
      thread_id: 'thread_1',
    }) + '\n' + JSON.stringify({
      type: 'turn.completed',
    }) + '\n');
    child.exitCode = 0;
    child.emit('exit', 0, null);

    expect(await collect(run.events)).toEqual([
      { type: 'system', sessionId: 'thread_1' },
      { type: 'done' },
    ]);
    const stdin = Buffer.concat(stdinChunks).toString('utf8');
    expect(stdin).toContain('# lark-channel-bridge 运行约定');
    expect(stdin).toContain('bridge_context');
    expect(stdin).toContain('say hi');
    expect(spawnMock).toHaveBeenCalledWith(
      'codex',
      [
        '-C',
        'C:/repo',
        'exec',
        '--json',
        '--skip-git-repo-check',
        '--dangerously-bypass-approvals-and-sandbox',
        '-',
      ],
      expect.objectContaining({
        cwd: 'C:/repo',
        env: expect.objectContaining({ LARK_CHANNEL: '1' }),
      }),
    );
  });

  it('resumes an existing codex thread id', async () => {
    const child = makeChild();
    spawnMock.mockReturnValueOnce(child);

    const run = new CodexAdapter().run({
      prompt: 'continue',
      cwd: 'C:/repo',
      sessionId: 'thread_1',
    });
    child.stdout.end(JSON.stringify({ type: 'turn.completed' }) + '\n');
    child.exitCode = 0;
    child.emit('exit', 0, null);
    await collect(run.events);

    expect(spawnMock).toHaveBeenCalledWith(
      'codex',
      [
        '-C',
        'C:/repo',
        'exec',
        'resume',
        '--json',
        '--skip-git-repo-check',
        '--dangerously-bypass-approvals-and-sandbox',
        'thread_1',
        '-',
      ],
      expect.any(Object),
    );
  });
});
