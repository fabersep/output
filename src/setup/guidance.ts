import { createHash } from 'node:crypto';
import { SetupError } from './files.js';

const MARK = '<!-- faber-output:';
const END = '<!-- faber-output:end -->';
const BEGIN = /^<!-- faber-output:start sep=([012]) created=([01]) sha256=([a-f0-9]{64}) -->(\r?\n)/m;

export const GUIDANCE = [
  '## FaberSEP Output',
  'For non-interactive tests, builds, or queries with long output, use the installed `faber-output run -- <command> [args...]` explicitly.',
  'Run the command once. If its preview omits a detail, read or search the saved path it reports.',
  'Use a single output wrapper for each command. Keep normal tool confirmations and run interactive commands directly.',
].join('\n');

function digest(separators: number, created: boolean, body: string): string {
  return createHash('sha256').update(`${separators}:${Number(created)}:${body}`).digest('hex');
}

function block(separators: number, created: boolean, eol: string): string {
  const body = GUIDANCE.replaceAll('\n', eol) + eol;
  return `${MARK}start sep=${separators} created=${Number(created)} sha256=${digest(separators, created, body)} -->${eol}${body}${END}${eol}`;
}

interface GuidanceBlock {
  start: number;
  end: number;
  separators: number;
  created: boolean;
  eol: string;
}

function findBlock(text: string): GuidanceBlock | null {
  if (!text.includes(MARK)) return null;
  const malformed = () => new SetupError('Output guidance markers or content were edited. Review the block in CLAUDE.md manually.');
  const begin = BEGIN.exec(text);
  if (!begin) throw malformed();
  const [header, separatorCount, created, checksum, eol] = begin;
  const bodyStart = begin.index + header.length;
  const end = text.indexOf(END + eol, bodyStart);
  if (end < 0 || text.indexOf(MARK) !== begin.index || text.indexOf(MARK, begin.index + MARK.length) !== end ||
      text.includes(MARK, end + MARK.length) || digest(Number(separatorCount), created === '1', text.slice(bodyStart, end)) !== checksum) {
    throw malformed();
  }
  const separators = Number(separatorCount);
  const prefix = eol.repeat(separators);
  const start = begin.index - prefix.length;
  if (start < 0 || text.slice(start, begin.index) !== prefix) throw malformed();
  return { start, end: end + END.length + eol.length, separators, created: created === '1', eol };
}

export interface GuidancePlan {
  action: 'add' | 'update' | 'remove' | 'none';
  text: string | null;
}

export function planGuidance(existing: string | null, undo: boolean): GuidancePlan {
  const text = existing ?? '';
  const current = findBlock(text);
  if (current) {
    const before = text.slice(0, current.start);
    const after = text.slice(current.end);
    if (undo) {
      const join = before && after && !before.endsWith('\n') && !/^\r?\n/.test(after) ? current.eol : '';
      const remaining = before + join + after;
      return { action: 'remove', text: remaining || (current.created ? null : '') };
    }
    const replacement = current.eol.repeat(current.separators) + block(current.separators, current.created, current.eol);
    const updated = before + replacement + after;
    return { action: updated === text ? 'none' : 'update', text: updated };
  }
  if (undo) return { action: 'none', text: existing };
  const eol = /\r?\n/.exec(text)?.[0] ?? '\n';
  const separators = text.length === 0 ? 0 : text.endsWith(eol) ? 1 : 2;
  return { action: 'add', text: text + eol.repeat(separators) + block(separators, existing === null, eol) };
}
