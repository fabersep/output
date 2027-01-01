import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../src/bin.js', import.meta.url));
const executable = process.env.TEST_OUTPUT_BIN || process.execPath;
const entry = process.env.TEST_OUTPUT_BIN ? [] : [bin];
const init = ['init', '--engine', 'claude-code'];

function fixture(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'faber-output-setup-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const home = path.join(dir, 'home');
  const otherHome = path.join(dir, 'unselected');
  const project = path.join(dir, 'project');
  for (const target of [home, otherHome, project]) fs.mkdirSync(target);
  fs.mkdirSync(path.join(project, '.git'));
  return {
    dir, home, otherHome, project,
    env: { ...process.env, HOME: otherHome, FABER_USER_HOME: home },
  };
}

type Fixture = ReturnType<typeof fixture>;

function invoke(f: Fixture, args: string[], cwd = f.project) {
  const result = spawnSync(executable, [...entry, ...args], { cwd, env: f.env, encoding: 'utf8', timeout: 10_000 });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

function write(root: string, file: string, contents: string | Buffer, mode = 0o600): string {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { mode: 0o700, recursive: true });
  fs.writeFileSync(target, contents, { mode });
  return target;
}

function snapshot(root: string): Record<string, string> {
  const result: Record<string, string> = {};
  function walk(parent: string): void {
    for (const entry of fs.readdirSync(path.join(root, parent)).sort()) {
      const name = path.join(parent, entry);
      const file = path.join(root, name);
      const info = fs.lstatSync(file);
      const mode = (info.mode & 0o777).toString(8);
      if (info.isDirectory()) {
        result[name] = `dir:${mode}`;
        walk(name);
      } else if (info.isSymbolicLink()) {
        result[name] = `link:${fs.readlinkSync(file)}`;
      } else {
        result[name] = `file:${mode}:${fs.readFileSync(file).toString('hex')}`;
      }
    }
  }
  walk('');
  return result;
}

function text(file: string): string {
  return fs.readFileSync(file, 'utf8');
}

test('command_output/AC-21: Claude preview, apply twice, update and undo preserve user bytes and modes', (t) => {
  const f = fixture(t);
  const original = '\uFEFF# User instructions\r\nPersonal note.  \r\n';
  const target = write(f.home, '.claude/CLAUDE.md', original, 0o640);
  write(f.home, '.claude/CLAUDE.md.bak', 'existing backup');
  write(f.home, '.claude/settings.json', JSON.stringify({
    permissions: { allow: ['Bash(npm test)'] },
    hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'unrelated-hook' }] }] },
  }));
  const before = snapshot(f.dir);
  const preview = invoke(f, [...init, '--preview']);
  assert.equal(preview.status, 0);
  assert.match(preview.stdout, /would add.*CLAUDE\.md/);
  assert.match(preview.stdout, /faber-output run --/);
  assert.doesNotMatch(preview.stdout, /Personal note/);
  assert.deepEqual(snapshot(f.dir), before);

  assert.equal(invoke(f, init).status, 0);
  assert.match(text(target), /^\uFEFF# User instructions\r\nPersonal note\. {2}\r\n/);
  assert.equal((text(target).match(/faber-output:start/g) ?? []).length, 1);
  assert.equal(fs.statSync(target).mode & 0o777, 0o640);
  const first = snapshot(f.dir);
  assert.match(invoke(f, init).stdout, /already current/);
  assert.deepEqual(snapshot(f.dir), first);

  const old = '## An older, intact Output block\r\n';
  const checksum = createHash('sha256').update(`1:0:${old}`).digest('hex');
  fs.writeFileSync(target, original + '\r\n' +
    `<!-- faber-output:start sep=1 created=0 sha256=${checksum} -->\r\n${old}<!-- faber-output:end -->\r\nAdded later.\r\n`);
  const preUpdate = snapshot(f.dir);
  assert.match(invoke(f, [...init, '--preview']).stdout, /would update/);
  assert.deepEqual(snapshot(f.dir), preUpdate);
  assert.match(invoke(f, init).stdout, /updated/);
  assert.match(text(target), /Added later\.\r\n$/);
  assert.doesNotMatch(text(target), /older, intact/);
  assert.match(invoke(f, [...init, '--undo']).stdout, /removed/);
  assert.match(invoke(f, [...init, '--undo']).stdout, /no Output guidance/);
  assert.equal(text(target), original + 'Added later.\r\n');
  assert.equal(fs.statSync(target).mode & 0o777, 0o640);
  const after = snapshot(f.dir);
  after['home/.claude/CLAUDE.md'] = before['home/.claude/CLAUDE.md'];
  assert.deepEqual(after, before);
});

test('command_output/AC-21: fresh preview and undo create nothing, and installed guidance is removed cleanly', (t) => {
  const f = fixture(t);
  const before = snapshot(f.dir);
  for (const args of [[...init, '--preview'], [...init, '--undo'], [...init, '--preview', '--undo']]) {
    assert.equal(invoke(f, args).status, 0);
    assert.deepEqual(snapshot(f.dir), before);
  }
  assert.equal(invoke(f, init).status, 0);
  const target = path.join(f.home, '.claude', 'CLAUDE.md');
  assert.equal(fs.statSync(target).mode & 0o777, 0o600);
  assert.equal(invoke(f, [...init, '--undo']).status, 0);
  assert.deepEqual(fs.readdirSync(path.dirname(target)), []);
  fs.writeFileSync(target, '');
  assert.equal(invoke(f, init).status, 0);
  assert.equal(invoke(f, [...init, '--undo']).status, 0);
  assert.equal(text(target), '');
});

test('command_output/AC-21: concurrent apply leaves one block and can be retried', async (t) => {
  const f = fixture(t);
  const file = write(f.home, '.claude/CLAUDE.md', 'Original');
  const attempt = () => new Promise<number | null>((resolve, reject) => {
    const child = spawn(executable, [...entry, ...init], { cwd: f.project, env: f.env, stdio: 'ignore', timeout: 5000 });
    child.once('error', reject);
    child.once('close', resolve);
  });
  const outcomes = await Promise.all([attempt(), attempt(), attempt()]);
  assert.ok(outcomes.includes(0) && outcomes.every((code) => code === 0 || code === 1), outcomes.join(','));
  assert.match(invoke(f, init).stdout, /already current/);
  assert.equal((text(file).match(/faber-output:start/g) ?? []).length, 1);
  fs.appendFileSync(file, 'Appended');
  assert.equal(invoke(f, [...init, '--undo']).status, 0);
  assert.equal(text(file), 'Original\nAppended');
});

test('command_output/AC-22: Atlas guidance and global or project hooks block preview and apply', (t) => {
  const f = fixture(t);
  const config = (command: string) => JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ command }] }] } });
  const cases = [
    [f.home, '.claude/CLAUDE.md', '<!-- faber-atlas-hygiene:start -->\nAtlas output guidance'],
    [f.home, '.claude/settings.json', config('npx -y @fabersep/atlas hygiene hook')],
    [f.home, '.claude/settings.json', config('"/opt/node" "/opt/atlas/dist/src/bin.js" hygiene hook')],
    [f.project, '.claude/settings.local.json', config('faber-atlas hygiene hook')],
    [f.project, 'nested/CLAUDE.local.md', 'Use `faber-atlas hygiene run --` for tests.'],
  ];
  for (const [root, name, value] of cases) {
    const file = write(root, name, value);
    const before = snapshot(f.dir);
    const cwd = name.startsWith('nested') ? path.dirname(file) : f.project;
    for (const args of [init, [...init, '--preview']]) {
      const result = invoke(f, args, cwd);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /existing Atlas output guidance or hook/);
      assert.deepEqual(snapshot(f.dir), before);
    }
    fs.unlinkSync(file);
  }
  write(f.home, '.claude/CLAUDE.md', 'Use faber-atlas MCP for navigation.');
  for (const harmless of ['faber-atlas pre-grep', 'echo faber-atlas hygiene hook']) {
    write(f.home, '.claude/settings.json', config(harmless));
    assert.equal(invoke(f, init).status, 0, 'unrelated and code-map hooks can coexist');
  }
});

test('command_output/AC-22: malformed settings, ambiguous edits and symlinks keep existing files intact', (t) => {
  const f = fixture(t);
  const broken = ['{synthetic-secret', '[]', '{"hooks":{"PreToolUse":"broken"}}'];
  for (const contents of broken) {
    write(f.home, '.claude/settings.json', contents);
    const before = snapshot(f.dir);
    for (const args of [init, [...init, '--preview']]) {
      const refused = invoke(f, args);
      assert.equal(refused.status, 1);
      assert.match(refused.stderr, /could not verify setup/);
      assert.doesNotMatch(refused.stderr, /synthetic-secret/);
      assert.deepEqual(snapshot(f.dir), before);
    }
  }

  fs.unlinkSync(path.join(f.home, '.claude', 'settings.json'));
  assert.equal(invoke(f, init).status, 0);
  const file = path.join(f.home, '.claude', 'CLAUDE.md');
  const ours = text(file);
  for (const edited of [ours.replace('Run the command once.', 'User edit.'), ours.replace('created=1', 'created=0'), ours + ours]) {
    fs.writeFileSync(file, edited);
    const before = snapshot(f.dir);
    for (const args of [init, [...init, '--undo']]) {
      const refused = invoke(f, args);
      assert.equal(refused.status, 1);
      assert.match(refused.stderr, /were edited/);
    }
    assert.deepEqual(snapshot(f.dir), before);
  }

  fs.unlinkSync(file);
  const separate = write(f.otherHome, 'untouched.md', 'User symlink');
  fs.symlinkSync(separate, file);
  const before = snapshot(f.dir);
  assert.equal(invoke(f, init).status, 1);
  assert.deepEqual(snapshot(f.dir), before);
});

test('command_output/AC-22: interrupted replacement and existing setup lock preserve the original file', (t) => {
  const f = fixture(t);
  write(f.home, '.claude/CLAUDE.md', 'Original.');
  const probe = write(f.dir, 'fail-write.mjs', `import fs from 'node:fs';
    const original = fs.renameSync;
    fs.renameSync = function (from, to) {
      if (String(from).includes('.faber-output-edit-')) throw new Error('simulated disk error');
      return original.call(fs, from, to);
    };`);
  const before = snapshot(f.dir);
  const result = spawnSync(process.execPath, ['--import', probe, bin, ...init], {
    cwd: f.project, env: f.env, encoding: 'utf8', timeout: 10_000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.deepEqual(snapshot(f.dir), before);

  const lock = path.join(f.home, '.claude', '.faber-output-setup.lock');
  fs.mkdirSync(lock);
  const locked = snapshot(f.dir);
  assert.match(invoke(f, init).stderr, /Another Output setup/);
  assert.deepEqual(snapshot(f.dir), locked);
  fs.rmdirSync(lock);
  assert.equal(invoke(f, init).status, 0);
});

test('command_output/AC-23: manual guidance for Codex, Cursor and Antigravity never writes', (t) => {
  const f = fixture(t);
  const cases = [['codex', /AGENTS\.md/], ['cursor', /\.cursor\/rules/], ['antigravity', /GEMINI\.md/]] as const;
  const empty = snapshot(f.dir);
  for (const [engine, guidance] of cases) {
    const result = invoke(f, ['init', '--engine', engine]);
    assert.equal(result.status, 0);
    assert.match(result.stdout, guidance);
    assert.deepEqual(snapshot(f.dir), empty);
  }
  write(f.home, '.gemini/GEMINI.md', '<!-- faber-atlas-hygiene:start -->\nScout and related Atlas instructions');
  write(f.home, '.gemini/config/hooks.json', '{"faber-atlas-hygiene":{}}');
  const before = snapshot(f.dir);
  for (const [engine, guidance] of cases) {
    for (const flags of [[], ['--preview']]) {
      const result = invoke(f, ['init', '--engine', engine, ...flags]);
      assert.equal(result.status, 0);
      assert.match(result.stdout, guidance);
      assert.match(result.stdout, /faber-output run -- <command>/);
    }
    assert.match(invoke(f, ['init', '--engine', engine, '--undo']).stdout, /added manually/);
  }
  assert.equal(invoke(f, [...init, '--output-hook']).status, 2);
  assert.deepEqual(snapshot(f.dir), before);
});

test('command_output/AC-24: doctor checks the selected home, retention and conflicts without writes', (t) => {
  const f = fixture(t);
  const clean = snapshot(f.dir);
  const initial = invoke(f, ['doctor']);
  assert.equal(initial.status, 0);
  assert.match(initial.stdout, /^PASS Text masking: on \(default\)\.$/m);
  assert.match(initial.stdout, /0 finished files/);
  assert.deepEqual(snapshot(f.dir), clean);
  write(f.otherHome, '.faber/output/config.json', '{"max_lines":-91}');
  write(f.home, '.faber/output/config.json', '{"max_logs":1}');
  write(f.home, '.faber/atlas/config.json', 'invalid Atlas config ignored by Output');
  write(f.home, '.gemini/config/hooks.json', '{"faber-atlas-hygiene":{"PreToolUse":[]}}');
  const ignore = write(f.project, '.faber-output/.gitignore', '*\n');
  const source = (pid: number, label: string, extension: string) =>
    `.faber-output/logs/20261201T000000000Z-${pid}-00000000000000000000000000000000-${label}.${extension}`;
  const live = write(f.project, source(process.pid, 'live', 'part'), 'live');
  const old = new Date(Date.now() - 3 * 60 * 60 * 1000);
  fs.utimesSync(live, old, old);
  write(f.project, source(999999, 'dead', 'part'), 'dead');
  write(f.project, source(process.pid, 'one', 'log'), 'one');
  write(f.project, source(process.pid, 'two', 'log'), 'two');
  write(f.project, '.faber-output/logs/misc.log', 'unrelated');

  let before = snapshot(f.dir);
  const result = invoke(f, ['doctor']);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /PASS Output configuration is valid/);
  assert.match(result.stdout, /2 finished files, 6 bytes/);
  assert.match(result.stdout, /exceed configured limits/);
  assert.match(result.stdout, /aged partial\(s\)/);
  assert.match(result.stdout, /no live writer/);
  assert.match(result.stdout, /Antigravity user hooks: existing Atlas/);
  assert.match(result.stdout, /Codex AGENTS\.md, Cursor Rules and Antigravity/);
  assert.deepEqual(snapshot(f.dir), before);

  fs.writeFileSync(ignore, '*\n!logs/\n');
  write(f.home, '.faber/output/config.json', '{"max_lines":-3}');
  before = snapshot(f.dir);
  const unsafe = invoke(f, ['doctor']);
  assert.equal(unsafe.status, 1);
  assert.match(unsafe.stdout, /WARN max_lines/);
  assert.match(unsafe.stdout, /WARN Storage: check .faber-output/);
  assert.deepEqual(snapshot(f.dir), before);
});

test('command_output/AC-31: doctor reports configured masking, its source and ignored project opt-outs', (t) => {
  const f = fixture(t);
  const nested = path.join(f.project, 'nested');
  fs.mkdirSync(nested);
  const cases = [
    { user: undefined, project: undefined, enabled: true, source: 'default' },
    { user: undefined, project: true, enabled: true, source: 'project config' },
    { user: undefined, project: false, enabled: true, source: 'default' },
    { user: true, project: undefined, enabled: true, source: 'user config' },
    { user: true, project: true, enabled: true, source: 'project config' },
    { user: true, project: false, enabled: true, source: 'user config' },
    { user: false, project: undefined, enabled: false, source: 'user config' },
    { user: false, project: true, enabled: true, source: 'project config' },
    { user: false, project: false, enabled: false, source: 'user config' },
  ] as const;
  for (const settings of cases) {
    write(f.home, '.faber/output/config.json', JSON.stringify({ redact_secrets: settings.user }));
    write(f.project, '.faber-output.json', JSON.stringify({ redact_secrets: settings.project }));
    const before = snapshot(f.dir);
    const result = invoke(f, ['doctor'], nested);
    const ignoresProjectSetting = settings.project === false;
    assert.equal(result.status, !settings.enabled || ignoresProjectSetting ? 1 : 0);
    const output = result.stdout.split('\n');
    assert.ok(output.includes('PASS Output configuration is valid.'));
    const state = settings.enabled ? 'PASS Text masking: on' : 'WARN Text masking: off';
    assert.ok(output.some((line) => line.startsWith(`${state} (${settings.source}).`)));
    assert.equal(
      output.some((line) => line.startsWith('WARN Text masking: ignored project redact_secrets: false.')),
      ignoresProjectSetting,
    );
    assert.match(result.stdout, /^INFO --no-redact can disable text masking for one run\. Binary stdout bypasses text masking\.$/m);
    assert.equal(result.stderr, '');
    assert.deepEqual(snapshot(f.dir), before);
  }
});

test('command_output/AC-31: invalid settings leave doctor masking unresolved without changing files', (t) => {
  const f = fixture(t);
  const nested = path.join(f.project, 'nested');
  fs.mkdirSync(nested);
  const cases = [
    { user: '{"redact_secrets": false}', project: '{"redact_secrets": "synthetic_invalid_value"}', error: /redact_secrets must be true or false/ },
    { user: '{"redact_secrets":', project: '{}', error: /Cannot read a JSON settings object/ },
  ];
  for (const { user, project, error } of cases) {
    write(f.home, '.faber/output/config.json', user);
    write(f.project, '.faber-output.json', project);
    const before = snapshot(f.dir);
    const result = invoke(f, ['doctor'], nested);
    assert.equal(result.status, 1);
    assert.match(result.stdout, error);
    assert.match(result.stdout, /^WARN .*Text masking is unresolved\.$/m);
    assert.doesNotMatch(result.stdout, /Output configuration is valid|Text masking: (?:on|off)|synthetic_invalid_value/);
    assert.match(result.stdout, /^PASS Storage: 0 finished files/m);
    assert.match(result.stdout, /^INFO --no-redact.*Binary stdout bypasses text masking/m);
    assert.equal(result.stderr, '');
    assert.deepEqual(snapshot(f.dir), before);
  }
});

test('command_output/AC-25: an existing Atlas setup and its hook are preserved when Output runs and undoes its own block', (t) => {
  const f = fixture(t);
  const input = 'const fs = require("node:fs"); fs.appendFileSync("calls", "one\\n"); console.log("line\\n".repeat(100));';
  assert.equal(invoke(f, init).status, 0);
  const settings = write(f.home, '.claude/settings.json', '{"hooks":{"PreToolUse":[{"hooks":[{"type":"command","command":"faber-atlas hygiene hook"}]}]}}');
  const atlasConfig = write(f.project, '.faber-atlas.json', '{"max_lines":1}');
  const atlasLog = write(f.project, '.faber-atlas/logs/existing.log', 'old command output');
  write(f.home, '.claude/agents/atlas-log-scout.md', 'owner fixture');
  const before = snapshot(f.dir);
  assert.equal(invoke(f, [...init, '--preview']).status, 1);
  assert.deepEqual(snapshot(f.dir), before);
  const run = invoke(f, ['run', '--', process.execPath, '-e', input]);
  assert.equal(run.status, 0);
  assert.equal(text(path.join(f.project, 'calls')), 'one\n');
  assert.match(run.stdout, /\.faber-output\/logs\//);
  assert.equal(invoke(f, [...init, '--undo']).status, 0);
  assert.equal(text(settings), '{"hooks":{"PreToolUse":[{"hooks":[{"type":"command","command":"faber-atlas hygiene hook"}]}]}}');
  assert.equal(text(atlasConfig), '{"max_lines":1}');
  assert.equal(text(atlasLog), 'old command output');
  assert.equal(text(path.join(f.home, '.claude/agents/atlas-log-scout.md')), 'owner fixture');
  assert.equal(fs.existsSync(path.join(f.home, '.claude/CLAUDE.md')), false);
});
