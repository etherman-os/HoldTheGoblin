import { timingSafeEqual } from 'node:crypto';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import { isMcpLoopbackHost } from './binding.js';

export interface McpHttpOptions {
  host: string;
  port: number;
  allowedHosts?: string[];
  authToken?: string;
  root?: string;
}

export async function runMcpHttpServer(options: McpHttpOptions, createMcpServer: (options: { root?: string }) => McpServer): Promise<void> {
  if (!isMcpLoopbackHost(options.host) && !options.authToken) {
    throw new Error('mcp-http requires --auth-token or HOLDTHEGOBLIN_MCP_HTTP_TOKEN when binding outside loopback.');
  }
  if (!isMcpLoopbackHost(options.host) && (!options.allowedHosts || options.allowedHosts.length === 0)) {
    throw new Error('mcp-http requires at least one --allowed-host when binding outside loopback.');
  }
  if (!isMcpLoopbackHost(options.host) && options.authToken && options.authToken.length < 16) {
    throw new Error('mcp-http auth token must be at least 16 characters when binding outside loopback.');
  }
  const app = createMcpExpressApp({
    host: options.host,
    allowedHosts: options.allowedHosts && options.allowedHosts.length > 0 ? options.allowedHosts : undefined,
  });
  app.use('/mcp', (req: any, res: any, next: any) => {
    if (!options.authToken) return next();
    if (bearerTokenMatches(req.headers.authorization, options.authToken)) return next();
    return res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'Unauthorized.' }, id: null });
  });
  app.post('/mcp', async (req: any, res: any) => {
    const server = createMcpServer({ root: options.root });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    const cleanup = () => {
      void transport.close();
      void server.close();
    };
    res.on('close', cleanup);
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: error instanceof Error ? error.message : 'Internal server error' },
          id: null,
        });
      }
      cleanup();
    }
  });
  app.get('/mcp', (_req: any, res: any) => {
    res.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
  });
  app.delete('/mcp', (_req: any, res: any) => {
    res.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
  });

  await new Promise<void>((resolve, reject) => {
    const listener = app.listen(options.port, options.host, (error?: Error) => {
      if (error) reject(error);
      else {
        process.stderr.write(`HoldTheGoblin MCP HTTP listening on http://${options.host}:${options.port}/mcp\n`);
        resolve();
      }
    });
    listener.on('error', reject);
  });
}

function bearerTokenMatches(header: unknown, expectedToken: string): boolean {
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return false;
  const actual = Buffer.from(header.slice('Bearer '.length));
  const expected = Buffer.from(expectedToken);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
