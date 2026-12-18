import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { rootSchema, type ResolveServerRoot } from './context.js';
import { CONFIG_JSON_SCHEMA, loadConfig, validateProjectConfig } from '../core/config.js';
import { verify } from '../core/verify.js';
import { assessReadiness, renderReadinessText } from '../core/readiness.js';
import { detectProject } from '../core/detect.js';
import { renderHtmlReport, renderMarkdownReport, renderTextSummary } from '../core/output.js';

export function registerProjectTools(server: McpServer, resolveServerRoot: ResolveServerRoot): void {
  server.registerTool(
    'config_validate',
    {
      title: 'Validate HoldTheGoblin configuration',
      description: 'Validate .holdthegoblin/config.json against the documented schema.',
      inputSchema: rootSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ root }) => {
      const projectRoot = await resolveServerRoot(root);
      const result = validateProjectConfig(projectRoot);
      return {
        isError: !result.ok,
        content: [{ type: 'text', text: JSON.stringify({ ...result, schema: CONFIG_JSON_SCHEMA }, null, 2) }],
      };
    }
  );

  server.registerTool(
    'verify',
    {
      title: 'Run HoldTheGoblin verification',
      description: 'Run tests, security checks, edge-case detection, and evidence report generation for a project.',
      inputSchema: {
        ...rootSchema,
        format: z.enum(['text', 'json', 'markdown', 'html']).optional().describe('Response format. Defaults to text. HTML is returned as text content; reports are still written under .holdthegoblin/.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    async ({ root, format }) => {
      const projectRoot = await resolveServerRoot(root);
      const result = await verify({ root: projectRoot });
      const text = format === 'json'
        ? JSON.stringify(result, null, 2)
        : format === 'markdown'
          ? renderMarkdownReport(result)
          : format === 'html'
            ? renderHtmlReport(result)
            : renderTextSummary(result);
      return {
        isError: !result.ok,
        content: [{ type: 'text', text }],
      };
    }
  );

  server.registerTool(
    'readiness',
    {
      title: 'Score HoldTheGoblin project readiness',
      description: 'Score local guard coverage, CI gates, scanner availability, policy posture, evidence hygiene, and latest verification evidence. When runVerify is true, verification runs first and writes reports.',
      inputSchema: {
        ...rootSchema,
        format: z.enum(['text', 'json']).optional().describe('Response format. Defaults to text.'),
        runVerify: z.boolean().optional().describe('Run holdthegoblin verification before scoring. Defaults to false.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    async ({ root, format, runVerify }) => {
      const projectRoot = await resolveServerRoot(root);
      const result = await assessReadiness({ root: projectRoot, runVerify: runVerify === true });
      return {
        isError: result.status === 'at-risk',
        content: [{ type: 'text', text: format === 'json' ? JSON.stringify(result, null, 2) : renderReadinessText(result) }],
      };
    }
  );

  server.registerTool(
    'doctor',
    {
      title: 'Inspect HoldTheGoblin project setup',
      description: 'Detect project type, planned verification commands, and scanner configuration.',
      inputSchema: rootSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ root }) => {
      const projectRoot = await resolveServerRoot(root);
      const config = loadConfig(projectRoot);
      const detection = detectProject(projectRoot, config);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            root: projectRoot,
            mode: config.mode,
            kinds: detection.kinds,
            testCommands: detection.testCommands,
            securityCommands: detection.securityCommands,
            warnings: detection.warnings,
          }, null, 2),
        }],
      };
    }
  );
}
