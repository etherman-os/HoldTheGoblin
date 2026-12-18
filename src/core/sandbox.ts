import {
  chmodSync, closeSync, constants, copyFileSync, fstatSync, mkdirSync, mkdtempSync,
  openSync, readdirSync, readlinkSync, realpathSync, rmSync, symlinkSync,
} from 'node:fs';
import path from 'node:path';
import { isInsidePath } from './paths.js';
import { isSensitivePath } from './risk.js';
import type { PlannedCommand } from './types.js';

const OMIT = new Set(['.git', '.hg', '.svn', '.holdthegoblin', '.ssh', '.aws', '.azure',
  '.config', '.docker', '.kube', '.gnupg', '.git-credentials', '.npmrc', '.netrc']);
const MAX_BYTES = 256 * 1024 * 1024;
const MAX_ENTRIES = 50000;

// Anchor each lookup to an open directory. Never follow a project symlink on
// the host. Relative links (e.g. npm bin shims) resolve only inside the guest.
function snapshot(root: string, target: string): void {
  let bytes = 0;
  let entries = 0;

  function copyDirectory(source: string, relative: string): void {
    const dir = openSync(source, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_DIRECTORY);
    try {
      const parent = '/proc/self/fd/' + dir;
      for (const entry of readdirSync(parent, { withFileTypes: true })) {
        if (++entries > MAX_ENTRIES) throw new Error('Sandbox input exceeds 50,000 entries.');
        const name = path.join(relative, entry.name);
        if (OMIT.has(entry.name.toLowerCase()) || isSensitivePath(name.toLowerCase())) continue;
        const from = path.join(parent, entry.name);
        const to = path.join(target, name);
        if (entry.isDirectory()) {
          mkdirSync(to, { mode: 0o700 });
          copyDirectory(from, name);
        } else if (entry.isSymbolicLink()) {
          const link = readlinkSync(from);
          if (!path.isAbsolute(link) && isInsidePath(target, path.resolve(path.dirname(to), link))) {
            symlinkSync(link, to);
          }
        } else if (entry.isFile()) {
          const fd = openSync(from, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
          try {
            const stat = fstatSync(fd);
            if (!stat.isFile() || stat.nlink !== 1) continue;
            bytes += stat.size;
            if (bytes > MAX_BYTES) throw new Error('Sandbox input exceeds 256 MiB.');
            copyFileSync('/proc/self/fd/' + fd, to, constants.COPYFILE_EXCL);
            chmodSync(to, (stat.mode & 0o111) ? 0o700 : 0o600);
          } finally {
            closeSync(fd);
          }
        }
      }
    } finally {
      closeSync(dir);
    }
  }

  copyDirectory(root, '');
}

export const sandboxEnvironment = { PATH: '/usr/bin:/bin', HOME: '/tmp', LANG: 'C.UTF-8', CI: '1' };

export async function withSandbox<T>(
  cwd: string,
  command: PlannedCommand,
  run: (wrapped: PlannedCommand) => Promise<T>,
): Promise<T> {
  if (process.platform !== 'linux') throw new Error('Sandbox requires Linux and /usr/bin/bwrap.');
  const root = realpathSync(cwd);
  if (isInsidePath(root, '/tmp')) throw new Error('Sandbox requires a project directory distinct from / and /tmp.');
  const argv = command.argv?.length ? command.argv : command.shell === false
    ? [command.command] : ['/bin/sh', '-c', command.command];
  if (!argv[0] || argv[0].startsWith('-')) throw new Error('Sandbox requires an executable name.');
  const input = mkdtempSync('/tmp/htg-input-');
  try {
    snapshot(root, input);
    // Only the filtered snapshot and system tools are mounted, both read-only.
    // The fixed bootstrap copies into private tmpfs. User argv is never interpolated.
    return await run({
      ...command,
      label: command.label + ' [bubblewrap]',
      shell: false,
      env: [],
      argv: [
        '/usr/bin/bwrap', '--unshare-all', '--unshare-user', '--disable-userns',
        '--uid', '1000', '--gid', '1000', '--new-session', '--die-with-parent', '--cap-drop', 'ALL',
        '--ro-bind', '/usr/bin', '/usr/bin', '--ro-bind', '/usr/lib', '/usr/lib',
        '--ro-bind-try', '/usr/lib64', '/usr/lib64', '--ro-bind-try', '/usr/share/nodejs', '/usr/share/nodejs',
        '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/lib', '/lib', '--symlink', 'usr/lib64', '/lib64',
        '--proc', '/proc', '--dev', '/dev', '--size', '67108864', '--tmpfs', '/tmp',
        '--ro-bind', input, '/input', '--size', '536870912', '--tmpfs', '/work', '--chdir', '/work',
        '--', '/bin/sh', '-ec', 'cp -R /input/. . && exec "$@"', 'htg', ...argv,
      ],
    });
  } finally {
    rmSync(input, { recursive: true, force: true });
  }
}
