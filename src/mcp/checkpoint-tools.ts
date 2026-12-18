import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { rootSchema, type ResolveServerRoot } from './context.js';
import { createCheckpoint, listCheckpoints, rollbackCheckpoint } from '../core/checkpoint.js';
import { validateHandoffFiles } from '../core/handoff.js';
import { resolveExistingInsideProject } from '../core/paths.js';

export function registerCheckpointTools(server: McpServer, resolveServerRoot: ResolveServerRoot): void {
  server.registerTool(
    'checkpoint_create',
    {
      title: 'Create a local checkpoint',
      description: 'Snapshot project files before risky agent work.',
      inputSchema: {
        ...rootSchema,
        note: z.string().optional().describe('Optional checkpoint note.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    async ({ root, note }) => {
      const projectRoot = await resolveServerRoot(root);
      const checkpoint = await createCheckpoint(projectRoot, note);
      return {
        content: [{ type: 'text', text: JSON.stringify(checkpoint, null, 2) }],
      };
    }
  );

  server.registerTool(
    'checkpoint_list',
    {
      title: 'List local checkpoints',
      description: 'List HoldTheGoblin checkpoints for the project.',
      inputSchema: rootSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ root }) => {
      const projectRoot = await resolveServerRoot(root);
      return {
        content: [{ type: 'text', text: JSON.stringify(listCheckpoints(projectRoot), null, 2) }],
      };
    }
  );

  server.registerTool(
    'checkpoint_rollback',
    {
      title: 'Rollback to a checkpoint',
      description: 'Restore files from a HoldTheGoblin checkpoint. This mutates the working tree.',
      inputSchema: {
        ...rootSchema,
        id: z.string().optional().describe('Checkpoint id or latest. Defaults to latest.'),
        deleteNew: z.boolean().optional().describe('Delete files created after the checkpoint. Defaults to false.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
    },
    async ({ root, id, deleteNew }) => {
      const projectRoot = await resolveServerRoot(root);
      const checkpoint = rollbackCheckpoint(projectRoot, id ?? 'latest', deleteNew === true);
      return {
        content: [{ type: 'text', text: JSON.stringify(checkpoint, null, 2) }],
      };
    }
  );

  server.registerTool(
    'handoff_validate',
    {
      title: 'Validate a multi-agent handoff payload',
      description: 'Validate a JSON payload against a JSON schema file.',
      inputSchema: {
        ...rootSchema,
        schema: z.string().describe('Path to the JSON schema file.'),
        input: z.string().describe('Path to the JSON payload file.'),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ root, schema, input }) => {
      const projectRoot = await resolveServerRoot(root);
      const result = validateHandoffFiles(resolveExistingInsideProject(projectRoot, schema), resolveExistingInsideProject(projectRoot, input));
      return {
        isError: !result.ok,
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );
}
