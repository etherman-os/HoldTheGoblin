import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { runShell } from '../src/core/runner.js';
import { verify } from '../src/core/verify.js';

const cli = path.resolve('dist/src/cli.js');

function fixture(t: TestContext): string {
  const root = mkdtempSync(path.join(tmpdir(), 'htg-sandbox-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = path.join(root, 'project');
  mkdirSync(cwd);
  return cwd;
}

function sandbox(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, [cli, 'sandbox', '--', ...args], {
    cwd, encoding: 'utf8', timeout: 15000, env: { ...process.env, HTG_TEST_SENTINEL: 'outside' },
  });
}

test('sandbox requires an explicit separator and a program', (t) => {
  const cwd = fixture(t);
  for (const args of [['sandbox'], ['sandbox', '--'], ['sandbox', 'node'], ['verify', '--sandbox']]) {
    const invocation = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });
    assert.equal(invocation.status, 1);
    assert.match(invocation.stderr, /sandbox --/);
  }
});

test('sandbox isolates writes, network, host paths and environment or refuses execution', async (t) => {
  const cwd = fixture(t);
  const outside = path.join(cwd, '..', 'host-marker');
  writeFileSync(outside, 'outside');
  writeFileSync(path.join(cwd, 'input'), 'original');
  writeFileSync(path.join(cwd, '.env.fixture'), 'fake');
  if (process.platform === 'linux') {
    symlinkSync(outside, path.join(cwd, 'external-link'));
    symlinkSync('input', path.join(cwd, 'internal-link'));
  }
  const probe = sandbox(cwd, '/bin/sh', '-c', 'echo changed > input && pwd');
  assert.equal(readFileSync(path.join(cwd, 'input'), 'utf8'), 'original');
  if (probe.status !== 0) {
    assert.equal(process.env.HTG_REQUIRE_SANDBOX, undefined, probe.stderr);
    assert.match(probe.stderr, /bwrap|Sandbox requires Linux/);
    t.diagnostic('Backend unavailable. Refusal verified. Live isolation checks require HTG_REQUIRE_SANDBOX=1 on a supported host.');
    return;
  }
  assert.equal(probe.stdout.trim(), '/work');
  // The host's Node may be under a private tool cache outside the guest.
  // Exercise the boundary with system tools only.
  const guest = sandbox(cwd, '/bin/sh', '-ec', [
    'test "$(cat internal-link)" = original',
    'test -z "$HTG_TEST_SENTINEL"',
    'test "$HOME" = /tmp',
    'test "$(id -u)" = 1000',
    'test ! -e .env.fixture',
    'test ! -L external-link',
    'test ! -e "$1"',
    'if echo changed > /input/input; then exit 90; fi',
    'test "$(tail -n +3 /proc/net/dev | cut -d: -f1 | tr -d "[:space:]")" = lo',
    'echo "$2"',
  ].join('\n'), 'check', outside, 'literal; echo no');
  assert.equal(guest.status, 0, guest.stderr);
  assert.equal(guest.stdout.trim(), 'literal; echo no');
  assert.equal(sandbox(cwd, '/bin/sh', '-c', 'exit 19').status, 19);

  mkdirSync(path.join(cwd, '.holdthegoblin'));
  writeFileSync(path.join(cwd, '.holdthegoblin', 'config.json'), JSON.stringify({
    commands: { unknown: ['echo changed > input'] },
  }));
  const verification = await verify({ root: cwd, sandboxTests: true, includeSecurity: false, writeReport: false });
  assert.equal(verification.ok, true, verification.commandResults[0]?.stderr);
  assert.match(verification.commandResults[0].label, /bubblewrap/);
  assert.equal(readFileSync(path.join(cwd, 'input'), 'utf8'), 'original');
  const timed = await runShell({
    command: 'sleep 5', id: 'slow', label: 'slow', kind: 'doctor', required: true, reason: 'fixture',
  }, { cwd, sandbox: true, timeoutMs: 200, retries: 0 });
  assert.equal(timed.timedOut, true);
});
