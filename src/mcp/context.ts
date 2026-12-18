import { realpathSync } from 'node:fs';
import { z } from 'zod';
import { findGitRoot } from '../core/git.js';
import { isInsidePath } from '../core/paths.js';

export const rootSchema = {
  root: z.string().optional().describe('Project directory. Defaults to the current working directory.'),
};

export type ResolveServerRoot = (root?: string) => Promise<string>;

export function createRootResolver(launchRoot?: string): ResolveServerRoot {
  const boundary = launchRoot === undefined ? undefined : realpathSync(launchRoot);
  return async (root) => {
    const requested = root ?? launchRoot ?? process.cwd();
    if (boundary === undefined) return findGitRoot(requested);

    // Resolve physical paths before invoking git; a symlink must not escape the boundary.
    const realRequested = realpathSync(requested);
    if (!isInsidePath(boundary, realRequested)) {
      throw new Error('MCP root escapes server root.');
    }
    const projectRoot = realpathSync(await findGitRoot(realRequested));
    if (!isInsidePath(boundary, projectRoot)) {
      throw new Error('MCP root escapes server root.');
    }
    return projectRoot;
  };
}
