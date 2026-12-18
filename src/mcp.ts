import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { readPackageVersion } from './core/package.js';
import { createRootResolver } from './mcp/context.js';
import { runMcpHttpServer as runHttp, type McpHttpOptions } from './mcp/http.js';
import { registerProjectTools } from './mcp/project-tools.js';
import { registerCheckpointTools } from './mcp/checkpoint-tools.js';
import { registerPolicyTools } from './mcp/policy-tools.js';
import { registerWorkflowTools } from './mcp/workflow-tools.js';

export interface McpServerOptions {
  root?: string;
}

export async function runMcpServer(options: McpServerOptions = {}): Promise<void> {
  const server = createMcpServer(options);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

export async function runMcpHttpServer(options: McpHttpOptions): Promise<void> {
  await runHttp(options, createMcpServer);
}

export function createMcpServer(options: McpServerOptions = {}): McpServer {
  const server = new McpServer({
    name: 'holdthegoblin',
    version: readPackageVersion(),
  });
  const resolveServerRoot = createRootResolver(options.root);
  registerProjectTools(server, resolveServerRoot);
  registerCheckpointTools(server, resolveServerRoot);
  registerPolicyTools(server, resolveServerRoot);
  registerWorkflowTools(server, resolveServerRoot);
  return server;
}
