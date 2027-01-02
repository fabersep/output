// Adapted from FaberSEP Atlas. See NOTICE for source revisions and changes.

import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadOutputConfig, OutputConfigError } from '../src/output/config.js';
import { protectResult, pruneLogs } from '../src/output/logs.js';

const dirs = new Set<string>();
after(() => {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix = 'faber-output-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.add(dir);
  return dir;
}

function writeFiles(dir: string, files: Record<string, string>): void {
  for (const [name, contents] of Object.entries(files)) {
    const target = path.join(dir, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
}

const BIN = fileURLToPath(new URL('../src/bin.js', import.meta.url));
const NODE = process.execPath;
const TEST_BIN = process.env.TEST_OUTPUT_BIN || NODE;
const BIN_ARGS = process.env.TEST_OUTPUT_BIN ? [] : [BIN];

/** A git project (a `.git` folder is enough for root detection) with a fixture generator and fake tools on PATH. */
function project(files: Record<string, string> = {}): { root: string; home: string; bin: string } {
  const root = tempDir('faber-output-');
  const home = tempDir('faber-output-home-');
  writeFiles(root, { '.git/HEAD': 'ref: refs/heads/main\n', ...files });
  const bin = path.join(root, 'fakebin');
  fs.mkdirSync(bin);
  return { root, home, bin };
}

/** A fake executable that prints `lines` lines and exits with `code`. */
function fakeTool(dir: string, name: string, lines: number, code = 0): void {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `#!/bin/sh\ni=1\nwhile [ $i -le ${lines} ]; do echo "ok $i - a passing test case with some padding text"; i=$((i+1)); done\nexit ${code}\n`);
  fs.chmodSync(file, 0o755);
}

interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
}

function output(p: { root: string; home: string; bin: string }, args: string[], cwd = p.root): Result {
  const r = spawnSync(TEST_BIN, [...BIN_ARGS, 'run', ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 10_000,
    env: { ...process.env, HOME: p.home, FABER_USER_HOME: p.home, PATH: `${p.bin}${path.delimiter}${process.env.PATH}` },
  });
  assert.ifError(r.error);
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Runs `node gen.mjs` where gen.mjs is the given script. */
function gen(p: { root: string; home: string; bin: string }, script: string, args: string[] = [], cwd = p.root): Result {
  fs.writeFileSync(path.join(p.root, 'gen.mjs'), script);
  return output(p, [...args, '--', NODE, path.join(p.root, 'gen.mjs')], cwd);
}

const logsOf = (root: string) => {
  const dir = path.join(root, '.faber-output', 'logs');
  return fs.existsSync(dir) ? fs.readdirSync(dir).map((f) => path.join(dir, f)) : [];
};
const savedPath = (out: string) => /(?:saved|log): (.+)$/m.exec(out.split('\n')[0])?.[1];
const lines = (n: number, f: (i: number) => string) => `for (let i = 1; i <= ${n}; i++) console.log((${f.toString()})(i));`;

test('command_output/AC-01: small output passes through cleaned, interleaved in order, exit code kept, nothing written', () => {
  const p = project();
  const r = gen(
    p,
    `process.stdout.write('\\x1b[32mone\\x1b[0m\\n');
     setTimeout(() => {
       process.stderr.write('two\\n');
       setTimeout(() => {
         console.log('\\x1b[1mthree\\x1b[22m');
         console.log('four');
         console.log('five');
         process.exitCode = 2;
       }, 25);
     }, 25);`,
  );
  assert.equal(r.status, 2);
  assert.deepEqual(r.stdout.trim().split('\n'), ['one', 'two', 'three', 'four', 'five']);
  assert.ok(!r.stdout.includes('\x1b'));
  assert.equal(fs.existsSync(path.join(p.root, '.faber-output')), false);
});

test('command_output/AC-12: small pass-through output is redacted in memory with zero disk writes', () => {
  const p = project();
  const r = gen(p, `console.log('start'); console.log('API_KEY=secret123'); console.log('end');`);
  assert.equal(r.status, 0);
  assert.ok(r.stdout.includes('API_KEY=[REDACTED]'));
  assert.ok(!r.stdout.includes('secret123'));
  assert.equal(fs.existsSync(path.join(p.root, '.faber-output')), false);
});

test('command_output/AC-18: a nested folder of a fresh repo logs to the git root, which ignores itself', () => {
  const p = project({ 'packages/app/README.md': '# app\n' });
  execFileSync('git', ['init', '-q', p.root]);
  const r = gen(p, lines(100, (i) => `row ${i}`), [], path.join(p.root, 'packages', 'app'));
  assert.equal(r.status, 0);
  assert.equal(logsOf(p.root).length, 1);
  assert.equal(fs.readFileSync(path.join(p.root, '.faber-output', '.gitignore'), 'utf8').split('\n')[1], '*');
  const status = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: p.root, encoding: 'utf8' });
  assert.ok(!status.includes('.faber-output'), status);
});

test('command_output/AC-06: a large plain-text query prints a head/tail Preview Card', () => {
  const p = project();
  const r = gen(p, lines(300, (i) => `entry ${i} ${'x'.repeat(160)}`));
  assert.equal(r.status, 0);
  const out = r.stdout;
  assert.match(out.split('\n')[0], /^OUTPUT OFFLOADED \| exit=0 \| kind=text \| 300 lines \| [\d.]+ KB \|.*saved: .*\.log$/);
  assert.ok(out.includes('--- first 5 lines ---\nentry 1 '));
  assert.ok(out.includes('--- 290 lines omitted ---'));
  assert.ok(out.includes('--- last 5 lines ---\nentry 296 '));
  assert.ok(out.includes('search or read the saved file'));
  assert.ok(fs.existsSync(savedPath(out)!));
});

test('command_output/AC-10: a large failure shows matching error lines and a 10-line tail', () => {
  const p = project();
  const r = gen(p, `${lines(400, (i) => (i === 210 || i === 215 ? `AssertionError: expected ${i}` : `ok ${i}`))} process.exitCode = 1;`);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^FAIL \(OFFLOADED\) \| exit=1 \| kind=text \| 400 lines/);
  assert.ok(r.stdout.includes('L210: AssertionError: expected 210\nL215: AssertionError: expected 215'));
  assert.ok(r.stdout.includes('--- last 10 lines ---\nok 391\n'));
});

/** `count` lines of text that are exactly `bytes` long together. */
function textFile(count: number, bytes: number, special: Record<number, string> = {}): string {
  const all = Array.from({ length: count }, (_, i) => special[i + 1] ?? `# Part ${i + 1} `.padEnd(Math.floor(bytes / count) - 1, 'x'));
  const text = `${all.join('\n')}\n`;
  return `${text.slice(0, -1)}${'y'.repeat(bytes - text.length)}\n`;
}

test('command_output/AC-02: a file read is printed unchanged and not saved, whatever its number of lines', () => {
  const file = textFile(300, 20_000, { 120: 'API_KEY=abc123def456', 130: '\u001b[31mred\u001b[0m' });
  const p = project({ 'notes.md': file });
  const cat = fs.existsSync('/bin/cat') ? '/bin/cat' : 'cat';
  for (const command of [['sed', '-n', '100,250p'], ['cat'], ['head', '-n', '200'], ['tail', '-n', '200'], ['nl'], [cat]]) {
    const direct = execFileSync(command[0], [...command.slice(1), 'notes.md'], { cwd: p.root, encoding: 'utf8' });
    const r = output(p, ['--', ...command, 'notes.md']);
    // `nl` puts a number in front, so its line is no assignment at a line start; the redaction rule itself is AC-10's.
    const expected = direct.replace('\u001b[31mred\u001b[0m', 'red').replace(/^API_KEY=.*$/m, 'API_KEY=[REDACTED]');
    assert.equal(r.stdout, expected, command.join(' '));
    assert.equal(r.status, 0);
  }
  assert.deepEqual(logsOf(p.root), []);
});

test('command_output/AC-02: a file read above the limit, or of a binary file, gets a Preview Card', () => {
  const p = project({ 'fits.txt': textFile(300, 30_000), 'over.txt': textFile(300, 30_001) });
  fs.writeFileSync(path.join(p.root, 'image.png'), Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(10_000)]));
  assert.equal(output(p, ['--', 'cat', 'fits.txt']).stdout, fs.readFileSync(path.join(p.root, 'fits.txt'), 'utf8'));
  assert.deepEqual(logsOf(p.root), []);
  for (const name of ['over.txt', 'image.png']) {
    const r = output(p, ['--', 'cat', name]);
    assert.match(r.stdout, /^OUTPUT OFFLOADED/);
    assert.deepEqual(fs.readFileSync(savedPath(r.stdout)!), fs.readFileSync(path.join(p.root, name)));
  }
});

test('command_output/AC-02: max_read_bytes moves the limit for file reads, and a larger max_bytes wins', () => {
  const p = project({ 'small.txt': textFile(300, 20_000), 'large.txt': textFile(300, 50_000), '.faber-output.json': '{ "max_read_bytes": 5000 }' });
  assert.match(output(p, ['--', 'cat', 'small.txt']).stdout, /^OUTPUT OFFLOADED/);
  assert.equal(output(p, ['--max-bytes', '60000', '--', 'cat', 'large.txt']).stdout, fs.readFileSync(path.join(p.root, 'large.txt'), 'utf8'));
  assert.equal(output(p, ['--max-read-bytes', '20000', '--', 'cat', 'small.txt']).stdout, fs.readFileSync(path.join(p.root, 'small.txt'), 'utf8'));
});

test('command_output/AC-02: an explicit mode turns the rule for file reads off', () => {
  const p = project({ 'notes.txt': textFile(300, 20_000) });
  for (const [mode, start] of [['general', /^OUTPUT OFFLOADED/], ['check', /^PASS/]] as const) {
    const r = output(p, ['--mode', mode, '--', 'cat', 'notes.txt']);
    assert.match(r.stdout, start);
    assert.equal(fs.readFileSync(savedPath(r.stdout)!, 'utf8'), fs.readFileSync(path.join(p.root, 'notes.txt'), 'utf8'));
  }
});

test('command_output/AC-10: a failing TAP run shows its failed tests, not an outline of its # lines', () => {
  const p = project();
  const r = gen(p, `for (let i = 1; i <= 300; i++) {
    console.log('# Subtest: reports error ' + i);
    console.log((i === 210 ? 'not ok ' : 'ok ') + i + ' - reports error ' + i);
    if (i <= 20) console.log('\\u2714 rejects a failed login ' + i);
  }
  process.exitCode = 1;`);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^FAIL \(OFFLOADED\) \| exit=1 \| kind=text/);
  assert.ok(r.stdout.includes('--- matching error lines (1) ---\nL440: not ok 210 - reports error 210\n'));
  assert.ok(!r.stdout.includes('markdown outline'));
});

/** The lines of the error section of a card. */
const errorSection = (card: string): string[] => card.split(/--- matching error lines \(\d+\) ---\n/)[1].split('\n---')[0].split('\n');

test('command_output/AC-10: real errors come before lines that only mention a failure', () => {
  const p = project();
  const r = gen(p, `for (let i = 1; i <= 30; i++) console.log(' > suite ' + i + ' (7 tests | 7 failed)');
    for (let i = 1; i <= 100; i++) console.log('    at step ' + i);
    console.log('TypeError: take is not a number'); console.log('src/a.ts(3,4): error TS2322: wrong type');
    process.exitCode = 1;`);
  const shown = errorSection(r.stdout);
  assert.ok(shown.includes('L131: TypeError: take is not a number'));
  assert.ok(shown.includes('L132: src/a.ts(3,4): error TS2322: wrong type'));
});

test('command_output/AC-11: a repeated error is shown once with its count, before rarer ones', () => {
  const p = project();
  const r = gen(p, `for (let i = 1; i <= 15; i++) console.log('AssertionError: case ' + i);
    for (let i = 1; i <= 104; i++) { console.log('Error: record is not valid'); console.log('    at read'); }
    process.exitCode = 1;`);
  const shown = errorSection(r.stdout);
  assert.deepEqual(shown.filter((l) => l.includes('record is not valid')), ['L16: (104x) Error: record is not valid']);
  assert.equal(shown.length, 10);
});

test('command_output/AC-11: an indented error is shown below its heading, equal findings of two files stay apart', () => {
  const p = project();
  const r = gen(p, `for (let f = 1; f <= 60; f++) {
    console.log('/repo/src/file' + f + '.ts');
    console.log('  30:14  warning  No magic number');
    if (f === 20 || f === 40) console.log('  291:1  error  File has too many lines');
    console.log('');
  }
  process.exitCode = 1;`);
  assert.deepEqual(errorSection(r.stdout), [
    'L58: /repo/src/file20.ts', 'L60:   291:1  error  File has too many lines',
    'L119: /repo/src/file40.ts', 'L121:   291:1  error  File has too many lines',
  ]);
});

test('command_output/AC-11: an error is shown below the failed test named right above it', () => {
  const p = project();
  const r = gen(p, `for (let i = 1; i <= 7; i++) {
    console.log(' FAIL  test/a.test.ts > case ' + i); console.log('AssertionError: expected ' + (i < 3 ? 'same' : i));
    for (let l = 1; l <= 20; l++) console.log('- line ' + l);
  }
  process.exitCode = 1;`);
  const shown = errorSection(r.stdout);
  assert.deepEqual(shown.slice(0, 6), ['L1:  FAIL  test/a.test.ts > case 1', 'L2: AssertionError: expected same', 'L23:  FAIL  test/a.test.ts > case 2', 'L24: AssertionError: expected same', 'L45:  FAIL  test/a.test.ts > case 3', 'L46: AssertionError: expected 3']);
  assert.deepEqual(shown.slice(-2), ['L133:  FAIL  test/a.test.ts > case 7', 'L134: AssertionError: expected 7']);
});

test('command_output/AC-11: the last matching line, often the summary, is kept', () => {
  const p = project();
  const r = gen(p, `for (let i = 1; i <= 50; i++) console.log('Error: problem ' + i);
    console.log(' Tests  50 failed | 377 passed');
    for (let i = 1; i <= 20; i++) console.log('notice ' + i);
    process.exitCode = 1;`);
  const shown = errorSection(r.stdout);
  assert.equal(shown.length, 10);
  assert.equal(shown[9], 'L51:  Tests  50 failed | 377 passed');
});

test('command_output/AC-07: clean large JSON gets a shape and sample card and a valid JSON file', () => {
  const p = project();
  const r = gen(p, `console.log(JSON.stringify(Array.from({ length: 200 }, (_, i) =>
    ({ id: i, name: 'item ' + i, tags: ['a', 'b'], meta: { ok: true } }))));`);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /kind=json/);
  const shape = r.stdout.split('--- json shape ---\n')[1].split('\n--- sample')[0].split('\n');
  assert.ok(shape.length <= 30);
  assert.equal(shape[0], 'array[200] of:');
  assert.ok(r.stdout.includes('--- sample (first item) ---\n{\n  "id": 0,'));
  const saved = fs.readFileSync(savedPath(r.stdout)!, 'utf8');
  assert.equal(JSON.parse(saved)[199].name, 'item 199');
  assert.ok(savedPath(r.stdout)!.endsWith('.json'));
});

test('command_output/AC-07: large NDJSON gets the first record shape and the record count', () => {
  const p = project();
  const script = lines(500, (i) => JSON.stringify({ seq: i, level: 'info', msg: 'event number ' + i }));
  const r = gen(p, script);
  assert.match(r.stdout, /^OUTPUT OFFLOADED \| exit=0 \| kind=ndjson/);
  assert.ok(r.stdout.includes('--- ndjson: 500 records; shape of the first record ---'));
  assert.ok(r.stdout.includes('  seq: number'));
  const saved = savedPath(r.stdout)!;
  assert.ok(saved.endsWith('.json'));
  const records = fs.readFileSync(saved, 'utf8').trimEnd().split('\n').map((line) => JSON.parse(line));
  assert.equal(records.length, 500);
  assert.equal(records[499].seq, 500);

  const passing = gen(p, script, ['--mode=check']);
  assert.equal(passing.status, 0);
  assert.match(passing.stdout, /^PASS /);
  assert.ok(savedPath(passing.stdout)!.endsWith('.json'));

  const failing = gen(p, `${script} process.exitCode = 42;`, ['--mode=check']);
  assert.equal(failing.status, 42);
  assert.match(failing.stdout, /^FAIL \(OFFLOADED\) \| exit=42 \| kind=ndjson/);
  assert.match(failing.stdout, /--- first stdout record ---/);
  assert.ok(savedPath(failing.stdout)!.endsWith('.json'));
});

test('command_output/AC-07, AC-09: malformed and non-UTF-8 structured text use log captures', () => {
  const p = project();
  for (const script of [
    `process.stdout.write('[{"status":"ok"},');`,
    `process.stdout.write(Buffer.concat([Buffer.from('{"label":"'), Buffer.from([0xc0]), Buffer.from('"}')]));`,
    `process.stdout.write(Buffer.concat([Buffer.from([0xa0]), Buffer.from('{"id":1}\\n{"id":2}\\n')]));`,
  ]) {
    const r = gen(p, script, ['--max-bytes=1']);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /kind=text/);
    assert.ok(savedPath(r.stdout)!.endsWith('.log'));
  }
});

test('command_output/AC-26: failed JSON and NDJSON put matching stderr first and save one combined log', () => {
  const generators = [
    `console.log(JSON.stringify(Array(300).fill({ status: 'ok', id: 2 })));`,
    `for (let i = 0; i < 300; i++) console.log(JSON.stringify({ status: 'ok', id: i }));`,
  ];
  for (const generate of generators) {
    const p = project();
    const r = gen(p, `${generate}
      setTimeout(() => {
        console.error('some contextual failure information');
        console.error('Error: batch write failed');
        console.error('PASSWORD=synthetic_mixed_secret');
        process.exitCode = 42;
      }, 25);`, ['--mode=check']);
    assert.equal(r.status, 42);
    assert.match(r.stdout, /^FAIL \(OFFLOADED\) \| exit=42 \| kind=text/);
    assert.match(r.stdout, /original structured stdout may be unrecoverable/i);
    assert.doesNotMatch(r.stdout, /sample|"status"|synthetic_mixed_secret/);
    const diagnostic = /^--- stderr diagnostics ---\nL(\d+): Error: batch write failed$/m.exec(r.stdout);
    assert.ok(diagnostic);
    const saved = savedPath(r.stdout)!;
    assert.ok(saved.endsWith('.log'));
    assert.deepEqual(logsOf(p.root).map((file) => fs.realpathSync(file)), [saved]);
    const body = fs.readFileSync(saved, 'utf8');
    assert.equal(body.split('\n')[Number(diagnostic[1]) - 1], 'Error: batch write failed');
    assert.match(body, /"status":"ok"/);
    assert.match(body, /PASSWORD=\[REDACTED\]/);
    assert.doesNotMatch(body, /synthetic_mixed_secret/);
  }
});

test('command_output/AC-27: a successful check shows an early stderr warning before ordinary output', async () => {
  const p = project();
  const run = startRun(p, `
    import fs from 'node:fs';
    for (let i = 0; i < 80; i++) {
      if (i === 45) console.error('DeprecationWarning: old api');
      else console.error('notice ' + i + ' ' + 'x'.repeat(150));
    }
    const deadline = Date.now() + 4000;
    const timer = setInterval(() => {
      if (fs.existsSync('continue')) {
        clearInterval(timer);
        console.log(JSON.stringify({ ok: true }));
      } else if (Date.now() > deadline) process.exit(99);
    }, 10);
  `, ['--mode=check']);
  await waitFor(() => logsOf(p.root).some((file) => file.endsWith('.stderr.part')));
  writeFiles(p.root, { continue: '' });
  const r = await run.done;
  assert.equal(r.code, 0);
  assert.match(r.stdout, /^OUTPUT OFFLOADED \| exit=0 \| kind=text/);
  assert.match(r.stdout, /^--- stderr diagnostics ---\nL46: DeprecationWarning: old api$/m);
  const saved = savedPath(r.stdout)!;
  assert.ok(saved.endsWith('.log'));
  assert.deepEqual(logsOf(p.root).map((file) => fs.realpathSync(file)), [saved]);
  const lines = fs.readFileSync(saved, 'utf8').trimEnd().split('\n');
  assert.equal(lines[45], 'DeprecationWarning: old api');
  assert.equal(lines.at(-1), '{"ok":true}');
});

test('command_output/AC-27: stderr whitespace and final fragments differ from wrapper warnings', () => {
  const p = project({ '.faber-output.json': '{"redact_secrets": false}' });
  const clean = `console.log(JSON.stringify({ done: true }));`;
  const flags = ['--mode=check', '--max-bytes=1'];
  const wrapperOnly = gen(p, clean, flags);
  assert.equal(wrapperOnly.status, 0);
  assert.match(wrapperOnly.stdout, /^PASS /);
  assert.match(wrapperOnly.stderr, /Ignored project/);
  assert.ok(savedPath(wrapperOnly.stdout)!.endsWith('.json'));

  const whitespace = gen(p, `${clean} process.stderr.write('  \t');`, flags);
  assert.match(whitespace.stdout, /^OUTPUT OFFLOADED \| exit=0 \| kind=text/);
  assert.ok(savedPath(whitespace.stdout)!.endsWith('.log'));

  const fragment = gen(p, `${clean} setTimeout(() => process.stderr.write('warning fragment'), 20);`, flags);
  const file = savedPath(fragment.stdout)!;
  assert.match(fragment.stdout, /^L2: warning fragment$/m);
  assert.ok(file.endsWith('.log'));
  assert.equal(fs.readFileSync(file, 'utf8'), '{"done":true}\nwarning fragment');
});

test('command_output/AC-28: capped mixed output marks partial and post-cap diagnostics as unavailable', () => {
  const p = project();
  const r = gen(p, `
    console.error('Error: retained detail');
    setTimeout(() => {
      console.log('{"rows":[');
      setTimeout(() => {
        console.error('Error: crossing cap ' + 'a'.repeat(220));
        console.error('Error: after cap');
        console.log('1]}');
        process.exitCode = 42;
      }, 20);
    }, 20);
  `, ['--max-capture-mb', String(128 / (1024 * 1024))]);
  assert.equal(r.status, 42);
  assert.match(r.stdout, /TRUNCATED_AT_CAPTURE_CAP/);
  const retained = /^L(\d+): Error: retained detail$/m.exec(r.stdout);
  assert.ok(retained);
  assert.match(r.stdout, /^\[not saved\]: Error: crossing cap/m);
  assert.match(r.stdout, /^\[not saved\]: Error: after cap$/m);
  const saved = savedPath(r.stdout)!;
  const body = fs.readFileSync(saved, 'utf8');
  assert.ok(saved.endsWith('.log'));
  assert.equal(Buffer.byteLength(body), 128);
  assert.equal(body.split('\n')[Number(retained[1]) - 1], 'Error: retained detail');
  assert.doesNotMatch(body, /Error: after cap/);
});

test('command_output/AC-28: an interleaved stderr line does not claim a combined file line', () => {
  const p = project();
  const r = gen(p, `
    process.stdout.write(JSON.stringify({ text: 'a'.repeat(20000) }));
    setTimeout(() => console.error('Error: inside a long stdout line'), 50);
  `);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^\[not saved\]: Error: inside a long stdout line$/m);
  const saved = savedPath(r.stdout)!;
  assert.ok(saved.endsWith('.log'));
  const body = fs.readFileSync(saved, 'utf8');
  assert.match(body, /aError: inside a long stdout line\n/);
});

test('command_output/AC-28: interrupted mixed captures keep diagnostics and finalize a text log', async () => {
  const p = project();
  const run = startRun(p, `
    console.log(JSON.stringify(Array(900).fill({ status: 'ok' })));
    console.error('Error: pending interruption');
    const owner = process.ppid;
    process.on('SIGTERM', () => process.exit(143));
    setInterval(() => { if (process.ppid !== owner) process.exit(0); }, 50);
  `);
  await waitFor(() => logsOf(p.root).some((f) => fs.readFileSync(f, 'utf8').includes('Error: pending interruption')));
  run.child.kill('SIGTERM');
  const r = await run.done;
  assert.equal(r.code, 143);
  assert.match(r.stdout, /^INTERRUPTED \| exit=143 \| kind=text/);
  assert.match(r.stdout, /Error: pending interruption/);
  assert.doesNotMatch(r.stdout, /sample|"status"/);
  const saved = savedPath(r.stdout)!;
  assert.ok(saved.endsWith('.log'));
  assert.deepEqual(logsOf(p.root).map((file) => fs.realpathSync(file)), [saved]);
});

test('command_output/AC-29: mixed output warns without a path after storage or finalization failure', () => {
  const p = project();
  fs.mkdirSync(path.join(p.root, '.faber-output'));
  fs.writeFileSync(path.join(p.root, '.faber-output', 'logs'), 'not a directory');
  const script = `console.log(JSON.stringify(Array(300).fill({ status: 'ok' })));
    console.error('Error: unable to complete batch'); process.exitCode = 42;`;
  const unsafe = gen(p, script);

  const withFault = project({ 'fault.mjs': `import fs from 'node:fs';
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (String(to).endsWith('.log')) throw new Error('injected finalization failure');
      return rename(from, to);
    };` });
  const failed = spawnSync(NODE, ['--import', './fault.mjs', BIN, 'run', '--', NODE, '-e', script], {
    cwd: withFault.root, encoding: 'utf8', timeout: 10_000,
    env: { ...process.env, HOME: withFault.home, FABER_USER_HOME: withFault.home },
  });
  assert.ifError(failed.error);
  assert.deepEqual(logsOf(withFault.root), []);

  for (const result of [unsafe, failed]) {
    assert.equal(result.status, 42);
    assert.match(result.stdout, /^FAIL .*output not saved/m);
    assert.match(result.stdout, /WARNING: The log could not be saved/);
    assert.match(result.stdout, /^\[not saved\]: Error: unable to complete batch$/m);
    assert.doesNotMatch(result.stdout, /\| saved:|^L\d+:/m);
  }
});

test('command_output/AC-34: short mixed output remains direct and existing captures stay readable', () => {
  const p = project();
  const first = gen(p, `console.log(JSON.stringify({ before: true }));`, ['--max-bytes=1']);
  const legacy = savedPath(first.stdout)!;
  const legacyBytes = '{"before":true}\nprevious stderr\n';
  fs.writeFileSync(legacy, legacyBytes);
  const script = `console.log(JSON.stringify({ ok: 'é' }));
    process.stderr.write('err\\n');`;
  const short = gen(p, script, ['--max-lines=2', '--max-bytes=16']);
  assert.equal(short.status, 0);
  assert.deepEqual(short.stdout.trimEnd().split('\n').sort(), ['err', '{"ok":"é"}']);
  assert.deepEqual(logsOf(p.root).map((file) => fs.realpathSync(file)), [legacy]);
  for (const args of [['--max-lines=1', '--max-bytes=16'], ['--max-lines=2', '--max-bytes=15']]) {
    const long = gen(p, script, args);
    assert.match(long.stdout, /stderr diagnostics/);
    assert.ok(savedPath(long.stdout)!.endsWith('.log'));
    assert.equal(fs.readFileSync(legacy, 'utf8'), legacyBytes);
  }
});

test('command_output/AC-07: large Markdown gets a heading outline and opening snippet', () => {
  const p = project();
  const body = `# Guide\\n\\nIntro paragraph.\\n\\n\`\`\`\\n# not a heading\\n\`\`\`\\n\\n## Install\\n${'text line\\n'.repeat(700)}## Usage\\nmore\\n`;
  const r = gen(p, `process.stdout.write("${body}");`);
  assert.match(r.stdout, /kind=markdown/);
  assert.ok(r.stdout.includes('--- markdown outline (3 headings) ---\n# Guide\n  ## Install\n  ## Usage\n--- opening ---\n# Guide'));
  assert.ok(savedPath(r.stdout)!.endsWith('.md'));
});

test('command_output/AC-08: binary stdout is saved verbatim with a binary card', () => {
  const p = project();
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(12 * 1024, 7)]);
  fs.writeFileSync(path.join(p.root, 'img.bin'), png);
  const r = gen(p, `import fs from 'node:fs'; process.stdout.write(fs.readFileSync('img.bin'));`);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^OUTPUT OFFLOADED \| exit=0 \| kind=binary \(image\/png\) \| 12\.0 KB/);
  assert.ok(!r.stdout.includes('\x89PNG'));
  const saved = savedPath(r.stdout)!;
  assert.ok(saved.endsWith('.png'));
  assert.ok(fs.readFileSync(saved).equals(png));
});

test('command_output/AC-08: a stray Latin-1 byte stays text, previewed with a replacement char, saved raw', () => {
  const p = project();
  const r = gen(p, `const out = []; for (let i = 1; i <= 100; i++) out.push(Buffer.from('caf' + (i === 1 ? '\\xe9' : 'e') + ' ' + i + '\\n', 'latin1')); process.stdout.write(Buffer.concat(out));`);
  assert.match(r.stdout, /kind=text/);
  assert.ok(r.stdout.includes('caf� 1'));
  assert.ok(fs.readFileSync(savedPath(r.stdout)!).includes(Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x20])));
});

test('command_output/AC-09: --mode check turns an unknown script into a PASS line', () => {
  const p = project();
  fakeTool(path.join(p.root, 'scripts'), 'verify.sh', 200);
  const r = output(p, ['--mode', 'check', '--', './scripts/verify.sh']);
  assert.match(r.stdout, /^PASS \| exit=0 \| 200 lines/);
  assert.equal(r.stdout.trim().split('\n').length, 1);
});

test('command_output/AC-06: preview lines are clamped to 200 chars, saved lines stay whole', () => {
  const p = project();
  const r = gen(p, lines(60, (i) => String(i % 10).repeat(500)));
  const shown = r.stdout.split('--- first 5 lines ---\n')[1].split('\n')[0];
  assert.equal(shown.length, 200);
  assert.ok(shown.endsWith(' …[truncated]'));
  assert.equal(fs.readFileSync(savedPath(r.stdout)!, 'utf8').split('\n')[0].length, 500);
});

test('command_output/AC-12: offloaded logs and cards redact secrets, count them, and keep ordinary identifiers', () => {
  const p = project();
  const r = gen(p, `console.log('Authorization: Bearer abcdefghijklmnop123456'); console.log('API_KEY=secret123'); console.log('cache_key=abc123'); console.log('PRIMARY_KEY=id');
    ${lines(96, (i) => `line ${i}`)} console.log('API_KEY=secret123');`);
  assert.match(r.stdout.split('\n')[0], /redacted=3/);
  const saved = fs.readFileSync(savedPath(r.stdout)!, 'utf8');
  for (const text of [saved, r.stdout]) {
    assert.ok(!text.includes('secret123') && !text.includes('abcdefghijklmnop123456'));
    assert.ok(text.includes('cache_key=abc123') && text.includes('PRIMARY_KEY=id'));
  }
  assert.ok(saved.includes('API_KEY=[REDACTED]') && saved.includes('Bearer [REDACTED]'));
});

test('command_output/AC-14: --no-redact keeps secrets verbatim', () => {
  const p = project();
  const r = gen(p, `console.log('API_KEY=literal123'); ${lines(99, (i) => `line ${i}`)}`, ['--no-redact']);
  assert.ok(fs.readFileSync(savedPath(r.stdout)!, 'utf8').includes('API_KEY=literal123'));
});

test('command_output/AC-14, AC-30: masking authority applies to both streams and capture sizes', () => {
  const expectedSettings = [
    { user: undefined, project: undefined, source: 'default', enabled: true },
    { user: undefined, project: true, source: 'project', enabled: true },
    { user: undefined, project: false, source: 'default', enabled: true },
    { user: true, project: undefined, source: 'user', enabled: true },
    { user: true, project: true, source: 'project', enabled: true },
    { user: true, project: false, source: 'user', enabled: true },
    { user: false, project: undefined, source: 'user', enabled: false },
    { user: false, project: true, source: 'project', enabled: true },
    { user: false, project: false, source: 'user', enabled: false },
  ] as const;
  for (const setting of expectedSettings) {
    const p = project();
    const userConfig = JSON.stringify({ redact_secrets: setting.user });
    const projectConfig = JSON.stringify({ redact_secrets: setting.project });
    writeFiles(p.home, { '.faber/output/config.json': userConfig });
    writeFiles(p.root, { '.faber-output.json': projectConfig });
    const script = `console.log('PASSWORD=synthetic_stdout'); console.error('API_TOKEN=synthetic_stderr');
      process.exitCode = 23;`;
    for (const optOut of [false, true]) {
      const flags = optOut ? { redact_secrets: false } : {};
      const enabled = !optOut && setting.enabled;
      const source = optOut ? 'cli' : setting.source;
      const config = loadOutputConfig(p.root, flags, p.home);
      assert.equal(config.redact_secrets, enabled);
      assert.equal(config.redactionSource, source);
      assert.equal(config.ignoredProjectRedactionDisable, setting.project === false);

      const args = optOut ? ['--no-redact'] : [];
      const warnings = [];
      if (setting.project === false) warnings.push(/Ignored project redact_secrets: false/);
      if (!enabled) warnings.push(optOut ? /Text masking is off \(--no-redact\)/ : /Text masking is off \(user config\)/);

      const priorLogs = logsOf(p.root);
      const short = gen(p, script, args);
      assert.equal(short.status, 23);
      assert.deepEqual(logsOf(p.root), priorLogs);
      const long = gen(p, script, [...args, '--max-bytes=1']);
      assert.equal(long.status, 23);
      assert.equal(logsOf(p.root).length, priorLogs.length + 1);
      assert.match(long.stdout, /exit=23 \| kind=text \| 2 lines/);
      const retained = fs.readFileSync(savedPath(long.stdout)!, 'utf8');
      for (const result of [short, long]) {
        const messages = result.stderr.trim() ? result.stderr.trim().split('\n') : [];
        assert.equal(messages.length, warnings.length);
        warnings.forEach((warning, index) => assert.match(messages[index], warning));
        assert.doesNotMatch(result.stderr, /synthetic_stdout|synthetic_stderr/);
      }
      for (const content of [short.stdout, long.stdout, retained]) {
        assert.ok(content.includes(enabled ? 'PASSWORD=[REDACTED]' : 'PASSWORD=synthetic_stdout'));
        assert.ok(content.includes(enabled ? 'API_TOKEN=[REDACTED]' : 'API_TOKEN=synthetic_stderr'));
        if (enabled) assert.doesNotMatch(content, /synthetic_stdout|synthetic_stderr/);
        assert.doesNotMatch(content, /Text masking is off|Ignored project/);
      }
    }
    assert.equal(fs.readFileSync(path.join(p.home, '.faber/output/config.json'), 'utf8'), userConfig);
    assert.equal(fs.readFileSync(path.join(p.root, '.faber-output.json'), 'utf8'), projectConfig);
  }
});

test('command_output/AC-14: both opt-out sources warn on an empty run', () => {
  const p = project();
  writeFiles(p.home, { '.faber/output/config.json': '{"redact_secrets": false}' });
  const userOptOut = gen(p, 'process.exitCode = 25');
  assert.equal(userOptOut.status, 25);
  assert.equal(userOptOut.stdout, '');
  assert.match(userOptOut.stderr, /Text masking is off \(user config\)/);
  const cliOptOut = gen(p, 'process.exitCode = 25', ['--no-redact']);
  assert.equal(cliOptOut.status, 25);
  assert.equal(cliOptOut.stdout, '');
  assert.match(cliOptOut.stderr, /Text masking is off \(--no-redact\)/);
  assert.deepEqual(logsOf(p.root), []);
});

test('command_output/AC-16, AC-30: invalid masking settings fail before spawn even with a per-run override', () => {
  for (const layer of ['project', 'user']) {
    const p = project();
    const configPath = layer === 'project' ? '.faber-output.json' : '.faber/output/config.json';
    writeFiles(layer === 'project' ? p.root : p.home, { [configPath]: '{"redact_secrets": "false"}' });
    const r = gen(p, "import fs from 'node:fs'; fs.writeFileSync('spawn-marker', 'unexpected');", ['--no-redact']);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /redact_secrets must be true or false/);
    assert.doesNotMatch(r.stderr, /Text masking is off/);
    assert.equal(fs.existsSync(path.join(p.root, 'spawn-marker')), false);
    assert.equal(fs.existsSync(path.join(p.root, '.faber-output')), false);
  }
});

test('command_output/AC-32: ambiguous counters and numeric credentials are masked without changing ordinary counts', () => {
  const p = project();
  const script = `console.log('tokens: 12345'); console.error('TokenCount: 880');
    console.log('PASSWORD=1234567'); console.error('API_TOKEN=7890123');
    console.log('PASSWORD=synthetic_credential'); console.error('items: 42');`;
  const short = gen(p, script);
  const long = gen(p, script, ['--max-bytes=1']);
  assert.equal(short.status, 0);
  assert.equal(long.status, 0);
  assert.match(long.stdout, /redacted=5/);
  for (const content of [short.stdout, long.stdout, fs.readFileSync(savedPath(long.stdout)!, 'utf8')]) {
    assert.doesNotMatch(content, /tokens: 12345|TokenCount: 880|PASSWORD=1234567|API_TOKEN=7890123|PASSWORD=synthetic_credential/);
    assert.match(content, /items: 42/);
  }
});

test('command_output/AC-15: token-based check-command matching', () => {
  const p = project({ '.faber-output.json': JSON.stringify({ check_commands: ['my-verify', 'test'] }) });
  fakeTool(path.join(p.root, 'scripts'), 'my-verify', 200);
  for (const name of ['npx', 'cargo', 'npm', 'git']) fakeTool(p.bin, name, 200);
  for (const argv of [['./scripts/my-verify'], ['npx', 'vitest'], ['cargo', 'test'], ['npm', 'run', 'test:unit']]) {
    const r = output(p, ['--', ...argv]);
    assert.match(r.stdout, /^PASS \| exit=0 \| 200 lines/, argv.join(' '));
  }
  const general = output(p, ['--', 'git', 'log', '--grep=test']);
  assert.match(general.stdout, /^OUTPUT OFFLOADED/);
});

test('command_output/AC-15: config precedence is CLI > project > global > defaults', () => {
  const p = project();
  fs.mkdirSync(path.join(p.home, '.faber', 'output'), { recursive: true });
  fs.writeFileSync(path.join(p.home, '.faber', 'output', 'config.json'), JSON.stringify({ max_lines: 15 }));
  const script = lines(20, (i) => `n${i}`);
  assert.match(gen(p, script).stdout, /^OUTPUT OFFLOADED/);
  fs.writeFileSync(path.join(p.root, '.faber-output.json'), JSON.stringify({ max_lines: 25 }));
  assert.ok(gen(p, script).stdout.startsWith('n1\n'));
  assert.match(gen(p, script, ['--max-lines', '10']).stdout, /^OUTPUT OFFLOADED/);
});

test('command_output/AC-17, AC-16: capture cap follows max_total_mb; invalid values fail fast without running', () => {
  const p = project({ '.faber-output.json': JSON.stringify({ max_total_mb: 5 }) });
  assert.equal(loadOutputConfig(p.root, {}, p.home).max_capture_mb, 5);
  const ok = output(p, ['--', 'echo', 'hello']);
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout, 'hello\n');

  const marker = path.join(p.root, 'ran');
  const touch = ['--', NODE, '-e', `require('fs').writeFileSync(${JSON.stringify(marker)}, '')`];
  fs.writeFileSync(path.join(p.root, '.faber-output.json'), JSON.stringify({ max_lines: -10 }));
  const negative = output(p, touch);
  assert.equal(negative.status, 2);
  assert.match(negative.stderr, /max_lines must be a positive integer/);
  fs.writeFileSync(path.join(p.root, '.faber-output.json'), JSON.stringify({ max_capture_mb: 30, max_total_mb: 20 }));
  const capped = output(p, touch);
  assert.equal(capped.status, 2);
  assert.match(capped.stderr, /max_capture_mb .*max_total_mb/);
  assert.equal(fs.existsSync(marker), false);
  assert.equal(fs.existsSync(path.join(p.root, '.faber-output')), false);
  assert.throws(() => loadOutputConfig(p.root, {}, p.home), OutputConfigError);
});

test('command_output/AC-17: output past max_capture_mb is drained, capped on disk, and keeps its tail and exit code', () => {
  const p = project();
  const r = gen(p, `const line = 'y'.repeat(1023) + '\\n'; let n = 0;
    const write = () => { while (n < 3 * 1024) { n++; if (!process.stdout.write(line)) return process.stdout.once('drain', write); }
      process.stdout.write('FINAL_ERROR_LINE\\n'); process.exitCode = 1; }; write();`, ['--max-capture-mb', '1']);
  assert.equal(r.status, 1);
  assert.match(r.stdout.split('\n')[0], /TRUNCATED_AT_CAPTURE_CAP/);
  assert.ok(r.stdout.includes('[not saved]: FINAL_ERROR_LINE'));
  assert.equal(fs.statSync(savedPath(r.stdout)!).size, 1024 * 1024);
});

/** Peak resident memory of the wrapper itself, in KiB, on the same runtime as the comparison. */
function peakRss(args: string[], p: { root: string; home: string }): number {
  const program = "process.once('beforeExit', () => console.error('OUTPUT_PEAK_KIB=' + process.resourceUsage().maxRSS));";
  const probe = `data:text/javascript,${encodeURIComponent(program)}`;
  const result = spawnSync(NODE, ['--import', probe, BIN, 'run', ...args], {
    cwd: p.root,
    encoding: 'utf8',
    env: { ...process.env, HOME: p.home, FABER_USER_HOME: p.home },
    timeout: 15_000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0);
  const peak = Number(/OUTPUT_PEAK_KIB=(\d+)/.exec(result.stderr)?.[1]);
  assert.ok(peak > 0, 'measured the wrapper high-water mark');
  return peak;
}

test('command_output/AC-17: a 20 MB single-line valid JSON keeps memory bounded, caps the log, and falls back to a text card', () => {
  const p = project();
  fs.writeFileSync(
    path.join(p.root, 'big.mjs'),
    `const chunk = '"' + '1'.repeat(1000) + '",'; const size = Number(process.argv[2] || 20); let n = 0; process.stdout.write('{"items":[');
    const w = () => { while (n < size * 1024 * 1024) { n += chunk.length; if (!process.stdout.write(chunk)) return process.stdout.once('drain', w); } process.stdout.end('"end"]}'); }; w();`,
  );
  const r = output(p, ['--max-capture-mb', '1', '--', NODE, 'big.mjs']);
  assert.match(r.stdout.split('\n')[0], /kind=text \| 1 lines \| 20\.0 MB .*TRUNCATED_AT_CAPTURE_CAP/);
  assert.ok(r.stdout.split('\n').every((l) => l.length < 400), 'clamped preview');
  assert.equal(fs.statSync(savedPath(r.stdout)!).size, 1024 * 1024);
  // The absolute peak depends on the Node build (an idle Node process is ~40 MB); what streaming adds must stay small.
  const small = peakRss(['--max-capture-mb', '1', '--', NODE, 'big.mjs', '20'], p);
  const large = peakRss(['--max-capture-mb', '1', '--', NODE, 'big.mjs', '80'], p);
  assert.ok(large - small < 32 * 1024, `4× more output added ${large - small} KiB in the same Node runtime`);
});

function startRun(p: { root: string; home: string }, script: string, args: string[] = []) {
  const file = path.join(p.root, `run-${Math.random().toString(36).slice(2)}.mjs`);
  fs.writeFileSync(file, script);
  const child = spawn(TEST_BIN, [...BIN_ARGS, 'run', ...args, '--', NODE, file], { cwd: p.root, env: { ...process.env, HOME: p.home, FABER_USER_HOME: p.home } });
  let stdout = '';
  child.stdout.on('data', (c: Buffer) => (stdout += c.toString()));
  const deadline = setTimeout(() => child.kill('SIGTERM'), 12_000);
  deadline.unref();
  const done = new Promise<{ code: number | null; signal: NodeJS.Signals | null; stdout: string }>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code, signal, stdout }));
  }).finally(() => clearTimeout(deadline));
  return { child, done };
}

async function waitFor(check: () => boolean, ms = 10_000): Promise<void> {
  const until = Date.now() + ms;
  while (!check()) {
    if (Date.now() > until) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
}

const STREAMING = `let i = 0; const owner = process.ppid; process.on('SIGTERM', () => process.exit(143));
  setInterval(() => { if (process.ppid !== owner) process.exit(0); }, 50);
  setInterval(() => { for (let k = 0; k < 20; k++) console.log('tick ' + (++i)); }, 10);`;

test('command_output/AC-04: SIGTERM is forwarded, the partial log finalized, an INTERRUPTED card printed, exit 143', async () => {
  const p = project();
  const run = startRun(p, STREAMING);
  await waitFor(() => logsOf(p.root).some((f) => f.endsWith('.part')));
  run.child.kill('SIGTERM');
  const r = await run.done;
  assert.equal(r.code, 143);
  assert.match(r.stdout, /^INTERRUPTED \| exit=143 \| kind=text/);
  const saved = savedPath(r.stdout)!;
  assert.ok(fs.existsSync(saved) && saved.endsWith('.log'));
  assert.ok(!logsOf(p.root).some((f) => f.endsWith('.part')));
});

test('command_output/AC-13, AC-30, AC-32: protected partials mask chunked secrets and ambiguous counters', async () => {
  const p = project({ '.faber-output.json': '{"redact_secrets": false}' });
  writeFiles(p.home, { '.faber/output/config.json': '{"redact_secrets": true}' });
  const run = startRun(p, `process.stdout.write('API_KEY=top');
    setTimeout(() => { console.log('secret999'); console.log('tokens: 12345'); console.error('TokenCount: 880');
      console.error('PASSWORD=7890123'); console.log('items: 42'); ${STREAMING} }, 100);`);
  await waitFor(() => logsOf(p.root).some((f) => fs.statSync(f).size > 5000));
  run.child.kill('SIGKILL');
  await run.done;
  const files = logsOf(p.root);
  assert.ok(files.length > 0);
  const partial = files.map((f) => fs.readFileSync(f, 'utf8')).join('');
  assert.ok(!/secret999|tokens: 12345|TokenCount: 880|PASSWORD=7890123/.test(partial), 'partial contains unmasked fixture values');
  assert.match(partial, /API_KEY=\[REDACTED\]/);
  assert.match(partial, /tokens: \[REDACTED\]/);
  assert.match(partial, /TokenCount: \[REDACTED\]/);
  assert.match(partial, /items: 42/);
});

test('command_output/AC-20: pruning keeps a live run\'s partial log and removes a dead run\'s', async () => {
  const p = project();
  const dir = path.join(p.root, '.faber-output', 'logs');
  fs.mkdirSync(path.dirname(dir), { mode: 0o700 });
  fs.mkdirSync(dir, { mode: 0o700 });
  const dead = path.join(dir, '20261201T000000000Z-999999-00000000000000000000000000000000-dead.part');
  fs.writeFileSync(dead, 'partial');
  const a = startRun(p, `${STREAMING} setTimeout(() => process.exit(0), 1500);`, ['--max-logs', '2']);
  await waitFor(() => logsOf(p.root).some((f) => f.endsWith('.part') && f !== dead));
  for (let i = 0; i < 3; i++) assert.match(gen(p, lines(100, (n) => `b${n}`), ['--max-logs', '2']).stdout, /^OUTPUT OFFLOADED/);
  assert.ok(logsOf(p.root).some((f) => f.endsWith('.part') && f !== dead), 'run A is still being written');
  assert.equal(fs.existsSync(dead), false);
  const r = await a.done;
  assert.ok(fs.existsSync(savedPath(r.stdout)!));
});

test('command_output/AC-03: a missing command exits 2, an unknown binary 127, neither writes a log', () => {
  const p = project();
  const missing = output(p, []);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /Usage: faber-output run/);
  const unknown = output(p, ['--', 'nonexistent_binary_xyz']);
  assert.equal(unknown.status, 127);
  assert.equal(unknown.stderr.trim().split('\n').length, 1);
  assert.match(unknown.stderr, /could not start the command/);
  assert.equal(fs.existsSync(path.join(p.root, '.faber-output')), false);
});

test('command_output/AC-19: an unwritable logs folder still prints the card with a warning and keeps the exit code', () => {
  const p = project();
  fs.mkdirSync(path.join(p.root, '.faber-output'), { mode: 0o700 });
  fs.writeFileSync(path.join(p.root, '.faber-output', 'logs'), 'not a folder');
  const r = gen(p, `${lines(100, (i) => `row ${i}`)} process.exitCode = 1;`);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^FAIL \(OFFLOADED\) .*output not saved/);
  assert.match(r.stdout, /WARNING: The log could not be saved/);
  assert.ok(r.stdout.includes('row 100'));
});

test('command_output/AC-19: in the home folder without git, large output gets an in-memory card and nothing is written', () => {
  const home = tempDir('faber-output-bare-home-');
  const r = spawnSync(TEST_BIN, [...BIN_ARGS, 'run', '--', NODE, '-e', 'for (let i = 1; i <= 100; i++) console.log("row " + i)'], {
    cwd: home, encoding: 'utf8', env: { ...process.env, HOME: home, FABER_USER_HOME: home },
  });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^OUTPUT OFFLOADED .*output not saved/);
  assert.match(r.stdout, /WARNING: No safe project root found/);
  assert.deepEqual(fs.readdirSync(home), []);
});

test('command_output/AC-13: long-line secret split across 16 KB segment boundary is still redacted', () => {
  const p = project();
  const r = gen(p, `console.log('x'.repeat(16120) + ' Bearer ' + 'S'.repeat(600) + ' tail'); ${lines(60, (i) => `row ${i}`)}`);
  const saved = fs.readFileSync(savedPath(r.stdout)!, 'utf8');
  assert.ok(!saved.includes('S'.repeat(50)), 'secret continuation across segment must not leak');
  assert.ok(saved.includes('Bearer [REDACTED]'));
});

test('command_output/AC-18, AC-19: weak .gitignore blocks disk writes and logs use 0700/0600 permissions', () => {
  const p = project();
  fs.mkdirSync(path.join(p.root, '.faber-output'), { mode: 0o700 });
  fs.writeFileSync(path.join(p.root, '.faber-output', '.gitignore'), '*\n!logs/\n');
  const blocked = gen(p, lines(80, (i) => `row ${i}`));
  assert.equal(blocked.status, 0);
  assert.match(blocked.stdout, /WARNING: The log could not be saved/);

  const p2 = project();
  const ok = gen(p2, lines(80, (i) => `row ${i}`));
  const file = savedPath(ok.stdout)!;
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(path.dirname(file)).mode & 0o777, 0o700);
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  }
});

test('command_output/AC-08, AC-33: heavy stderr before PNG stdout keeps binary intact and saves redacted stderr log', () => {
  const p = project();
  const script = `for (let i = 1; i <= 80; i++) process.stderr.write('err ' + i + ' Bearer mysecret1234567890\\n');
     setTimeout(() => { process.stdout.write(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])); }, 25);`;
  const r = gen(p, script);
  assert.match(r.stdout.split('\n')[0], /kind=binary \(image\/png\)/);
  const binPath = savedPath(r.stdout)!;
  assert.ok(binPath.endsWith('.png'));
  assert.deepEqual(fs.readFileSync(binPath).subarray(0, 4), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const stderrMatch = /--- stderr \(saved: ([^)]+)\) ---/.exec(r.stdout);
  assert.ok(stderrMatch, 'expected companion stderr log path in binary card');
  const stderrLog = fs.readFileSync(stderrMatch[1], 'utf8');
  assert.ok(stderrLog.includes('err 80 Bearer [REDACTED]'));
  assert.doesNotMatch(r.stdout, /mysecret1234567890/);
  assert.ok(!stderrLog.includes('mysecret1234567890'));

  const unfiltered = gen(p, script, ['--no-redact']);
  assert.equal(unfiltered.status, 0);
  assert.match(unfiltered.stderr, /Text masking is off \(--no-redact\)/);
  assert.doesNotMatch(unfiltered.stderr, /mysecret1234567890/);
  assert.match(unfiltered.stdout, /mysecret1234567890/);
  assert.deepEqual(fs.readFileSync(savedPath(unfiltered.stdout)!), fs.readFileSync(binPath));
  const unfilteredStderr = /--- stderr \(saved: ([^)]+)\) ---/.exec(unfiltered.stdout);
  assert.ok(unfilteredStderr);
  assert.match(fs.readFileSync(unfilteredStderr[1], 'utf8'), /mysecret1234567890/);
});

test('command_output/AC-07, AC-06: empty JSON array offloaded renders card without crashing and --preview-tail 0 hides tail', () => {
  const p = project();
  const emptyJson = gen(p, `process.stdout.write('[]');`, ['--max-bytes', '1']);
  assert.equal(emptyJson.status, 0);
  assert.match(emptyJson.stdout, /kind=json/);
  assert.match(emptyJson.stdout, /--- sample \(empty array\) ---\n\[\]/);

  const noTail = gen(p, lines(80, (i) => `row ${i}`), ['--preview-tail', '0']);
  assert.equal(noTail.status, 0);
  assert.ok(!noTail.stdout.includes('--- last '));
});


test('command_output/AC-05: a passing large check reports one line and an exact readable path', () => {
  const p = project({ 'a nested folder/README.md': '# project' });
  fakeTool(p.bin, 'npm', 500);
  const result = output(p, ['--', 'npm', 'test'], path.join(p.root, 'a nested folder'));
  assert.equal(result.status, 0);
  assert.equal(result.stdout.trimEnd().split('\n').length, 1);
  assert.match(result.stdout, /^PASS \| exit=0 \| 500 lines .*\| npm \| log: /);
  const saved = savedPath(result.stdout)!;
  assert.equal(fs.readFileSync(saved, 'utf8').split('\n').length, 501);
  assert.deepEqual(fs.readdirSync(path.dirname(path.dirname(saved))).sort(), ['.gitignore', 'logs']);
});

test('command_output/AC-01, AC-13, AC-16: preserve argv and closed stdin, reject invalid options without echoing arguments', () => {
  const p = project();
  const arg = '; should stay one argument $x';
  const read = output(p, ['--', NODE, '-e', 'process.stdin.on("end", () => console.log(process.argv[1])); process.stdin.resume();', '--', arg]);
  assert.equal(read.status, 0);
  assert.equal(read.stdout, arg + '\n');
  const empty = gen(p, 'process.exitCode = 7');
  assert.deepEqual(empty, { status: 7, stdout: '', stderr: '' });

  for (const flags of [['--mode=other'], ['--synthetic-sensitive-option'], ['--max-lines', '']]) {
    const bad = output(p, [...flags, '--', NODE, '-e', 'process.exit(93)']);
    assert.equal(bad.status, 2);
    assert.doesNotMatch(bad.stderr, /synthetic-sensitive-option/);
  }

  const log = output(p, ['--max-lines=1', '--', NODE, '-e', 'console.log("one\\ntwo")', '--', 'synthetic-argument-secret']);
  assert.doesNotMatch(log.stdout, /synthetic-argument-secret/);
  assert.deepEqual(logsOf(p.root).map((file) => fs.realpathSync(file)), [savedPath(log.stdout)]);
});

test('command_output/AC-19: a symlinked destination and the filesystem root are rejected', () => {
  const p = project();
  const outside = tempDir();
  const outputDir = path.join(p.root, '.faber-output');
  fs.mkdirSync(outputDir, { mode: 0o700 });
  fs.symlinkSync(outside, path.join(outputDir, 'logs'));
  const denied = gen(p, lines(100, (i) => `row ${i}`));
  assert.match(denied.stdout, /output not saved/);
  assert.deepEqual(fs.readdirSync(outside), []);

  const fsRoot = output(p, ['--', NODE, '-e', 'console.log("row\\n".repeat(80))'], '/');
  assert.equal(fsRoot.status, 0);
  assert.match(fsRoot.stdout, /No safe project root found/);
});

test('command_output/AC-20: retention keeps age-ambiguous writers, protects active results and prunes binary companions together', () => {
  const dir = tempDir();
  const base = (pid: number, name: string) => `20261201T000000000Z-${pid}-00000000000000000000000000000000-${name}`;
  const old = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const live = path.join(dir, base(process.pid, 'live') + '.part');
  const dead = path.join(dir, base(999999, 'dead') + '.part');
  const ambiguous = path.join(dir, base(9999999999, 'ambiguous') + '.part');
  const pair = base(process.pid, 'binary');
  const binary = path.join(dir, pair + '.png');
  const stderr = path.join(dir, pair + '.stderr.log');
  const unrelated = path.join(dir, 'unrelated.log');
  for (const file of [live, dead, ambiguous, binary, stderr, unrelated]) {
    fs.writeFileSync(file, file);
    fs.utimesSync(file, old, old);
  }
  const release = protectResult(dir, pair);
  pruneLogs(dir, 1, 1, '');
  assert.ok(fs.existsSync(binary) && fs.existsSync(stderr));
  assert.ok(fs.existsSync(live) && fs.existsSync(ambiguous) && fs.existsSync(unrelated));
  assert.ok(!fs.existsSync(dead));
  release();
  pruneLogs(dir, 1, 1, '');
  assert.ok(!fs.existsSync(binary) && !fs.existsSync(stderr));
});

test('command_output/AC-04: SIGINT is forwarded and the capture is finalized', { timeout: 10_000 }, async () => {
  const p = project();
  const run = startRun(p, STREAMING.replace("process.on('SIGTERM', () => process.exit(143));", "process.on('SIGINT', () => process.exit(23));"));
  try {
    await waitFor(() => logsOf(p.root).some((file) => file.endsWith('.part')));
    run.child.kill('SIGINT');
    const result = await run.done;
    assert.equal(result.code, 130);
    assert.match(result.stdout, /^INTERRUPTED \| exit=130/);
    assert.ok(fs.existsSync(savedPath(result.stdout)!));
  } finally {
    if (run.child.exitCode === null && run.child.signalCode === null) run.child.kill('SIGTERM');
  }
});

test('command_output/AC-17: raw bytes count toward the cap even when ANSI removal shrinks them', () => {
  const p = project();
  const result = gen(p, 'process.stdout.write("\\x1b[31m".repeat(1000) + "sentinel\\n");', ['--max-capture-mb', '0.001']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /TRUNCATED_AT_CAPTURE_CAP/);
  assert.match(result.stdout, /\[not saved\]: sentinel/);
  assert.ok(fs.statSync(savedPath(result.stdout)!).size <= Math.floor(0.001 * 1024 * 1024));
});

test('command_output/AC-07: deeply nested JSON remains bounded and UTF-8 samples stay readable', () => {
  const p = project();
  const r = gen(p, 'process.stdout.write("{\\"city\\":\\"İzmir\\",\\"deep\\":" + "[".repeat(12_000) + "0" + "]".repeat(12_000) + "}");');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /kind=json/);
  assert.match(r.stdout, /"city": "İzmir"/);
  assert.ok(r.stdout.length < 2000);

  const failed = gen(p, 'console.log(JSON.stringify({ error: "invalid input" })); process.exitCode = 9;', ['--max-bytes=1']);
  assert.equal(failed.status, 9);
  assert.match(failed.stdout, /^FAIL \(OFFLOADED\) \| exit=9 \| kind=json/);
  assert.match(failed.stdout, /--- stdout sample \(top level\) ---/);
  assert.match(failed.stdout, /"error": "invalid input"/);
});

test('command_output/AC-13, AC-14: split private-key blocks are replaced and config opt-out is explicit', () => {
  const p = project();
  const payload = 'private-fixture-material';
  const script = `process.stdout.write('-----BEGIN PRIVATE ');
    setTimeout(() => {
      console.log('KEY-----');
      console.log(${JSON.stringify(payload)});
      console.log('-----END PRIVATE KEY-----');
      ${lines(80, (i) => `row ${i}`)}
    }, 20);`;
  const filtered = gen(p, script);
  assert.match(filtered.stdout, /redacted=1/);
  assert.ok(!fs.readFileSync(savedPath(filtered.stdout)!, 'utf8').includes(payload));
  assert.ok(!filtered.stdout.includes(payload));
  writeFiles(p.home, { '.faber/output/config.json': '{"redact_secrets": false}' });
  const unfiltered = gen(p, script);
  assert.ok(fs.readFileSync(savedPath(unfiltered.stdout)!, 'utf8').includes(payload));
});

test('command_output/AC-19: failure after opening a partial leaves no reported file', () => {
  const p = project({
    'fault.mjs': `import fs from 'node:fs';
      const write = fs.writeSync;
      let logWrites = 0;
      fs.writeSync = function (descriptor, buffer, ...args) {
        if (Buffer.isBuffer(buffer) && buffer.includes(Buffer.from('row ')) && ++logWrites === 2) {
          throw new Error('injected disk failure');
        }
        return write.call(fs, descriptor, buffer, ...args);
      };`,
  });
  const r = spawnSync(NODE, ['--import', './fault.mjs', BIN, 'run', '--', NODE, '-e',
    `${lines(150, (i) => `row ${i}`)} process.exitCode = 31;`], {
    cwd: p.root, encoding: 'utf8', timeout: 10_000,
    env: { ...process.env, HOME: p.home, FABER_USER_HOME: p.home },
  });
  assert.ifError(r.error);
  assert.equal(r.status, 31);
  assert.match(r.stdout, /output not saved/);
  assert.match(r.stdout, /row 150/);
  assert.equal(savedPath(r.stdout), undefined);
  assert.deepEqual(logsOf(p.root), []);
});

test('command_output/AC-09: capped passing checks show a card instead of PASS', () => {
  const p = project();
  const r = gen(p, 'console.log("sample ".repeat(2000));', ['--mode=check', '--max-capture-mb=0.001']);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^OUTPUT OFFLOADED .*TRUNCATED_AT_CAPTURE_CAP/);
  assert.ok(fs.existsSync(savedPath(r.stdout)!));
});

test('command_output/AC-15: project settings can remove a built-in check', () => {
  const p = project({ '.faber-output.json': '{"check_commands":["!vitest"]}' });
  fakeTool(p.bin, 'vitest', 100);
  const r = output(p, ['--', 'vitest']);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^OUTPUT OFFLOADED/);
});

test('command_output/AC-18: a directory outside Git stores output under the working directory', () => {
  const p = project();
  const cwd = tempDir('faber-output-no-git-');
  const r = gen(p, lines(100, (i) => `line ${i}`), [], cwd);
  assert.equal(r.status, 0);
  assert.equal(path.dirname(savedPath(r.stdout)!), path.join(fs.realpathSync(cwd), '.faber-output', 'logs'));
  assert.deepEqual(logsOf(p.root), []);
});

test('command_output/AC-17: binary stdout and its stderr companion share the byte limit', () => {
  const p = project();
  const r = gen(p,
    `process.stdout.write(Buffer.from([0, 1, 2, 3]));
     process.stderr.write('short warning\\n');
     setTimeout(() => process.stdout.write(Buffer.alloc(3000, 1)), 30);`,
    ['--max-capture-mb', '0.001'],
  );
  assert.equal(r.status, 0);
  assert.match(r.stdout, /kind=binary.*TRUNCATED_AT_CAPTURE_CAP/);
  assert.equal(logsOf(p.root).length, 2);
  const bytes = logsOf(p.root).reduce((sum, log) => sum + fs.statSync(log).size, 0);
  assert.equal(bytes, Math.floor(0.001 * 1024 * 1024));
});

test('command_output/AC-15, AC-18: existing Atlas state is outside the runner namespace', () => {
  const config = '{"max_lines":1}';
  const original = 'existing Atlas output\n';
  const p = project({ '.faber-atlas.json': config, '.faber-atlas/logs/original.log': original });
  const small = gen(p, 'console.log("line 1\\nline 2")');
  assert.equal(small.stdout, 'line 1\nline 2\n');
  const large = gen(p, lines(100, (i) => `line ${i}`));
  assert.match(savedPath(large.stdout)!, /[/.]faber-output\/logs\//);
  assert.equal(fs.readFileSync(path.join(p.root, '.faber-atlas.json'), 'utf8'), config);
  assert.equal(fs.readFileSync(path.join(p.root, '.faber-atlas/logs/original.log'), 'utf8'), original);
  assert.deepEqual(fs.readdirSync(path.join(p.root, '.faber-atlas')), ['logs']);
});
