import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { rootSchema, type ResolveServerRoot } from './context.js';
import { auditPolicyDecision, evaluatePolicyEventPreflight, evaluateToolCallPreflight } from '../core/preflight.js';
import { readEvents } from '../core/events.js';

export function registerPolicyTools(server: McpServer, resolveServerRoot: ResolveServerRoot): void {
  server.registerTool(
    'policy_evaluate',
    {
      title: 'Evaluate a normalized HoldTheGoblin policy event',
      description: 'Evaluate a normalized shell/file/tool policy event and return a structured allow, ask, or deny decision. The redacted event and decision are audited locally.',
      inputSchema: {
        ...rootSchema,
        host: z.enum(['claude-code', 'cli', 'mcp', 'unknown']).optional().describe('Calling host. Defaults to unknown.'),
        cwd: z.string().optional().describe('Working directory associated with the action.'),
        actionType: z.enum(['shell_command', 'file_read', 'file_write', 'tool_call']).describe('Normalized policy action type.'),
        toolName: z.string().optional().describe('Optional host tool name such as Bash, Read, Write, or an MCP tool name.'),
        action: z.record(z.string(), z.unknown()).optional().describe('Normalized action data. Use command for shell_command and path for file_read/file_write.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    async ({ root, host, cwd, actionType, toolName, action }) => {
      const projectRoot = await resolveServerRoot(root);
      const result = evaluatePolicyEventPreflight({
        host: host ?? 'mcp',
        cwd: cwd ?? projectRoot,
        actionType,
        toolName,
        action,
      });
      auditPolicyDecision(projectRoot, result);
      return {
        isError: result.decision.decision !== 'allow',
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    'risk_assess',
    {
      title: 'Assess HoldTheGoblin tool-call risk',
      description: 'Evaluate a proposed shell command or tool path against HoldTheGoblin risk rules. This is advisory unless the host agent enforces the decision.',
      inputSchema: {
        ...rootSchema,
        toolName: z.string().optional().describe('Tool name such as Bash, Read, Grep, Write, or LS. Defaults to Bash when command is set, otherwise Read.'),
        command: z.string().optional().describe('Shell command to assess.'),
        path: z.string().optional().describe('Path to assess for sensitive local credential exposure.'),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ root, toolName, command, path }) => {
      if (!command && !path) {
        return {
          isError: true,
          content: [{ type: 'text', text: 'risk_assess requires command or path.' }],
        };
      }
      const projectRoot = await resolveServerRoot(root);
      const resolvedTool = toolName ?? (command ? 'Bash' : 'Read');
      const preflight = evaluateToolCallPreflight({
        host: 'mcp',
        root: projectRoot,
        cwd: projectRoot,
        toolName: resolvedTool,
        toolInput: command ? { command } : { path },
      });
      auditPolicyDecision(projectRoot, preflight);
      const result = preflight.decision;
      return {
        isError: result.decision !== 'allow',
        content: [{ type: 'text', text: JSON.stringify({ toolName: resolvedTool, decision: result.decision, reason: result.reason }, null, 2) }],
      };
    }
  );

  server.registerTool(
    'events',
    {
      title: 'Read HoldTheGoblin event log',
      description: 'Read recent HoldTheGoblin events from the local project.',
      inputSchema: {
        ...rootSchema,
        limit: z.number().int().positive().max(100).optional().describe('Maximum events to return. Defaults to 20.'),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ root, limit }) => {
      const projectRoot = await resolveServerRoot(root);
      return {
        content: [{ type: 'text', text: JSON.stringify(readEvents(projectRoot, limit ?? 20), null, 2) }],
      };
    }
  );
}
