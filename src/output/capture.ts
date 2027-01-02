// Adapted from FaberSEP Atlas. See NOTICE for source revisions and changes.

import fs from 'node:fs';
import path from 'node:path';
import { OutputTracker, StdoutAnalyzer, type FileLine } from './analyze.js';
import { detectBinary, type BinaryType } from './card.js';
import type { OutputConfig } from './config.js';
import { ensureLogsDir, PART_SUFFIX } from './logs.js';
import { Redactor, stripAnsi } from './redact.js';

/**
 * Streaming capture (FR-01..FR-04): stdout and stderr are cut into lines (or bounded segments of very long lines),
 * cleaned and redacted, then kept in memory while the output is small, or written to a `.part` log once it is not.
 * Memory stays bounded: a small-output buffer, one segment per stream, and the bounded trackers.
 */

export type StreamName = 'stdout' | 'stderr';

/** Long lines are cut into segments this size, which keeps every string well under V8's large-object threshold. */
const SEGMENT = 16 * 1024;
const BINARY_PROBE = 8192;
const JSON_PARSE_MAX = 2 * 1024 * 1024;
const MB = 1024 * 1024;

/** A cut point in a long line that avoids splitting a token or a known secret prefix. */
const SECRET_PREFIX_TAIL = /(?:Bearer\s+|-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|github_pat_|gh[pousr]_|glpat-|sk-(?:ant-|proj-|live-|test-)?|[rs]k_live_|xox[abprs]-|AIza|npm_|AKIA|ASIA|eyJ|[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s@]*)$/i;
const OPEN_FLAGS = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | (fs.constants.O_NOFOLLOW ?? 0);

function segmentCut(text: string): number {
  const limit = text.length - 256;
  let cut = -1;
  for (let i = limit; i > limit - 4096 && i > 0; i--) {
    if (/[\s,;"']/.test(text[i])) {
      cut = i + 1;
      break;
    }
  }
  if (cut < 0) {
    const tailWindow = text.slice(Math.max(0, limit - 256), limit);
    const hit = SECRET_PREFIX_TAIL.exec(tailWindow);
    return hit && hit.index > 0 ? Math.max(0, limit - 256) + hit.index : limit;
  }
  const bearer = /Bearer\s*$/i.exec(text.slice(Math.max(0, cut - 16), cut));
  return bearer ? cut - bearer[0].length : cut;
}

function writeAllSync(fd: number, buf: Buffer): void {
  let offset = 0;
  while (offset < buf.length) {
    const n = fs.writeSync(fd, buf, offset, buf.length - offset);
    if (n <= 0) throw new Error('short write to log file');
    offset += n;
  }
}

function newlineCount(data: Buffer): number {
  let count = 0;
  for (let offset = data.indexOf(10); offset >= 0; offset = data.indexOf(10, offset + 1)) count++;
  return count;
}

function unlinkSilent(file: string | null): void {
  if (!file) return;
  try {
    fs.unlinkSync(file);
  } catch {
    // Ignore cleanup errors.
  }
}

export class Capture {
  readonly tracker: OutputTracker;
  readonly stderr: OutputTracker;
  hasStderr = false;
  readonly analyzer: StdoutAnalyzer;
  readonly redactor: Record<StreamName, Redactor>;
  binary: BinaryType | null = null;
  decided = false;
  bytes = 0;
  binaryBytes = 0;
  truncated = false;
  offloaded = false;
  partPath: string | null = null;
  stderrPartPath: string | null = null;
  diskError: string | null = null;
  private memory: string[] = [];
  private pending: { stream: StreamName; chunk: Buffer }[] = [];
  private pendingStdoutBytes = 0;
  private pendingStderrBytes = 0;
  private partial: Record<StreamName, string> = { stdout: '', stderr: '' };
  private atLineStart: Record<StreamName, boolean> = { stdout: true, stderr: true };
  private atMainLineStart = true;
  private stderrPosition?: FileLine;
  private fd: number | null = null;
  private stderrFd: number | null = null;
  private written = 0;
  private stderrWritten = 0;
  private readonly capBytes: number;
  private rawRemaining: number;
  mainSavedLines = 0;
  stderrSavedLines = 0;

  constructor(private readonly config: OutputConfig, private readonly logsRoot: string | null, private readonly baseName: string) {
    this.tracker = new OutputTracker(config.preview_head, Math.max(10, config.preview_tail), config.preview_line_chars);
    this.stderr = new OutputTracker(Math.min(10, Math.max(1, config.preview_head)), 5,
      config.preview_line_chars, () => this.stderrPosition);
    this.analyzer = new StdoutAnalyzer(Math.min(JSON_PARSE_MAX, config.max_capture_mb * MB));
    this.redactor = { stdout: new Redactor(config.redact_secrets), stderr: new Redactor(config.redact_secrets) };
    this.capBytes = Math.floor(config.max_capture_mb * MB);
    this.rawRemaining = this.capBytes;
  }

  get redactions(): number {
    return this.redactor.stdout.count + this.redactor.stderr.count;
  }

  get mainSavedBytes(): number {
    return this.written;
  }

  get completeMainLines(): number {
    return this.mainSavedLines + Number(this.written === this.bytes && !this.atMainLineStart);
  }

  data(stream: StreamName, chunk: Buffer): void {
    if (stream === 'stderr' && chunk.length) this.hasStderr = true;
    if (!this.decided) {
      if (stream === 'stdout') {
        this.pending.push({ stream, chunk });
        this.pendingStdoutBytes += chunk.length;
        if (this.pendingStdoutBytes >= BINARY_PROBE) this.decide();
        return;
      }
      // Keep stderr queued with stdout in arrival order while small, or flush stderr to `.stderr.part` if large
      // without prematurely finalizing stdout's binary/text classification.
      if (this.stderrFd === null && this.pendingStderrBytes + chunk.length <= Math.max(this.config.max_bytes, BINARY_PROBE)) {
        this.pending.push({ stream, chunk });
        this.pendingStderrBytes += chunk.length;
        return;
      }
      this.flushPendingStderr();
      this.feedText('stderr', chunk);
      return;
    }
    if (stream === 'stdout' && this.binary) {
      this.binaryBytes += chunk.length;
      this.writeMainDisk(chunk.subarray(0, this.takeRaw(chunk.length)));
      return;
    }
    this.feedText(stream, chunk);
  }

  private feedText(stream: StreamName, chunk: Buffer): void {
    this.split(stream, chunk.toString('latin1'));
  }

  private flushPendingStderr(): void {
    if (!this.pending.some((p) => p.stream === 'stderr')) return;
    const kept: { stream: StreamName; chunk: Buffer }[] = [];
    for (const item of this.pending) {
      if (item.stream === 'stderr') this.feedText('stderr', item.chunk);
      else kept.push(item);
    }
    this.pending = kept;
    this.pendingStderrBytes = 0;
  }

  private takeRaw(size: number): number {
    const accepted = Math.min(size, this.rawRemaining);
    this.rawRemaining -= accepted;
    if (accepted < size) this.truncated = true;
    return accepted;
  }

  /** Binary or text, from the first 8 KB of stdout (or less, when stdout ends). */
  decide(): void {
    if (this.decided) return;
    this.decided = true;
    const queued = this.pending;
    this.pending = [];
    this.pendingStdoutBytes = 0;
    this.pendingStderrBytes = 0;
    const head = Buffer.concat(queued.filter((q) => q.stream === 'stdout').map((q) => q.chunk));
    this.binary = detectBinary(head);
    if (this.binary) {
      const priorStderr = this.memory.join('');
      this.memory = [];
      this.offload();
      if (priorStderr) this.writeStderrDisk(Buffer.from(priorStderr, 'latin1'));
      for (const item of queued) {
        if (item.stream === 'stderr') this.feedText('stderr', item.chunk);
        else {
          this.binaryBytes += item.chunk.length;
          this.writeMainDisk(item.chunk.subarray(0, this.takeRaw(item.chunk.length)));
        }
      }
      return;
    }
    if (this.stderrPartPath && !this.partPath) {
      this.promoteStderrToMain();
    }
    for (const item of queued) {
      this.feedText(item.stream, item.chunk);
    }
  }

  private promoteStderrToMain(): void {
    if (!this.stderrPartPath || this.stderrFd === null) return;
    try {
      const dir = path.dirname(this.stderrPartPath);
      const target = path.join(dir, `${this.baseName}${PART_SUFFIX}`);
      fs.closeSync(this.stderrFd);
      this.stderrFd = null;
      fs.renameSync(this.stderrPartPath, target);
      this.stderrPartPath = null;
      this.partPath = target;
      this.fd = fs.openSync(target, fs.constants.O_WRONLY | fs.constants.O_APPEND | (fs.constants.O_NOFOLLOW ?? 0), 0o600);
      this.written = this.stderrWritten;
      this.stderrWritten = 0;
      this.mainSavedLines = this.stderrSavedLines;
      this.stderrSavedLines = 0;
      this.offloaded = true;
    } catch (err) {
      this.diskError = err instanceof Error ? err.message : 'storage error';
      this.closeStderrDisk(true);
    }
  }

  private split(stream: StreamName, text: string): void {
    let buf = this.partial[stream] + text;
    for (let nl = buf.indexOf('\n'); nl >= 0; nl = buf.indexOf('\n')) {
      const line = buf.slice(0, nl);
      this.emit(stream, line, true);
      buf = buf.slice(nl + 1);
    }
    while (buf.length > SEGMENT) {
      const cut = segmentCut(buf);
      this.emit(stream, buf.slice(0, cut), false);
      buf = buf.slice(cut);
    }
    this.partial[stream] = buf;
  }

  private trackStderr(cleaned: string, lineEnd: boolean, size: number): void {
    // A stream line can point into the combined file only if it starts on a file line
    // boundary and no bytes from stdout appear between its segments.
    let line = this.stderrPosition?.end === this.bytes ? this.stderrPosition.n : undefined;
    if (this.atLineStart.stderr) line = this.atMainLineStart ? this.tracker.lines + 1 : undefined;
    this.stderrPosition = line === undefined ? undefined : { n: line, end: this.bytes + size, newline: lineEnd };
    this.stderr.assembler.push(cleaned, lineEnd);
  }

  private emit(stream: StreamName, raw: string, lineEnd: boolean): void {
    const cleaned = this.redactor[stream].redact(stripAnsi(raw), this.atLineStart[stream], lineEnd);
    const text = lineEnd ? `${cleaned}\n` : cleaned;
    if (stream === 'stderr' && !this.binary) this.trackStderr(cleaned, lineEnd, text.length);
    this.atLineStart[stream] = lineEnd;
    this.tracker.assembler.push(cleaned, lineEnd);
    if (stream === 'stdout') this.analyzer.push(cleaned, lineEnd);
    const rawSize = raw.length + Number(lineEnd);
    const allowed = this.takeRaw(rawSize);
    // A redacted segment can change length. Never slice through its raw input to fill the cap.
    const kept = allowed === rawSize ? text : cleaned === raw ? text.slice(0, allowed) : '';
    if (this.binary) {
      if (stream === 'stderr' && kept) this.writeStderrDisk(Buffer.from(kept, 'latin1'));
      return;
    }
    this.bytes += text.length;
    if (text.length) this.atMainLineStart = lineEnd;
    if (!this.offloaded) {
      if (kept) this.memory.push(kept);
      if (this.bytes > this.config.max_bytes || this.tracker.lines > this.config.max_lines || this.truncated) {
        if (!this.decided) this.offloadStderrEarly();
        else this.offload();
      }
    } else if (kept && !this.decided && this.stderrFd !== null) {
      this.writeStderrDisk(Buffer.from(kept, 'latin1'));
    } else if (kept && this.fd !== null) {
      this.writeMainDisk(Buffer.from(kept, 'latin1'));
    }
  }

  private offloadStderrEarly(): void {
    if (this.offloaded) return;
    this.offloaded = true;
    const buffered = this.memory.join('');
    this.memory = [];
    this.openStderrDisk();
    if (buffered) this.writeStderrDisk(Buffer.from(buffered, 'latin1'));
  }

  private openStderrDisk(): void {
    if (this.stderrFd !== null || !this.logsRoot || this.diskError) return;
    try {
      const dir = ensureLogsDir(this.logsRoot);
      this.stderrPartPath = path.join(dir, `${this.baseName}.stderr${PART_SUFFIX}`);
      this.stderrFd = fs.openSync(this.stderrPartPath, OPEN_FLAGS, 0o600);
    } catch (err) {
      this.stderrPartPath = null;
      this.diskError = err instanceof Error ? err.message : 'storage error';
    }
  }

  /** Switches to disk: moves buffered small output to the `.part` log. */
  offload(): void {
    if (this.offloaded) return;
    if (!this.decided) {
      this.decide();
      if (this.offloaded) return;
    }
    this.offloaded = true;
    const buffered = this.memory.join('');
    this.memory = [];
    if (this.logsRoot) {
      try {
        const dir = ensureLogsDir(this.logsRoot);
        this.partPath = path.join(dir, `${this.baseName}${PART_SUFFIX}`);
        this.fd = fs.openSync(this.partPath, OPEN_FLAGS, 0o600);
      } catch (err) {
        this.partPath = null;
        this.diskError = err instanceof Error ? err.message : 'storage error';
      }
    }
    if (buffered) this.writeMainDisk(Buffer.from(buffered, 'latin1'));
  }

  private writeMainDisk(buf: Buffer): void {
    if (this.fd === null) return;
    const room = this.capBytes - this.written - this.stderrWritten;
    if (buf.length > room) this.truncated = true;
    const slice = buf.length > room ? buf.subarray(0, Math.max(0, room)) : buf;
    if (!slice.length) return;
    try {
      writeAllSync(this.fd, slice);
      this.written += slice.length;
      if (!this.binary) this.mainSavedLines += newlineCount(slice);
    } catch (err) {
      this.diskError = err instanceof Error ? err.message : 'storage error';
      this.closeMainDisk(true);
    }
  }

  private writeStderrDisk(buf: Buffer): void {
    if (this.stderrFd === null) this.openStderrDisk();
    if (this.stderrFd === null) return;
    const room = this.capBytes - this.stderrWritten - this.written;
    if (buf.length > room) this.truncated = true;
    const slice = buf.length > room ? buf.subarray(0, Math.max(0, room)) : buf;
    if (!slice.length) return;
    try {
      writeAllSync(this.stderrFd, slice);
      this.stderrWritten += slice.length;
      this.stderrSavedLines += newlineCount(slice);
    } catch (err) {
      this.diskError = err instanceof Error ? err.message : 'storage error';
      this.closeStderrDisk(true);
    }
  }

  /** Flushes the unterminated last line of each stream. */
  end(): void {
    this.decide();
    for (const stream of ['stdout', 'stderr'] as const) {
      if (this.partial[stream]) this.emit(stream, this.partial[stream], false);
      this.partial[stream] = '';
    }
    this.tracker.assembler.flush();
    this.stderr.assembler.flush();
    this.analyzer.assembler.flush();
    if (!this.offloaded && this.tracker.lines > this.config.max_lines) this.offload();
  }

  /** The small output, ready to print as is. */
  memoryOutput(): Buffer {
    return Buffer.from(this.memory.join(''), 'latin1');
  }

  private closeMainDisk(discard: boolean): void {
    if (this.fd !== null) {
      try {
        fs.closeSync(this.fd);
      } catch (err) {
        this.diskError ??= err instanceof Error ? err.message : 'storage error';
      } finally {
        this.fd = null;
      }
    }
    if (discard) {
      unlinkSilent(this.partPath);
      this.partPath = null;
    }
  }

  private closeStderrDisk(discard: boolean): void {
    if (this.stderrFd !== null) {
      try {
        fs.closeSync(this.stderrFd);
      } catch (err) {
        this.diskError ??= err instanceof Error ? err.message : 'storage error';
      } finally {
        this.stderrFd = null;
      }
    }
    if (discard) {
      unlinkSilent(this.stderrPartPath);
      this.stderrPartPath = null;
    }
  }

  discardDisk(): void {
    this.closeMainDisk(true);
    this.closeStderrDisk(true);
  }

  closeDisk(): void {
    this.closeMainDisk(false);
    this.closeStderrDisk(false);
    if (this.diskError) this.discardDisk();
  }
}
