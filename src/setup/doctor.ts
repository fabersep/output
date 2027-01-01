import fs from 'node:fs';
import { loadOutputConfig, OutputConfigError, type OutputConfig } from '../output/config.js';
import { inspectLogs } from '../output/logs.js';
import { antigravityFindings, claudeFindings, describeFinding } from './coexistence.js';
import type { SetupContext } from './claude.js';
import { hostFile, readText } from './files.js';
import { planGuidance } from './guidance.js';

interface Check {
  status: 'PASS' | 'WARN' | 'INFO';
  message: string;
}

function storageChecks(root: string | null, config: OutputConfig | undefined): Check[] {
  if (!root) return [{ status: 'INFO', message: 'No safe project root here. Run doctor from the project directory to check storage.' }];
  try {
    const storage = inspectLogs(root);
    const checks: Check[] = [
      { status: 'PASS', message: `Storage: ${storage.count} finished files, ${storage.bytes} bytes.` },
    ];
    if (config && (storage.count > config.max_logs || storage.bytes > config.max_total_mb * 1024 * 1024)) {
      checks.push({ status: 'WARN', message: 'Retention: finished logs exceed configured limits. Check active runs and storage permissions.' });
    }
    if (storage.agedPartials) {
      checks.push({ status: 'WARN', message: `Retention: ${storage.agedPartials} aged partial(s) have a live or uncertain writer. Leave them in place until ownership is clear.` });
    }
    if (storage.deadPartials) {
      checks.push({ status: 'WARN', message: `Retention: ${storage.deadPartials} partial(s) have no live writer. A subsequent saved run can clean them up.` });
    }
    return checks;
  } catch {
    return [{ status: 'WARN', message: 'Storage: check .faber-output permissions, directory links and the self-ignoring .gitignore before saving logs.' }];
  }
}

function guidanceCheck(home: string): Check {
  try {
    const file = hostFile(home, '.claude', 'CLAUDE.md');
    const plan = planGuidance(readText(file)?.text ?? null, false);
    if (plan.action === 'add') return { status: 'INFO', message: 'Claude Code: Output guidance is not installed.' };
    if (plan.action === 'update') return { status: 'WARN', message: 'Claude Code: Output guidance has an update. Preview it with faber-output init --engine claude-code --preview.' };
    return { status: 'PASS', message: 'Claude Code: Output guidance is current.' };
  } catch {
    return { status: 'WARN', message: 'Claude Code: Output guidance could not be verified. Inspect CLAUDE.md before applying or undoing setup.' };
  }
}

export function runDoctor(context: SetupContext): number {
  const checks: Check[] = [];
  let config: OutputConfig | undefined;
  try {
    const resolved = loadOutputConfig(context.root, {}, context.home);
    config = resolved;
    checks.push({ status: 'PASS', message: 'Output configuration is valid.' });
    const source = resolved.redactionSource === 'default' ? 'default' : `${resolved.redactionSource} config`;
    checks.push(resolved.redact_secrets
      ? { status: 'PASS', message: `Text masking: on (${source}).` }
      : { status: 'WARN', message: `Text masking: off (${source}). Set redact_secrets to true in user config to enable it.` });
    if (resolved.ignoredProjectRedactionDisable) {
      checks.push({ status: 'WARN', message: 'Text masking: ignored project redact_secrets: false. Remove it from .faber-output.json.' });
    }
  } catch (error) {
    const problem = error instanceof OutputConfigError ? error.message : 'Cannot read Output configuration.';
    checks.push({ status: 'WARN', message: `${problem} Text masking is unresolved.` });
  }
  checks.push({
    status: 'INFO',
    message: '--no-redact can disable text masking for one run. Binary stdout bypasses text masking.',
  });
  checks.push(...storageChecks(context.root, config), guidanceCheck(context.home));
  try {
    const lock = hostFile(context.home, '.claude', '.faber-output-setup.lock');
    if (fs.lstatSync(lock, { throwIfNoEntry: false })) {
      checks.push({ status: 'INFO', message: 'Claude Code: a setup lock is present. Check whether setup is still active before retrying.' });
    }
  } catch {
    // The guidance check already reports an inaccessible directory.
  }
  const findings = [...claudeFindings(context.home, context.cwd, context.root), ...antigravityFindings(context.home, context.root)];
  for (const finding of findings) checks.push({ status: 'WARN', message: describeFinding(finding) });
  if (!findings.length) checks.push({ status: 'PASS', message: 'No Atlas output wrapper detected in known Claude Code and Antigravity paths.' });
  checks.push({ status: 'INFO', message: 'Check manually configured guidance in Codex AGENTS.md, Cursor Rules and Antigravity rules.' });
  for (const check of checks) console.log(`${check.status} ${check.message}`);
  return checks.some((check) => check.status === 'WARN') ? 1 : 0;
}
