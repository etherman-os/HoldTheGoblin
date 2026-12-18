import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

// Execute the exact pre-release check in a temporary directory with a fake tag API.
// No network, repository credentials, publication commands or real archives are used.
test('release preflight rejects changed bytes, invalid versions and moved tags', { skip: process.platform === 'win32' }, (t) => {
  const yaml = readFileSync('.github/workflows/publish.yml', 'utf8');
  const check = yaml.split('name: Verify SHA-256 and tag identity before releasing')[1]
    .split('run: |\n')[1].split('\n      - name:')[0];
  const object = 'b'.repeat(40);
  const archive = 'fixture payload';
  const digest = createHash('sha256').update(archive).digest('hex');
  for (const [bytes, tag, ref, ok] of [
    [archive, 'v0.1.3', object, true],
    [archive + '!', 'v0.1.3', object, false],
    [archive, 'v0.1.3', 'a'.repeat(40), false],
    [archive, 'invalid', object, false],
  ] as const) {
    const cwd = mkdtempSync(path.join(tmpdir(), 'htg-release-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    writeFileSync(path.join(cwd, 'holdthegoblin.tgz'), bytes);
    const result = spawnSync('bash', ['-c', 'gh() { echo "$FIXTURE_REF"; }\n' + check], {
      cwd, encoding: 'utf8',
      env: {
        PATH: process.env.PATH, GH_REPO: 'test/fixture', GITHUB_ENV: path.join(cwd, 'out'),
        EXPECTED: digest, TAG_OBJECT: object, RELEASE_TAG: tag, FIXTURE_REF: ref,
      },
    });
    assert.equal(result.status === 0, ok, result.stderr);
    assert.equal(existsSync(path.join(cwd, 'holdthegoblin-0.1.3.tgz')), ok);
    if (ok) assert.deepEqual(readFileSync(path.join(cwd, 'out'), 'utf8').trim().split('='), ['PACKAGE_FILE', 'holdthegoblin-0.1.3.tgz']);
  }
});
