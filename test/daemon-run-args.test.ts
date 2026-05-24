import { describe, expect, it } from 'vitest';
import { buildPlist } from '../src/daemon/launchd';
import { buildLauncherCmd } from '../src/daemon/schtasks';
import { buildUnit } from '../src/daemon/systemd';

const baseInputs = {
  nodePath: '/usr/local/bin/node',
  bridgeEntryPath: '/opt/lark-channel-bridge/cli.js',
  envPath: '/usr/local/bin:/usr/bin',
};

describe('daemon run arguments', () => {
  it('keeps existing daemon commands unchanged by default', () => {
    expect(buildPlist(baseInputs)).toContain('<string>run</string>');
    expect(buildPlist(baseInputs)).not.toContain('--agent');

    expect(buildUnit(baseInputs)).toContain('" run\n');
    expect(buildUnit(baseInputs)).not.toContain('--agent');

    expect(buildLauncherCmd(baseInputs)).toContain('" run >>');
    expect(buildLauncherCmd(baseInputs)).not.toContain('--agent');
  });

  it('persists selected agent arguments into daemon launch commands', () => {
    const runArgs = ['--agent', 'codex'];

    const plist = buildPlist({ ...baseInputs, runArgs });
    expect(plist).toContain('<string>run</string>');
    expect(plist).toContain('<string>--agent</string>');
    expect(plist).toContain('<string>codex</string>');

    const unit = buildUnit({ ...baseInputs, runArgs });
    expect(unit).toContain('" run "--agent" "codex"');

    const cmd = buildLauncherCmd({ ...baseInputs, runArgs });
    expect(cmd).toContain('" run "--agent" "codex" >>');
  });
});
