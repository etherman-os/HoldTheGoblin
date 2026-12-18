import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { appPath } from './config.js';
import type { VerifyResult } from './types.js';

export interface WorkflowGateEvidence {
  workflows: string[];
  matched: string[];
}

const MAX_TEXT_FILE_BYTES = 512 * 1024;
const MAX_REPORT_BYTES = 5 * 1024 * 1024;
const WORKFLOW_EXTENSIONS = new Set(['.yml', '.yaml']);
const CI_GATE_PATTERNS = [
  /\bholdthegoblin\s+verify\b/,
  /\bhtg\s+verify\b/,
  /\bnpm\s+run\s+verify:self\b/,
  /\bnpm\s+run\s+release:check\b/,
  /\bnpm\s+exec\s+--\s+holdthegoblin\s+verify\b/,
  /\bnode\s+dist\/src\/cli\.js\s+verify\b/,
];

export function readLatestVerifyResult(root: string): VerifyResult | undefined {
  const runDir = appPath(root, 'runs');
  if (!isSafeDirectory(runDir)) return undefined;
  const files = readdirSync(runDir)
    .filter((entry) => /^\d{14}-[a-z0-9]{6}\.json$/.test(entry))
    .sort()
    .reverse();
  for (const entry of files) {
    const file = path.join(runDir, entry);
    if (!isSafeRegularFile(file, MAX_REPORT_BYTES)) continue;
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<VerifyResult>;
      if (typeof parsed.runId !== 'string' || typeof parsed.ok !== 'boolean' || typeof parsed.finishedAt !== 'string') continue;
      return {
        ok: parsed.ok,
        mode: parsed.mode ?? 'balanced',
        root: typeof parsed.root === 'string' ? parsed.root : root,
        runId: parsed.runId,
        startedAt: typeof parsed.startedAt === 'string' ? parsed.startedAt : parsed.finishedAt,
        finishedAt: parsed.finishedAt,
        durationMs: typeof parsed.durationMs === 'number' ? parsed.durationMs : 0,
        changedFiles: Array.isArray(parsed.changedFiles) ? parsed.changedFiles : [],
        detections: parsed.detections ?? { root, kinds: ['unknown'], testCommands: [], securityCommands: [], warnings: [] },
        commandResults: Array.isArray(parsed.commandResults) ? parsed.commandResults : [],
        checks: Array.isArray(parsed.checks) ? parsed.checks : [],
        findings: Array.isArray(parsed.findings) ? parsed.findings : [],
        edgeCases: Array.isArray(parsed.edgeCases) ? parsed.edgeCases : [],
        reportPath: parsed.reportPath,
        markdownReportPath: parsed.markdownReportPath,
        jsonReportPath: parsed.jsonReportPath ?? file,
        htmlReportPath: parsed.htmlReportPath,
      };
    } catch {
      continue;
    }
  }
  return undefined;
}

// Static evidence of the hook configuration only. Never execute a project's settings.
export function hasClaudePreToolHook(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const settings = JSON.parse(raw);
    const groups = settings?.hooks?.PreToolUse;
    if (settings?.disableAllHooks || !Array.isArray(groups)) return false;
    return groups.some((group) => Array.isArray(group?.hooks) &&
      group.hooks.some((hook: unknown) => {
        if (!hook || typeof hook !== 'object') return false;
        const entry = hook as Record<string, unknown>;
        return entry.type === 'command' && entry.async !== true &&
          typeof entry.command === 'string' &&
          /^(?:node\s+(?:"[^"]+"|'[^']+'|\S+)|holdthegoblin|htg)\s+hook\s+claude(?:\s*\|\|\s*exit\s+2)?$/.test(entry.command.trim());
      }));
  } catch {
    return false;
  }
}

export function findWorkflowGateEvidence(root: string): WorkflowGateEvidence {
  const workflows = listWorkflowFiles(root);
  const matched: string[] = [];
  for (const workflow of workflows) {
    const content = readSmallTextFile(path.join(root, workflow));
    if (content && CI_GATE_PATTERNS.some((pattern) => pattern.test(content))) matched.push(workflow);
  }
  return { workflows, matched };
}

function listWorkflowFiles(root: string): string[] {
  const dir = path.join(root, '.github', 'workflows');
  if (!isSafeDirectory(dir)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !WORKFLOW_EXTENSIONS.has(path.extname(entry.name))) continue;
    const file = path.join(dir, entry.name);
    if (!isSafeRegularFile(file, MAX_TEXT_FILE_BYTES)) continue;
    files.push(relativeToRoot(root, file));
  }
  return files.sort();
}

export function fileContains(file: string, needle: string): boolean {
  return readSmallTextFile(file)?.includes(needle) ?? false;
}

export function readSmallTextFile(file: string): string | undefined {
  if (!isSafeRegularFile(file, MAX_TEXT_FILE_BYTES)) return undefined;
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

function isSafeDirectory(dir: string): boolean {
  try {
    const stat = lstatSync(dir);
    return stat.isDirectory() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function isSafeRegularFile(file: string, maxBytes: number): boolean {
  try {
    const stat = lstatSync(file);
    return stat.isFile() && !stat.isSymbolicLink() && stat.size <= maxBytes;
  } catch {
    return false;
  }
}

export function relativeToRoot(root: string, file: string): string {
  const absolute = path.isAbsolute(file) ? file : path.join(root, file);
  return path.relative(root, absolute).replace(/[\\/]+/g, '/');
}
