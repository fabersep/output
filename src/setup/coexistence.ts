// Atlas markers are compatibility identifiers from FaberSEP Atlas. See NOTICE.

import path from 'node:path';
import { hostFile, readText } from './files.js';

const ATLAS_GUIDANCE = /<!--\s*faber-atlas-hygiene:start\s*-->|(?:faber-atlas|@fabersep\/atlas(?:@[^\s"'\x60]+)?)["'\x60]?\s+hygiene\s+run\b/i;
const PROGRAM = /^\s*(?:"([^"]+)"|'([^']+)'|(\S+))\s+(.*)$/s;
const HOOK_ARGS = /^hygiene\s+hook(?:\s|$)/;

function runsAtlasHook(command: string): boolean {
  const invocation = PROGRAM.exec(command);
  if (!invocation) return false;
  const [, doubleQuoted, singleQuoted, bare, args] = invocation;
  const launcher = path.basename(doubleQuoted ?? singleQuoted ?? bare);
  if (launcher === 'faber-atlas') return HOOK_ARGS.test(args);
  if (launcher === 'npx') return /^(?:-\S+\s+)*@fabersep\/atlas(?:@[^\s]+)?\s+hygiene\s+hook(?:\s|$)/.test(args);
  if (launcher !== 'node') return false;
  const script = PROGRAM.exec(args);
  if (!script || !HOOK_ARGS.test(script[4])) return false;
  const file = script[1] ?? script[2] ?? script[3];
  return path.basename(file) === 'faber-atlas' || /(?:^|\/)atlas\/dist\/src\/bin\.js$/.test(file);
}

interface Source {
  root: string;
  parts: string[];
  kind: 'guidance' | 'claude-hooks' | 'antigravity-hooks';
  label: string;
}

export interface HostFinding {
  kind: 'conflict' | 'unreadable';
  label: string;
}

function object(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function containsAtlasHook(value: unknown): boolean {
  const pending: unknown[] = [value];
  while (pending.length) {
    const entry = pending.pop();
    if (Array.isArray(entry)) {
      for (const item of entry) pending.push(item);
    } else {
      const fields = object(entry);
      if (!fields) continue;
      if (typeof fields.command === 'string' && runsAtlasHook(fields.command)) return true;
      for (const field of Object.values(fields)) pending.push(field);
    }
  }
  return false;
}

function inspect(source: Source): HostFinding | null {
  try {
    const text = readText(hostFile(source.root, ...source.parts))?.text;
    if (text === undefined) return null;
    if (source.kind === 'guidance') {
      return ATLAS_GUIDANCE.test(text) ? { kind: 'conflict', label: source.label } : null;
    }
    const settings = object(JSON.parse(text.replace(/^\uFEFF/, '')) as unknown);
    if (!settings) return { kind: 'unreadable', label: source.label };
    const hooks = object(settings.hooks);
    if (settings.hooks !== undefined && !hooks) return { kind: 'unreadable', label: source.label };
    const preUse = hooks?.PreToolUse;
    if (source.kind === 'claude-hooks' && preUse !== undefined && !Array.isArray(preUse)) {
      return { kind: 'unreadable', label: source.label };
    }
    const legacyAtlasHook = source.kind === 'antigravity-hooks' &&
      (Object.hasOwn(settings, 'faber-atlas-hygiene') || Boolean(hooks && Object.hasOwn(hooks, 'faber-atlas-hygiene')));
    const conflict = legacyAtlasHook || containsAtlasHook(source.kind === 'claude-hooks' ? preUse : settings);
    return conflict ? { kind: 'conflict', label: source.label } : null;
  } catch {
    return { kind: 'unreadable', label: source.label };
  }
}

export function claudeFindings(home: string, cwd: string, root: string | null): HostFinding[] {
  const sources: Source[] = [
    { root: home, parts: ['.claude', 'CLAUDE.md'], kind: 'guidance', label: 'Claude Code user guidance' },
    { root: home, parts: ['.claude', 'settings.json'], kind: 'claude-hooks', label: 'Claude Code user settings' },
  ];
  for (let dir = cwd; root && (dir === root || dir.startsWith(root + path.sep)); dir = path.dirname(dir)) {
    sources.push(
      { root: dir, parts: ['CLAUDE.md'], kind: 'guidance', label: 'Claude Code project guidance' },
      { root: dir, parts: ['CLAUDE.local.md'], kind: 'guidance', label: 'Claude Code project-local guidance' },
      { root: dir, parts: ['.claude', 'CLAUDE.md'], kind: 'guidance', label: 'Claude Code project guidance' },
      { root: dir, parts: ['.claude', 'settings.json'], kind: 'claude-hooks', label: 'Claude Code project settings' },
      { root: dir, parts: ['.claude', 'settings.local.json'], kind: 'claude-hooks', label: 'Claude Code project-local settings' },
    );
    if (dir === root) break;
  }
  return sources.map(inspect).filter((finding) => finding !== null);
}

export function antigravityFindings(home: string, root: string | null): HostFinding[] {
  const sources: Source[] = [
    { root: home, parts: ['.gemini', 'GEMINI.md'], kind: 'guidance', label: 'Antigravity user guidance' },
    { root: home, parts: ['.gemini', 'config', 'hooks.json'], kind: 'antigravity-hooks', label: 'Antigravity user hooks' },
  ];
  if (root) sources.push({ root, parts: ['GEMINI.md'], kind: 'guidance', label: 'Antigravity project guidance' });
  return sources.map(inspect).filter((finding) => finding !== null);
}

export function describeFinding(finding: HostFinding): string {
  if (finding.kind === 'conflict') {
    return `${finding.label}: existing Atlas output guidance or hook. Use one wrapper, or disable Atlas output wrapping through Atlas settings before applying Output guidance.`;
  }
  return `${finding.label}: could not verify setup. Inspect the file before applying Output guidance.`;
}
