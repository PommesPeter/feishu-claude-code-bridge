import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/paths', () => ({
  paths: {
    secretsGetterScript: 'C:\\Users\\Tester\\.lark-channel\\secrets-getter',
    secretsFile: 'unused',
    keystoreSaltFile: 'unused',
  },
}));

const getSecretMock = vi.hoisted(() => vi.fn(async (id: string) => (
  id === 'app-cli_xxx' ? 'secret-from-keystore' : undefined
)));

vi.mock('../src/config/keystore', () => ({
  getSecret: getSecretMock,
}));

import { resolveAppSecret } from '../src/config/secret-resolver';
import type { AppConfig } from '../src/config/schema';

describe('Windows secret wrapper resolution', () => {
  it('treats the .cmd wrapper as the bridge self-provider', async () => {
    const cfg: AppConfig = {
      accounts: {
        app: {
          id: 'cli_xxx',
          tenant: 'feishu',
          secret: {
            source: 'exec',
            provider: 'bridge',
            id: 'app-cli_xxx',
          },
        },
      },
      secrets: {
        providers: {
          bridge: {
            source: 'exec',
            command: 'C:\\Users\\Tester\\.lark-channel\\secrets-getter.cmd',
            args: [],
          },
        },
      },
    };

    await expect(resolveAppSecret(cfg)).resolves.toBe('secret-from-keystore');
    expect(getSecretMock).toHaveBeenCalledWith('app-cli_xxx');
  });
});
