import { describe, expect, it } from 'vitest';
import { createAgent, parseAgentKind } from '../src/agent';

describe('agent selection', () => {
  it('defaults to Claude Code', () => {
    const agent = createAgent();

    expect(agent.id).toBe('claude');
    expect(agent.displayName).toBe('Claude Code');
  });

  it('creates the Codex CLI agent when requested', () => {
    const agent = createAgent('codex');

    expect(agent.id).toBe('codex');
    expect(agent.displayName).toBe('Codex CLI');
  });

  it('rejects unknown agent names with a helpful message', () => {
    expect(() => parseAgentKind('gpt-shell')).toThrow(
      'unsupported agent "gpt-shell"; expected one of: claude, codex',
    );
  });
});
