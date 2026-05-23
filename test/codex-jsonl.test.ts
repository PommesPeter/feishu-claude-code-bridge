import { describe, expect, it } from 'vitest';
import { translateCodexEvent } from '../src/agent/codex/jsonl';

describe('Codex JSONL event translation', () => {
  it('stores thread id as the bridge session id', () => {
    expect([...translateCodexEvent({
      type: 'thread.started',
      thread_id: '019e53cd-4cbf-7bd1-bda0-ce9e4122190b',
    })]).toEqual([
      { type: 'system', sessionId: '019e53cd-4cbf-7bd1-bda0-ce9e4122190b' },
    ]);
  });

  it('emits completed agent messages as text', () => {
    expect([...translateCodexEvent({
      type: 'item.completed',
      item: { id: 'item_0', type: 'agent_message', text: 'hello from codex' },
    })]).toEqual([{ type: 'text', delta: 'hello from codex' }]);
  });

  it('maps command execution lifecycle to tool events', () => {
    expect([...translateCodexEvent({
      type: 'item.started',
      item: {
        id: 'item_1',
        type: 'command_execution',
        command: 'npm test',
        aggregated_output: '',
        status: 'in_progress',
      },
    })]).toEqual([
      { type: 'tool_use', id: 'item_1', name: 'shell', input: { command: 'npm test' } },
    ]);

    expect([...translateCodexEvent({
      type: 'item.completed',
      item: {
        id: 'item_1',
        type: 'command_execution',
        command: 'npm test',
        aggregated_output: 'ok\n',
        exit_code: 0,
        status: 'completed',
      },
    })]).toEqual([
      { type: 'tool_result', id: 'item_1', output: 'ok\n', isError: false },
    ]);
  });

  it('emits usage and done when a turn completes', () => {
    expect([...translateCodexEvent({
      type: 'turn.completed',
      usage: {
        input_tokens: 10,
        output_tokens: 3,
      },
    })]).toEqual([
      { type: 'usage', inputTokens: 10, outputTokens: 3 },
      { type: 'done' },
    ]);
  });
});
