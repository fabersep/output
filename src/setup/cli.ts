import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { outputProjectRoot } from '../output/projectRoot.js';
import { claudeSetup, showPlan, type SetupContext } from './claude.js';
import { runDoctor } from './doctor.js';
import { SetupError } from './files.js';
import { GUIDANCE } from './guidance.js';

const INIT_USAGE = 'Usage: faber-output init --engine claude-code|codex|cursor|antigravity [--preview] [--undo]';
const DOCTOR_USAGE = 'Usage: faber-output doctor';
const MANUAL: ReadonlyMap<string, string> = new Map([
  ['codex', 'Codex: put the guidance in the applicable AGENTS.md.'],
  ['cursor', 'Cursor: add the guidance to a User Rule or a project rule under .cursor/rules/.'],
  ['antigravity', 'Antigravity: put the guidance in the project AGENTS.md or ~/.gemini/GEMINI.md.'],
]);

function context(): SetupContext {
  const requestedHome = path.resolve(process.env.FABER_USER_HOME || os.homedir());
  const home = fs.realpathSync(requestedHome);
  if (!fs.statSync(home).isDirectory() || path.dirname(home) === home) throw new SetupError('Select a valid user home directory.');
  const cwd = fs.realpathSync(process.cwd());
  return { home, cwd, root: outputProjectRoot(cwd, home) };
}

export function setupCli(command: 'init' | 'doctor', args: string[]): number {
  const usage = command === 'init' ? INIT_USAGE : DOCTOR_USAGE;
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
    console.log(usage);
    return 0;
  }
  if (command === 'doctor') {
    if (args.length) {
      console.error(usage);
      return 2;
    }
    try {
      return runDoctor(context());
    } catch {
      console.error('faber-output: could not inspect the selected home or project.');
      return 1;
    }
  }

  let engine: string | undefined;
  let preview = false;
  let undo = false;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--engine' && engine === undefined && args[index + 1] !== undefined) engine = args[++index];
    else if (arg === '--preview' && !preview) preview = true;
    else if (arg === '--undo' && !undo) undo = true;
    else {
      console.error(usage);
      return 2;
    }
  }
  const manual = engine ? MANUAL.get(engine) : undefined;
  if (manual) {
    if (undo) console.log(`${manual.split(':')[0]}: remove only the Output guidance you added manually.`);
    else console.log(`${manual}\nCheck any existing Atlas rule or hook first. Use a single output wrapper.\n\n${GUIDANCE}`);
    return 0;
  }
  if (engine !== 'claude-code') {
    console.error(usage);
    return 2;
  }
  try {
    showPlan(claudeSetup(context(), preview, undo), preview, undo);
    return 0;
  } catch (error) {
    console.error(`faber-output: ${error instanceof SetupError ? error.message : 'could not finish the requested setup. Check host directory permissions.'}`);
    return 1;
  }
}
