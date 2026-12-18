export interface ParsedArgs {
  command?: string;
  subcommand?: string;
  flags: Record<string, string | boolean>;
  rest: string[];
  repeatedFlags: Record<string, string[]>;
}

export function parseArgs(argv: string[]): ParsedArgs {
  const [command, maybeSubcommand, ...tail] = argv;
  const hasSubcommand = commandAcceptsSubcommand(command) && maybeSubcommand && !maybeSubcommand.startsWith('-');
  const rest = hasSubcommand ? tail : maybeSubcommand ? [maybeSubcommand, ...tail] : [];
  const flags: Record<string, string | boolean> = Object.create(null);
  const repeatedFlags: Record<string, string[]> = Object.create(null);
  const record = (key: string, value: string | boolean): void => {
    flags[key] = value;
    if (typeof value === 'string') (repeatedFlags[key] ??= []).push(value);
  };
  const positional: string[] = [];

  for (let i = 0; i < rest.length; i += 1) {
    const item = rest[i];
    if (!item.startsWith('--')) {
      positional.push(item);
      continue;
    }
    const keyValue = item.slice(2);
    const eq = keyValue.indexOf('=');
    if (eq >= 0) {
      const key = keyValue.slice(0, eq);
      const value = keyValue.slice(eq + 1);
      record(key, BOOLEAN_FLAGS.has(key) ? parseBooleanValue(value, key) : value);
      continue;
    }
    if (BOOLEAN_FLAGS.has(keyValue)) {
      const next = rest[i + 1];
      if (next === 'true' || next === 'false') {
        record(keyValue, next === 'true');
        i += 1;
      } else {
        record(keyValue, true);
      }
      continue;
    }
    const next = rest[i + 1];
    if (next && !next.startsWith('--')) {
      record(keyValue, next);
      i += 1;
    } else {
      record(keyValue, true);
    }
  }

  return { command, subcommand: hasSubcommand ? maybeSubcommand : undefined, flags, rest: positional, repeatedFlags };
}

export function stringFlag(args: ParsedArgs, key: string): string | undefined {
  const value = args.flags[key];
  return typeof value === 'string' ? value : undefined;
}

export function numberFlag(args: ParsedArgs, key: string): number | undefined {
  const value = stringFlag(args, key);
  if (value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function booleanFlag(args: ParsedArgs, key: string): boolean {
  return args.flags[key] === true;
}

export function collectFlags(args: ParsedArgs, key: string): string[] {
  return [...(args.repeatedFlags[key] ?? [])];
}

function commandAcceptsSubcommand(command: string | undefined): boolean {
  return new Set(['hook', 'checkpoint', 'handoff', 'risk', 'config', 'deploy', 'observability', 'tests', 'models']).has(command ?? '');
}

const BOOLEAN_FLAGS = new Set(['sandbox-tests', 'delete-new', 'dry-run', 'send', 'help', 'h', 'allow-dangerous', 'github-step-summary', 'github-annotations', 'verify']);

function parseBooleanValue(value: string, key: string): boolean {
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`--${key} expects true or false.`);
}
