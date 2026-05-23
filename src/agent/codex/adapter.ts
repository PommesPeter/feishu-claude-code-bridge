import type { AgentAdapter, AgentRun, AgentRunOptions } from '../types';

export interface CodexAdapterOptions {
  binary?: string;
}

export class CodexAdapter implements AgentAdapter {
  readonly id = 'codex';
  readonly displayName = 'Codex CLI';

  constructor(_opts: CodexAdapterOptions = {}) {}

  async isAvailable(): Promise<boolean> {
    return false;
  }

  run(_opts: AgentRunOptions): AgentRun {
    throw new Error('CodexAdapter.run is not implemented yet');
  }
}
