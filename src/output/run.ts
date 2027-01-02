// Adapted from FaberSEP Atlas. See NOTICE for source revisions and changes.

import { spawn, type ChildProcessByStdio } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import type { Readable } from 'node:stream';
import { detectTextKind, type ContentKind } from './analyze.js';
import { Capture } from './capture.js';
import { renderCard, renderPassLine, type RunFacts } from './card.js';
import { isCheckCommand, limitsFor, type OutputConfig } from './config.js';
import { commandLabel, logBaseName, PART_SUFFIX, protectResult, pruneLogs } from './logs.js';

export type RunMode = 'auto' | 'check' | 'general';
const SIGNALS = ['SIGINT', 'SIGTERM'] as const;
const EXTENSIONS: Record<ContentKind, string> = { text: 'log', json: 'json', ndjson: 'json', markdown: 'md', binary: 'bin' };

interface ChildResult {
  status: number;
  interrupted: boolean;
  spawnError?: Error;
}

function waitForChild(child: ChildProcessByStdio<null, Readable, Readable>, capture: Capture): Promise<ChildResult> {
  let forwarded: NodeJS.Signals | undefined;
  let spawnError: Error | undefined;
  const interrupt = (signal: NodeJS.Signals) => {
    child.kill(forwarded ? 'SIGKILL' : signal);
    forwarded ??= signal;
  };
  for (const signal of SIGNALS) process.on(signal, interrupt);
  child.stdout.on('data', (bytes: Buffer) => capture.data('stdout', bytes));
  child.stderr.on('data', (bytes: Buffer) => capture.data('stderr', bytes));
  child.stdout.once('end', () => capture.decide());
  child.once('error', (error) => { spawnError = error; });

  return new Promise<ChildResult>((resolve) => {
    child.once('close', (code, signal) => {
      const finalSignal = forwarded ?? signal;
      const status = finalSignal ? 128 + os.constants.signals[finalSignal] : code ?? 127;
      resolve({ status, interrupted: Boolean(finalSignal), spawnError });
    });
  }).finally(() => {
    for (const signal of SIGNALS) process.off(signal, interrupt);
  });
}

function writeOutput(data: string | Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    process.stdout.write(data, (error) => error ? reject(error) : resolve());
  });
}

function renamePart(part: string | null, extension: string): string | null {
  if (!part) return null;
  const final = part.slice(0, -PART_SUFFIX.length) + `.${extension}`;
  fs.renameSync(part, final);
  return final;
}

export async function runCommand(argv: [string, ...string[]], mode: RunMode, config: OutputConfig, root: string | null): Promise<number> {
  const [command, ...args] = argv;
  const base = logBaseName(command);
  const capture = new Capture(mode === 'auto' ? limitsFor(argv, config) : config, root, base);
  const started = performance.now();
  let result: ChildResult;
  try {
    result = await waitForChild(spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: false }), capture);
  } catch {
    result = { status: 127, interrupted: false, spawnError: new Error('Spawn failed') };
  }
  if (result.spawnError) {
    capture.discardDisk();
    console.error('faber-output: could not start the command. Check that it exists and is executable.');
    return 127;
  }

  capture.end();
  if (result.interrupted) capture.offload();
  if (!capture.offloaded) {
    await writeOutput(capture.memoryOutput());
    return result.status;
  }

  const content = capture.binary ? null : detectTextKind(capture.analyzer, capture.truncated, result.interrupted || result.status !== 0);
  const structuredPrefix = capture.analyzer.startsStructured && (capture.truncated || capture.analyzer.jsonOverflow);
  const mixed = capture.hasStderr && content !== null && (
    content.kind === 'json' || content.kind === 'ndjson' || structuredPrefix
  );
  const kind = mixed ? 'text' : content?.kind ?? 'binary';
  capture.closeDisk();
  const part = capture.partPath ?? capture.stderrPartPath;
  const dir = part ? path.dirname(part) : null;
  let savedPath: string | null = null;
  let stderrSavedPath: string | null = null;
  let release: (() => void) | undefined;
  if (dir) {
    try {
      release = protectResult(dir, base);
      savedPath = renamePart(capture.partPath, capture.binary?.ext ?? EXTENSIONS[kind]);
      stderrSavedPath = renamePart(capture.stderrPartPath, 'log');
    } catch {
      if (savedPath) {
        try { fs.unlinkSync(savedPath); } catch { /* Preserve the child result if removal fails. */ }
      }
      savedPath = null;
      capture.discardDisk();
    }
  }
  try {
    const warnings: string[] = [];
    if (mixed) warnings.push('Child stdout and stderr were combined. Original structured stdout may be unrecoverable. Run the producer directly for exports.');
    if (capture.truncated) warnings.push('The saved output stops at the capture cap. Lines marked [not saved] are preview-only.');
    if (!root) warnings.push('No safe project root found. The output could not be saved.');
    else if (!savedPath) warnings.push('The log could not be saved. Check Output storage permissions and its ignore file.');
    const facts: RunFacts = {
      status: result.interrupted ? 'INTERRUPTED' : result.status ? 'FAIL (OFFLOADED)' : 'OUTPUT OFFLOADED',
      exitCode: result.status,
      kind,
      mime: capture.binary?.mime,
      lines: capture.tracker.lines,
      bytes: capture.binary ? capture.binaryBytes : capture.bytes,
      durationMs: Math.round(performance.now() - started),
      redactions: capture.redactions,
      truncated: capture.truncated,
      label: commandLabel(command),
      savedPath,
      stderrSavedPath,
      savedLines: kind === 'binary'
        ? (!stderrSavedPath ? 0 : capture.truncated ? capture.stderrSavedLines : undefined)
        : (!savedPath ? 0 : capture.truncated ? capture.completeMainLines : undefined),
      warnings,
    };
    const check = mode === 'check' || (mode === 'auto' && isCheckCommand(argv, config.check_commands));
    const showPass = check && !mixed && !result.status && !result.interrupted && kind !== 'binary' && savedPath && !capture.truncated;
    const output = showPass ? renderPassLine(facts) : renderCard(facts, capture.tracker, capture.analyzer, content?.json, {
      tail: config.preview_tail,
      lineChars: config.preview_line_chars,
    }, mixed ? { stderr: capture.stderr, savedBytes: capture.mainSavedBytes } : undefined);
    await writeOutput(`${output}\n`);
  } finally {
    try {
      release?.();
      if (dir) pruneLogs(dir, config.max_logs, config.max_total_mb * 1024 * 1024, base);
    } catch {
      console.error('faber-output: could not finish log retention. Check Output storage permissions.');
    }
  }
  return result.status;
}
