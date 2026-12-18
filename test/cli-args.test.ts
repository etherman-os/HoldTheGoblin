import assert from 'node:assert/strict';
import test from 'node:test';
import { booleanFlag, collectFlags, parseArgs, stringFlag } from '../src/cli/args.js';

test('repeated value flags are parsed from the supplied argv in order', () => {
  const args = parseArgs(['mcp-http', '--allowed-host', 'first.example', '--allowed-host=second.example']);
  assert.deepEqual(collectFlags(args, 'allowed-host'), ['first.example', 'second.example']);
  assert.equal(stringFlag(args, 'allowed-host'), 'second.example');
  assert.deepEqual(collectFlags(parseArgs(['mcp-http']), 'allowed-host'), []);
});

test('a missing repeated flag value does not consume the next flag', () => {
  const args = parseArgs(['mcp-http', '--allowed-host', '--port', '3333']);
  assert.deepEqual(collectFlags(args, 'allowed-host'), []);
  assert.equal(stringFlag(args, 'port'), '3333');
});

test('boolean flags preserve positional arguments and explicit false', () => {
  const args = parseArgs(['checkpoint', 'rollback', '--delete-new', 'checkpoint-id', '--dry-run=false']);
  assert.equal(args.subcommand, 'rollback');
  assert.deepEqual(args.rest, ['checkpoint-id']);
  assert.equal(booleanFlag(args, 'delete-new'), true);
  assert.equal(booleanFlag(args, 'dry-run'), false);
  assert.throws(() => parseArgs(['verify', '--verify=maybe']), /expects true or false/);
});

test('flag lookup ignores inherited object properties', () => {
  const args = parseArgs(['verify']);
  assert.equal(stringFlag(args, 'constructor'), undefined);
  assert.deepEqual(collectFlags(args, '__proto__'), []);
});
