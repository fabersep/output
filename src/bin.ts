#!/usr/bin/env node
import { readFile } from 'node:fs/promises';

const usage = 'Usage: faber-output [--help | --version]\n'
  + '       faber-output run [options] -- <command> [args...]\n'
  + '       faber-output init --engine <engine> [--preview] [--undo]\n'
  + '       faber-output doctor';

async function printVersion(): Promise<void> {
  const manifestUrl = new URL('../../package.json', import.meta.url);
  try {
    const manifest: unknown = JSON.parse(await readFile(manifestUrl, 'utf8'));
    if (
      typeof manifest === 'object' &&
      manifest !== null &&
      'version' in manifest &&
      typeof manifest.version === 'string' &&
      manifest.version.length > 0
    ) {
      console.log(manifest.version);
      return;
    }
  } catch {
    // A missing or unreadable manifest has the same public diagnostic.
  }

  console.error('faber-output: could not read the package version. Try reinstalling.');
  process.exitCode = 1;
}

const [option, ...extra] = process.argv.slice(2);

if (extra.length === 0 && (option === undefined || option === '--help' || option === '-h')) {
  console.log(usage);
} else if (extra.length === 0 && (option === '--version' || option === '-v')) {
  await printVersion();
} else if (option === 'run') {
  const { runCli } = await import('./output/cli.js');
  process.exitCode = await runCli(extra);
} else if (option === 'init' || option === 'doctor') {
  const { setupCli } = await import('./setup/cli.js');
  process.exitCode = setupCli(option, extra);
} else {
  console.error(`faber-output: expected run, init, doctor, --help or --version.\n${usage}`);
  process.exitCode = 2;
}
