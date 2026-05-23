import { describe, expect, it } from 'vitest';
import { helpCard } from '../src/card/templates';

describe('user-facing agent copy', () => {
  it('does not hard-code Claude in the help card', () => {
    const card = JSON.stringify(helpCard());

    expect(card).toContain('agent');
    expect(card).not.toContain('Claude');
  });
});
