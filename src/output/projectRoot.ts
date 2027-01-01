// Adapted from FaberSEP Atlas. See NOTICE for source revisions and changes.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function outputProjectRoot(cwd: string, userHome: string): string | null {
  const real = (folder: string) => fs.existsSync(folder) ? fs.realpathSync(folder) : path.resolve(folder);
  const begin = real(cwd);
  let root = begin;
  for (let dir = begin; ; dir = path.dirname(dir)) {
    const git = fs.lstatSync(path.join(dir, '.git'), { throwIfNoEntry: false });
    if (git?.isDirectory() || git?.isFile()) {
      root = dir;
      break;
    }
    if (path.dirname(dir) === dir) break;
  }
  return root === real(userHome) || root === real(os.homedir()) || path.dirname(root) === root ? null : root;
}
