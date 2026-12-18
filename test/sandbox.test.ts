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
  const guest = sandbox(cwd, 'node', '-e', [
    "const fs = require('node:fs'), assert = require('node:assert/strict');",
    "assert.equal(fs.readFileSync('internal-link', 'utf8'), 'original');",
    "assert.equal(process.env.HTG_TEST_SENTINEL, undefined);",
    "assert.equal(process.env.HOME, '/tmp');",
    "assert.equal(process.getuid(), 1000);",
    "assert.equal(fs.existsSync('.env.fixture'), false);",
    "assert.equal(fs.existsSync('external-link'), false);",
    "assert.equal(fs.existsSync(process.argv[1]), false);",
    "assert.throws(() => fs.writeFileSync('/input/input', 'changed'));",
    "assert.ok(Object.values(require('node:os').networkInterfaces()).flat().every(i => i.internal));",
    "console.log(process.argv[2]);",
  ].join('\n'), outside, 'literal; echo no');
  assert.equal(guest.status, 0, guest.stderr);
  assert.equal(guest.stdout.trim(), 'literal; echo no');
  assert.equal(sandbox(cwd, '/bin/sh', '-c', 'exit 19').status, 19);

  writeFileSync(path.join(cwd, 'package.json'), JSON.stringify({ scripts: { test: 'echo changed > input' } }));
  const verification = await verify({ root: cwd, sandboxTests: true, includeSecurity: false, writeReport: false });
  assert.equal(verification.ok, true, verification.commandResults[0]?.stderr);
  assert.match(verification.commandResults[0].label, /bubblewrap/);
  assert.equal(readFileSync(path.join(cwd, 'input'), 'utf8'), 'original');
  const timed = await runShell({
    command: 'sleep 5', id: 'slow', label: 'slow', kind: 'doctor', required: true, reason: 'fixture',
  }, { cwd, sandbox: true, timeoutMs: 200, retries: 0 });
  assert.equal(timed.timedOut, true);
});
