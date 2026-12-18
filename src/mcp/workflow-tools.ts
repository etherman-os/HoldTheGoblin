import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { rootSchema, type ResolveServerRoot } from './context.js';
import { runDeployPlan } from '../core/deploy.js';
import { exportObservability } from '../core/observability.js';
import { generateTests } from '../core/testgen.js';
import { listModelProviders } from '../core/llm.js';

export function registerWorkflowTools(server: McpServer, resolveServerRoot: ResolveServerRoot): void {
  server.registerTool(
    'deploy_run',
    {
      title: 'Run a guarded deploy plan',
      description: 'Run verification, shadow/canary commands, health checks, and rollback from a deploy plan.',
      inputSchema: {
        ...rootSchema,
        planPath: z.string().describe('Path to holdthegoblin.deploy.json.'),
        dryRun: z.boolean().optional().describe('When true, list phases without running commands.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
    },
    async ({ root, planPath, dryRun }) => {
      const projectRoot = await resolveServerRoot(root);
      const result = await runDeployPlan({ root: projectRoot, planPath, dryRun });
      return {
        isError: !result.ok,
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    'observability_export',
    {
      title: 'Export verification evidence to observability payloads',
      description: 'Write Langfuse and/or AgentOps-compatible payloads for the latest verification run.',
      inputSchema: {
        ...rootSchema,
        provider: z.enum(['langfuse', 'agentops', 'all']).optional().describe('Provider to export. Defaults to all.'),
        run: z.string().optional().describe('Optional run JSON path, relative to root unless absolute.'),
        send: z.boolean().optional().describe('When true, send to configured provider endpoints. Defaults to false.'),
        sendTimeoutMs: z.number().int().positive().optional().describe('Send timeout in milliseconds.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    async ({ root, provider, run, send, sendTimeoutMs }) => {
      const projectRoot = await resolveServerRoot(root);
      const result = await exportObservability({ root: projectRoot, provider: provider ?? 'all', run, send, sendTimeoutMs });
      return {
        isError: !result.every((item) => item.ok),
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    'tests_generate',
    {
      title: 'Generate a focused test plan',
      description: 'Generate deterministic or LLM-assisted test suggestions from risky changed code paths.',
      inputSchema: {
        ...rootSchema,
        provider: z.enum(['deterministic', 'ollama', 'ollama-cloud', 'openai-compatible', 'openai', 'groq', 'openrouter', 'anthropic', 'minimax', 'zai', 'kimi', 'deepseek']).optional().describe('Generation provider. Defaults to deterministic.'),
        model: z.string().optional().describe('Model id for LLM providers.'),
        baseUrl: z.string().optional().describe('Optional provider base URL override.'),
        timeoutMs: z.number().int().positive().optional().describe('Provider timeout in milliseconds.'),
        output: z.string().optional().describe('Output markdown path.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    async ({ root, provider, model, baseUrl, timeoutMs, output }) => {
      const projectRoot = await resolveServerRoot(root);
      const result = await generateTests({ root: projectRoot, provider: provider ?? 'deterministic', model, baseUrl, timeoutMs, output });
      return {
        isError: !result.ok,
        content: [{ type: 'text', text: JSON.stringify({ ...result, content: undefined }, null, 2) }],
      };
    }
  );

  server.registerTool(
    'models_providers',
    {
      title: 'List supported model providers',
      description: 'List external subscription and local model providers supported by HoldTheGoblin test generation.',
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async () => ({
      content: [{ type: 'text', text: JSON.stringify(listModelProviders(), null, 2) }],
    })
  );
}
