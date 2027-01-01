import os from 'node:os';
import { loadOutputConfig, OutputConfigError, type PartialConfig } from './config.js';
import { outputProjectRoot } from './projectRoot.js';
import { runCommand, type RunMode } from './run.js';

export const RUN_USAGE = 'Usage: faber-output run [--mode auto|check|general] [--no-redact]\n'
  + '       [--max-lines <n>] [--max-bytes <n>] [--max-read-bytes <n>]\n'
  + '       [--preview-head <n>] [--preview-tail <n>] [--preview-line-chars <n>]\n'
  + '       [--max-logs <n>] [--max-total-mb <n>] [--max-capture-mb <n>] -- <command> [args...]';

const NUMBER_FLAGS = new Map<string, keyof PartialConfig>([
  ['max-lines', 'max_lines'], ['max-bytes', 'max_bytes'], ['max-read-bytes', 'max_read_bytes'],
  ['preview-head', 'preview_head'], ['preview-tail', 'preview_tail'], ['preview-line-chars', 'preview_line_chars'],
  ['max-logs', 'max_logs'], ['max-total-mb', 'max_total_mb'], ['max-capture-mb', 'max_capture_mb'],
]);

function parseOptions(options: string[]): { mode: RunMode; flags: PartialConfig } {
  let mode: RunMode = 'auto';
  const flags: Record<string, unknown> = {};
  for (let i = 0; i < options.length; i++) {
    const option = options[i];
    if (option === '--no-redact') {
      flags.redact_secrets = false;
      continue;
    }
    const [, name, inline] = /^--([^=]+)(?:=(.*))?$/.exec(option) ?? [];
    const key = NUMBER_FLAGS.get(name);
    if (name !== 'mode' && !key) throw new OutputConfigError('Unknown run option.');
    const value = inline ?? options[++i];
    if (name === 'mode') {
      if (value !== 'auto' && value !== 'check' && value !== 'general') {
        throw new OutputConfigError('--mode must be auto, check, or general.');
      }
      mode = value;
    } else if (key) {
      flags[key] = value?.trim() ? Number(value) : NaN;
    }
  }
  return { mode, flags };
}

export async function runCli(args: string[]): Promise<number> {
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
    console.log(RUN_USAGE);
    return 0;
  }
  const separator = args.indexOf('--');
  const command = separator < 0 ? undefined : args[separator + 1];
  if (!command) {
    console.error(RUN_USAGE);
    return 2;
  }
  try {
    const { mode, flags } = parseOptions(args.slice(0, separator));
    const home = process.env.FABER_USER_HOME || os.homedir();
    const root = outputProjectRoot(process.cwd(), home);
    const config = loadOutputConfig(root, flags, home);
    if (config.ignoredProjectRedactionDisable) {
      console.error('faber-output: WARNING: Ignored project redact_secrets: false. Remove it from .faber-output.json.');
    }
    if (!config.redact_secrets) {
      const source = config.redactionSource === 'cli' ? '--no-redact' : 'user config';
      console.error(`faber-output: WARNING: Text masking is off (${source}). Output may contain sensitive values.`);
    }
    return await runCommand([command, ...args.slice(separator + 2)], mode, config, root);
  } catch (error) {
    if (error instanceof OutputConfigError) {
      console.error(`faber-output: ${error.message}`);
      return 2;
    }
    console.error('faber-output: could not complete the run.');
    return 1;
  }
}
