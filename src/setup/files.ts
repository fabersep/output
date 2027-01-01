import fs from 'node:fs';
import path from 'node:path';

const MAX_SETTINGS_BYTES = 1024 * 1024;
const READ_FLAGS = fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK;

export class SetupError extends Error {}

export interface TextFile {
  text: string;
  info: fs.Stats;
}

export function errorIs(cause: unknown, code: string): boolean {
  return cause instanceof Error && 'code' in cause && cause.code === code;
}

/** Check the immediate path components of a fixed host path before opening a file. */
export function hostFile(root: string, ...components: string[]): string {
  let parent = root;
  for (const component of components.slice(0, -1)) {
    parent = path.join(parent, component);
    const info = fs.lstatSync(parent, { throwIfNoEntry: false });
    if (info && !info.isDirectory()) throw new SetupError('Host settings directory is not a regular directory.');
  }
  return path.join(root, ...components);
}

/** Read a fixed, regular, UTF-8 settings file without following its final symlink. */
export function readText(file: string): TextFile | null {
  let fd: number;
  try {
    fd = fs.openSync(file, READ_FLAGS);
  } catch (cause) {
    if (errorIs(cause, 'ENOENT')) return null;
    throw new SetupError('Cannot safely open the host guidance or settings file.');
  }

  try {
    const info = fs.fstatSync(fd);
    if (!info.isFile() || info.size > MAX_SETTINGS_BYTES) {
      throw new SetupError('Host guidance and settings must be regular files of at most 1 MiB.');
    }
    const bytes = Buffer.alloc(info.size + 1);
    let used = 0;
    while (used < bytes.length) {
      const n = fs.readSync(fd, bytes, used, bytes.length - used, null);
      if (n === 0) break;
      used += n;
    }
    if (used !== info.size) throw new SetupError('Host settings changed while being read. Try again.');
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, used));
    return { text, info };
  } catch (cause) {
    if (cause instanceof SetupError) throw cause;
    throw new SetupError('Cannot read UTF-8 host guidance or settings.');
  } finally {
    fs.closeSync(fd);
  }
}

export function sameFile(before: TextFile | null, current: TextFile | null): boolean {
  if (!before || !current) return before === current;
  return before.info.dev === current.info.dev && before.info.ino === current.info.ino &&
    before.info.mode === current.info.mode && before.info.uid === current.info.uid &&
    before.info.gid === current.info.gid && before.info.nlink === current.info.nlink && before.text === current.text;
}
