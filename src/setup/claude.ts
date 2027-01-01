import fs from 'node:fs';
import path from 'node:path';
import { claudeFindings, describeFinding } from './coexistence.js';
import { errorIs, hostFile, readText, sameFile, SetupError, type TextFile } from './files.js';
import { GUIDANCE, planGuidance, type GuidancePlan } from './guidance.js';

export interface SetupContext {
  home: string;
  cwd: string;
  root: string | null;
}

function persist(file: string, before: TextFile | null, after: string | null): void {
  if (before && (before.info.uid !== process.getuid?.() || before.info.nlink !== 1)) {
    throw new SetupError('CLAUDE.md must be owned by the current user and have a single link.');
  }
  const verifyUnchanged = () => {
    if (!sameFile(before, readText(file))) throw new SetupError('CLAUDE.md changed during setup. Review it and try again.');
  };
  if (after === null) {
    verifyUnchanged();
    fs.unlinkSync(file);
    return;
  }
  const scratch = fs.mkdtempSync(path.join(path.dirname(file), '.faber-output-edit-'));
  try {
    const pending = path.join(scratch, 'CLAUDE.md');
    fs.writeFileSync(pending, after, { mode: 0o600, flag: 'wx' });
    if (before) {
      const pendingInfo = fs.statSync(pending);
      if (pendingInfo.gid !== before.info.gid) fs.chownSync(pending, before.info.uid, before.info.gid);
      fs.chmodSync(pending, before.info.mode & 0o7777);
    }
    verifyUnchanged();
    if (before) fs.renameSync(pending, file);
    else fs.linkSync(pending, file);
  } finally {
    fs.rmSync(scratch, { recursive: true });
  }
}

function refuseConflicts(context: SetupContext): void {
  const findings = claudeFindings(context.home, context.cwd, context.root);
  if (findings.length) throw new SetupError(findings.map(describeFinding).join('\n'));
}

export function claudeSetup(context: SetupContext, preview: boolean, undo: boolean): GuidancePlan {
  const file = hostFile(context.home, '.claude', 'CLAUDE.md');
  if (!undo) refuseConflicts(context);
  const before = readText(file);
  const plan = planGuidance(before?.text ?? null, undo);
  if (preview || plan.action === 'none') return plan;

  const parent = path.dirname(file);
  try {
    fs.mkdirSync(parent, { mode: 0o700 });
  } catch (cause) {
    if (!errorIs(cause, 'EEXIST')) throw cause;
  }
  hostFile(context.home, '.claude', 'CLAUDE.md');
  const lock = path.join(parent, '.faber-output-setup.lock');
  try {
    fs.mkdirSync(lock, { mode: 0o700 });
  } catch (cause) {
    if (errorIs(cause, 'EEXIST')) throw new SetupError('Another Output setup may be running. If none is active, remove the empty .claude/.faber-output-setup.lock directory and retry.');
    throw cause;
  }

  try {
    if (!undo) refuseConflicts(context);
    persist(file, before, plan.text);
  } finally {
    fs.rmdirSync(lock);
  }
  return plan;
}

export function showPlan(plan: GuidancePlan, preview: boolean, undo: boolean): void {
  if (plan.action === 'none') {
    console.log(undo ? 'Claude Code: no Output guidance to remove.' : 'Claude Code: Output guidance is already current.');
    return;
  }
  const target = '.claude/CLAUDE.md in the selected home';
  if (preview) {
    console.log(`Preview: would ${plan.action} the Output guidance block in ${target}.`);
    if (!undo) console.log(GUIDANCE);
  } else {
    console.log(`Claude Code: ${plan.action === 'add' ? 'added' : plan.action === 'update' ? 'updated' : 'removed'} the Output guidance block in ${target}.`);
  }
}
