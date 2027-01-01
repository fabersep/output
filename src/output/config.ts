// Adapted from FaberSEP Atlas. See NOTICE for source revisions and changes.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Output settings. Masking follows the separate authority rules in FR-03. */
export interface OutputConfig {
  max_lines: number;
  max_bytes: number;
  /** The limit for file reads such as `cat`; the larger of this and `max_bytes` counts. */
  max_read_bytes: number;
  preview_head: number;
  preview_tail: number;
  preview_line_chars: number;
  max_logs: number;
  max_total_mb: number;
  max_capture_mb: number;
  redact_secrets: boolean;
  check_commands: string[];
}

export const PROJECT_CONFIG_FILE = '.faber-output.json';

export const DEFAULT_CHECK_COMMANDS: readonly string[] = [
  'vitest', 'jest', 'pytest', 'mocha', 'phpunit', 'rspec', 'eslint', 'tsc',
  ...['npm', 'pnpm', 'yarn'].flatMap((pm) => [`${pm} test`, `${pm} run test`, `${pm} run lint`, `${pm} run build`, `${pm} run typecheck`]),
  'cargo test', 'cargo clippy', 'cargo build', 'cargo check', 'go test', 'go vet', 'go build',
  'flutter test', 'flutter analyze', 'dart analyze', 'make test', 'make lint', 'make check',
];

const DEFAULTS: Omit<OutputConfig, 'max_capture_mb' | 'check_commands'> = {
  max_lines: 40, max_bytes: 4096, max_read_bytes: 30_000, preview_head: 5, preview_tail: 5, preview_line_chars: 200,
  max_logs: 20, max_total_mb: 20, redact_secrets: true,
};

type Rule = 'positiveInt' | 'nonNegativeInt' | 'positiveNumber' | 'boolean' | 'stringList';
const RULES: Record<keyof OutputConfig, Rule> = {
  max_lines: 'positiveInt', max_bytes: 'positiveInt', max_read_bytes: 'positiveInt', preview_head: 'nonNegativeInt', preview_tail: 'nonNegativeInt',
  preview_line_chars: 'positiveInt', max_logs: 'positiveInt', max_total_mb: 'positiveNumber',
  max_capture_mb: 'positiveNumber', redact_secrets: 'boolean', check_commands: 'stringList',
};
const EXPECTED: Record<Rule, string> = {
  positiveInt: 'a positive integer', nonNegativeInt: 'a non-negative integer', positiveNumber: 'a positive number',
  boolean: 'true or false', stringList: 'a list of non-empty command strings',
};

export class OutputConfigError extends Error {}

export type PartialConfig = Partial<OutputConfig>;

interface ResolvedOutputConfig extends OutputConfig {
  redactionSource: 'default' | 'user' | 'project' | 'cli';
  ignoredProjectRedactionDisable: boolean;
}

function validValue(rule: Rule, v: unknown): boolean {
  switch (rule) {
    case 'positiveInt': return typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
    case 'nonNegativeInt': return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
    case 'positiveNumber': return typeof v === 'number' && Number.isFinite(v) && v >= 1 / (1024 * 1024) && v <= Number.MAX_SAFE_INTEGER / (1024 * 1024);
    case 'boolean': return typeof v === 'boolean';
    case 'stringList': return Array.isArray(v) && v.every((s) => typeof s === 'string' && s.trim() !== '');
  }
}

/** Picks the known keys of one config source, failing on the first invalid value (unknown keys belong to other features). */
export function validateLayer(raw: Record<string, unknown>, source: string): PartialConfig {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(RULES) as (keyof OutputConfig)[]) {
    if (!Object.hasOwn(raw, key)) continue;
    const rule = RULES[key];
    if (!validValue(rule, raw[key])) {
      throw new OutputConfigError(`${key} must be ${EXPECTED[rule]} in ${source}.`);
    }
    out[key] = raw[key];
  }
  return out as PartialConfig;
}

function readLayer(file: string): PartialConfig {
  let fd: number;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return {};
    throw new OutputConfigError(`Cannot read settings in ${file}.`);
  }

  let raw: unknown;
  try {
    const info = fs.fstatSync(fd);
    if (!info.isFile()) throw new OutputConfigError(`Settings must be a regular file: ${file}.`);
    const buffer = Buffer.alloc(64 * 1024 + 1);
    let length = 0;
    while (length < buffer.length) {
      const bytes = fs.readSync(fd, buffer, length, buffer.length - length, null);
      if (!bytes) break;
      length += bytes;
    }
    if (length === buffer.length) throw new OutputConfigError(`Settings exceed 64 KiB in ${file}.`);
    raw = JSON.parse(buffer.toString('utf8', 0, length)) as unknown;
  } catch (error) {
    if (error instanceof OutputConfigError) throw error;
    throw new OutputConfigError(`Cannot read a JSON settings object in ${file}.`);
  } finally {
    fs.closeSync(fd);
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new OutputConfigError(`${file} must hold a JSON object.`);
  return validateLayer(raw as Record<string, unknown>, file);
}

export function globalConfigPath(userHome = process.env.FABER_USER_HOME || os.homedir()): string {
  return path.join(userHome, '.faber', 'output', 'config.json');
}

/** Config `check_commands` extend the built-ins; an entry written `!name` removes that built-in. */
function mergeCheckCommands(layers: PartialConfig[]): string[] {
  const set = new Set(DEFAULT_CHECK_COMMANDS);
  for (const entry of layers.flatMap((l) => l.check_commands ?? [])) {
    const e = entry.trim().replace(/\s+/g, ' ');
    if (e.startsWith('!')) set.delete(e.slice(1));
    else set.add(e);
  }
  return [...set];
}

/** Resolves the effective config; `projectRoot` is null when no project was found (no project config is read). */
export function loadOutputConfig(projectRoot: string | null, cli: PartialConfig = {}, userHome?: string): ResolvedOutputConfig {
  const global = readLayer(globalConfigPath(userHome));
  const project = projectRoot ? readLayer(path.join(projectRoot, PROJECT_CONFIG_FILE)) : {};
  const flags = validateLayer(cli as Record<string, unknown>, 'command-line flags');
  const layers = [global, project, flags];
  const merged = Object.assign({}, DEFAULTS, ...layers.map(({
    check_commands: _checkCommands, redact_secrets: _redactSecrets, ...rest
  }) => rest)) as OutputConfig;
  const explicitCap = layers.map((l) => l.max_capture_mb).filter((v) => v !== undefined).pop();
  if (explicitCap !== undefined && explicitCap > merged.max_total_mb) {
    throw new OutputConfigError('max_capture_mb must not be greater than max_total_mb.');
  }
  merged.max_capture_mb = explicitCap ?? Math.min(10, merged.max_total_mb);
  merged.check_commands = mergeCheckCommands(layers);
  const projectRedaction = project.redact_secrets === true ? true : undefined;
  let redactionSource: ResolvedOutputConfig['redactionSource'] = 'default';
  if (flags.redact_secrets !== undefined) redactionSource = 'cli';
  else if (projectRedaction) redactionSource = 'project';
  else if (global.redact_secrets !== undefined) redactionSource = 'user';
  return {
    ...merged,
    redact_secrets: flags.redact_secrets ?? projectRedaction ?? global.redact_secrets ?? DEFAULTS.redact_secrets,
    redactionSource,
    ignoredProjectRedactionDisable: project.redact_secrets === false,
  };
}

const RUNNER_PREFIXES = [['npx'], ['pnpm', 'exec'], ['uv', 'run'], ['python', '-m'], ['python3', '-m']];

const exeName = (token: string) => path.basename(token).replace(/\.(cmd|bat|exe)$/i, '');

function matchesEntry(argv: string[], entry: string): boolean {
  const tokens = entry.split(' ');
  if (argv.length < tokens.length || exeName(argv[0]) !== tokens[0]) return false;
  if (tokens.length === 1) return true;
  for (let i = 1; i < tokens.length; i++) {
    const last = i === tokens.length - 1;
    if (argv[i] !== tokens[i] && !(last && argv[i].startsWith(`${tokens[i]}:`))) return false;
  }
  return true;
}

/** Token-based check-command matching (FR-04): only the executable and subcommand tokens, never later arguments. */
export function isCheckCommand(argv: string[], entries: readonly string[]): boolean {
  const candidates = [argv];
  for (const prefix of RUNNER_PREFIXES) {
    if (argv.length > prefix.length && prefix.every((t, i) => (i === 0 ? exeName(argv[0]) === t : argv[i] === t))) {
      candidates.push(argv.slice(prefix.length));
    }
  }
  return candidates.some((c) => entries.some((e) => matchesEntry(c, e)));
}

const FILE_READERS = new Set(['cat', 'head', 'tail', 'nl', 'sed']);

/** The limits for one command: a file read is what the agent asked to see, so only its size counts (FR-01). */
export function limitsFor(argv: string[], config: OutputConfig): OutputConfig {
  if (!FILE_READERS.has(exeName(argv[0]))) return config;
  return { ...config, max_lines: Infinity, max_bytes: Math.max(config.max_read_bytes, config.max_bytes) };
}
