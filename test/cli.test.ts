import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../src/bin.js', import.meta.url));

function tempDirectory(t: TestContext): string {
  const cwd = mkdtempSync(join(tmpdir(), 'faber-output-cli-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

function invoke(cwd: string, args: string[], entry = bin) {
  const result = spawnSync(process.execPath, [entry, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, HOME: cwd, FABER_USER_HOME: cwd },
    timeout: 5_000,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

test('help works in an empty directory', (t) => {
  const cwd = tempDirectory(t);

  for (const args of [[], ['--help'], ['-h']]) {
    const result = invoke(cwd, args);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /^Usage: faber-output \[--help \| --version\]\n/);
    assert.match(result.stdout, /faber-output run/);
    assert.equal(result.stderr, '');
  }

  assert.deepEqual(readdirSync(cwd), []);
});

test('version comes from the package manifest', (t) => {
  const cwd = tempDirectory(t);
  const manifestUrl = new URL('../../package.json', import.meta.url);
  const manifest: unknown = JSON.parse(readFileSync(manifestUrl, 'utf8'));
  assert.ok(typeof manifest === 'object' && manifest !== null && 'version' in manifest);
  assert.ok(typeof manifest.version === 'string');

  for (const option of ['--version', '-v']) {
    const result = invoke(cwd, [option]);
    assert.equal(result.status, 0);
    assert.equal(result.stdout, `${manifest.version}\n`);
    assert.equal(result.stderr, '');
  }

  assert.deepEqual(readdirSync(cwd), []);
});

test('invalid arguments exit with usage and keep argument values private', (t) => {
  const cwd = tempDirectory(t);

  for (const args of [['synthetic-secret-value'], ['--help', 'synthetic-secret-value']]) {
    const result = invoke(cwd, args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Usage: faber-output/);
    assert.doesNotMatch(result.stderr, /synthetic-secret-value/);
  }

  assert.deepEqual(readdirSync(cwd), []);
});

test('version reports missing, malformed and invalid package metadata', (t) => {
  const cwd = tempDirectory(t);
  const packageRoot = join(cwd, 'package');
  const entry = join(packageRoot, 'dist', 'src', 'bin.mjs');
  mkdirSync(join(packageRoot, 'dist', 'src'), { recursive: true });
  copyFileSync(bin, entry);

  const checkFailure = () => {
    const result = invoke(cwd, ['--version'], entry);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, 'faber-output: could not read the package version. Try reinstalling.\n');
  };

  checkFailure();
  for (const invalid of ['{', '{"version":42}']) {
    writeFileSync(join(packageRoot, 'package.json'), invalid);
    checkFailure();
  }
});
