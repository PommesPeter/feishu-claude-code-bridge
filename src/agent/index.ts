export type { AgentAdapter, AgentEvent, AgentRun, AgentRunOptions } from './types';
export { ClaudeAdapter } from './claude/adapter';
export { CodexAdapter } from './codex/adapter';
import { ClaudeAdapter } from './claude/adapter';
import { CodexAdapter } from './codex/adapter';
import type { AgentAdapter } from './types';

export const AGENT_KINDS = ['claude', 'codex'] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];

export function parseAgentKind(value: unknown): AgentKind {
  if (value === undefined || value === null || value === '') return 'claude';
  if (value === 'claude' || value === 'codex') return value;
  throw new Error(`unsupported agent "${String(value)}"; expected one of: ${AGENT_KINDS.join(', ')}`);
}

export function createAgent(kind: AgentKind = 'claude'): AgentAdapter {
  switch (kind) {
    case 'claude':
      return new ClaudeAdapter();
    case 'codex':
      return new CodexAdapter();
  }
}
